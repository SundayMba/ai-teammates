import type {
  LanguageModelV4,
  LanguageModelV4CallOptions,
} from "@ai-sdk/provider"

/**
 * One model that cycles through several. Each request goes to the model that
 * last worked; if it fails before streaming starts (rate limit, used-up free
 * quota, bad key, outage), the next model is tried, and so on.
 *
 * Errors after a reply has started streaming can't be retried elsewhere.
 */
export function fallbackModel(models: LanguageModelV4[]): LanguageModelV4 {
  if (models.length === 0)
    throw new Error("fallbackModel needs at least one model")

  // Shared across requests in this server process.
  let current = 0

  async function attempt<T>(
    options: LanguageModelV4CallOptions,
    call: (model: LanguageModelV4) => PromiseLike<T>
  ): Promise<T> {
    let lastError: unknown
    for (let offset = 0; offset < models.length; offset++) {
      const index = (current + offset) % models.length
      const model = models[index]
      try {
        const result = await call(model)
        current = index
        return result
      } catch (error) {
        // A cancelled request is not a failed model.
        if (options.abortSignal?.aborted) throw error
        lastError = error
        console.warn(
          `[ai] ${model.provider}:${model.modelId} failed, trying the next model.`,
          error instanceof Error ? error.message : error
        )
      }
    }
    throw lastError
  }

  return {
    specificationVersion: "v4",
    provider: "fallback",
    get modelId() {
      return models[current].modelId
    },
    supportedUrls: {},
    doGenerate: (options) =>
      attempt(options, (model) => model.doGenerate(options)),
    doStream: (options) => attempt(options, (model) => model.doStream(options)),
  }
}
