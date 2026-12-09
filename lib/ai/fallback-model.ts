import type {
  LanguageModelV4,
  LanguageModelV4CallOptions,
  LanguageModelV4StreamPart,
  LanguageModelV4StreamResult,
} from "@ai-sdk/provider"

/**
 * How long a model gets to start replying before the next one is tried.
 * Overloaded free tiers can hold a request open for a long time.
 */
const FIRST_CONTENT_TIMEOUT_MS = 15_000

/** Stream parts that come before any reply content. */
const SETUP_PARTS = new Set<LanguageModelV4StreamPart["type"]>([
  "stream-start",
  "response-metadata",
  "text-start",
  "reasoning-start",
  "raw",
  "ping",
])

/**
 * One model that cycles through several. Each request goes to the model that
 * last worked, and moves on to the next one when it fails:
 *
 * - Before the reply has any content (rate limit, used-up free quota, bad
 *   key, overload, an error as the first stream part, or no content within
 *   FIRST_CONTENT_TIMEOUT_MS), the next model is tried without the user
 *   noticing.
 * - After content has streamed, the error is passed through (the partial
 *   reply can't be undone), and the next request skips the failed model.
 */
export function fallbackModel(models: LanguageModelV4[]): LanguageModelV4 {
  if (models.length === 0) {
    throw new Error("fallbackModel needs at least one model")
  }

  // Shared across requests in this server process.
  let current = 0

  // Provider tools (like Google Search or Groq browser search) only work on
  // their own provider, so each model gets its own plus any function tools.
  function forModel(
    model: LanguageModelV4,
    options: LanguageModelV4CallOptions
  ): LanguageModelV4CallOptions {
    if (!options.tools) return options
    const provider = model.provider.split(".")[0]
    const tools = options.tools.filter(
      (tool) => tool.type !== "provider" || tool.id.split(".")[0] === provider
    )
    return { ...options, tools: tools.length > 0 ? tools : undefined }
  }

  // Each model's latest failure, for a useful message when all of them fail.
  const failures = new Map<string, string>()

  function allFailed(): Error {
    const reasons = [...failures]
      .map(([name, reason]) => `${name}: ${reason}`)
      .join("; ")
    return new Error(`Every AI model is unavailable right now. ${reasons}`)
  }

  function skip(index: number, model: LanguageModelV4, error: unknown) {
    const reason = error instanceof Error ? error.message : String(error)
    failures.set(model.modelId, reason.slice(0, 160))
    current = (index + 1) % models.length
    console.warn(
      `[ai] ${model.provider}:${model.modelId} failed, using the next model.`,
      error instanceof Error ? error.message : error
    )
  }

  async function doGenerate(options: LanguageModelV4CallOptions) {
    let lastError: unknown
    const start = current
    for (let offset = 0; offset < models.length; offset++) {
      const index = (start + offset) % models.length
      const model = models[index]
      try {
        const result = await model.doGenerate(forModel(model, options))
        current = index
        return result
      } catch (error) {
        // A cancelled request is not a failed model.
        if (options.abortSignal?.aborted) throw error
        lastError = error
        skip(index, model, error)
      }
    }
    throw models.length > 1 ? allFailed() : lastError
  }

  async function doStream(
    options: LanguageModelV4CallOptions
  ): Promise<LanguageModelV4StreamResult> {
    let lastError: unknown
    const start = current
    for (let offset = 0; offset < models.length; offset++) {
      const index = (start + offset) % models.length
      const model = models[index]
      // Cancelled by the caller, or by us when the model is too slow to start.
      const attempt = new AbortController()
      const signal = options.abortSignal
        ? AbortSignal.any([options.abortSignal, attempt.signal])
        : attempt.signal
      const timer = setTimeout(
        () =>
          attempt.abort(
            new Error(`No reply within ${FIRST_CONTENT_TIMEOUT_MS / 1000}s`)
          ),
        FIRST_CONTENT_TIMEOUT_MS
      )
      try {
        const result = await model.doStream({
          ...forModel(model, options),
          abortSignal: signal,
        })
        const reader = result.stream.getReader()

        // Hold back setup parts until real content arrives, so an early
        // error can still switch models invisibly.
        const buffered: LanguageModelV4StreamPart[] = []
        let first: ReadableStreamReadResult<LanguageModelV4StreamPart>
        while (true) {
          first = await reader.read()
          if (first.done || !SETUP_PARTS.has(first.value.type)) break
          buffered.push(first.value)
        }
        if (!first.done && first.value.type === "error") {
          reader.cancel().catch(() => {})
          throw first.value.error
        }

        // The model has started replying: no more time limit.
        clearTimeout(timer)
        current = index
        const firstPart = first
        return {
          ...result,
          stream: new ReadableStream<LanguageModelV4StreamPart>({
            start(controller) {
              for (const part of buffered) controller.enqueue(part)
              if (firstPart.done) controller.close()
              else controller.enqueue(firstPart.value)
            },
            async pull(controller) {
              try {
                const next = await reader.read()
                if (next.done) return controller.close()
                // Mid-reply failure: pass it on, and skip this model next time.
                if (next.value.type === "error") {
                  skip(index, model, next.value.error)
                }
                controller.enqueue(next.value)
              } catch (error) {
                skip(index, model, error)
                controller.error(error)
              }
            },
            cancel(reason) {
              return reader.cancel(reason)
            },
          }),
        }
      } catch (error) {
        clearTimeout(timer)
        // A cancelled request is not a failed model.
        if (options.abortSignal?.aborted) throw error
        const reason = attempt.signal.aborted ? attempt.signal.reason : error
        lastError = reason
        skip(index, model, reason)
      }
    }
    throw models.length > 1 ? allFailed() : lastError
  }

  return {
    specificationVersion: "v4",
    provider: "fallback",
    get modelId() {
      return models[current].modelId
    },
    supportedUrls: {},
    doGenerate,
    doStream,
  }
}
