import type {
  LanguageModelV4,
  LanguageModelV4FilePart,
  LanguageModelV4Prompt,
} from "@ai-sdk/provider"
import { wrapLanguageModel } from "ai"
import { extractText, getDocumentProxy } from "unpdf"

/** Keep documents within what free tiers accept per request. */
const MAX_CHARS = 30_000

const TEXT_TYPE =
  /^(text\/|application\/(json|xml|csv|x-yaml|yaml|javascript|typescript|sql|x-sh))/

function dataUrlBytes(url: URL): Uint8Array {
  const [meta, payload = ""] = url.href.slice("data:".length).split(",", 2)
  return meta.endsWith(";base64")
    ? Buffer.from(payload, "base64")
    : new TextEncoder().encode(decodeURIComponent(payload))
}

async function fileBytes(
  part: LanguageModelV4FilePart
): Promise<Uint8Array | null> {
  const { data } = part
  if (data.type === "data") {
    return typeof data.data === "string"
      ? Buffer.from(data.data, "base64")
      : data.data
  }
  if (data.type === "url") {
    if (data.url.protocol === "data:") return dataUrlBytes(data.url)
    const response = await fetch(data.url)
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : null
  }
  return null
}

/** The readable text of an attachment, or a note when there is none. */
async function fileAsText(part: LanguageModelV4FilePart): Promise<string> {
  const name = part.filename ?? "attachment"
  const unreadable = `[Attached file "${name}" (${part.mediaType}) can't be read by this model.]`

  try {
    let text: string | null = null
    if (part.data.type === "text") {
      text = part.data.text
    } else if (part.mediaType === "application/pdf") {
      const bytes = await fileBytes(part)
      if (bytes) {
        const pdf = await getDocumentProxy(new Uint8Array(bytes))
        text = (await extractText(pdf, { mergePages: true })).text
      }
    } else if (TEXT_TYPE.test(part.mediaType)) {
      const bytes = await fileBytes(part)
      if (bytes) text = new TextDecoder().decode(bytes)
    }
    if (!text?.trim()) return unreadable

    const clipped =
      text.length > MAX_CHARS
        ? `${text.slice(0, MAX_CHARS)}\n[...document cut off after ${MAX_CHARS} characters]`
        : text
    return `[Attached file "${name}"]\n${clipped}`
  } catch {
    return unreadable
  }
}

type ToolMessage = Extract<LanguageModelV4Prompt[number], { role: "tool" }>

/**
 * Tool results that carry an image (screenshots) would reach a text-only API
 * as a huge base64 string, so the image becomes a short note.
 */
function toolImagesToText(message: ToolMessage): ToolMessage {
  return {
    ...message,
    content: message.content.map((part) => {
      if (part.type !== "tool-result" || part.output.type !== "content") {
        return part
      }
      return {
        ...part,
        output: {
          ...part.output,
          value: part.output.value.map((item) =>
            item.type === "text"
              ? item
              : {
                  type: "text" as const,
                  text: "[The image is left out because this model can't see images.]",
                }
          ),
        },
      }
    }),
  }
}

async function filesToText(
  prompt: LanguageModelV4Prompt
): Promise<LanguageModelV4Prompt> {
  return Promise.all(
    prompt.map(async (message) => {
      if (message.role === "tool") return toolImagesToText(message)
      if (message.role !== "user") return message
      const content = await Promise.all(
        message.content.map(async (part) =>
          part.type === "file"
            ? { type: "text" as const, text: await fileAsText(part) }
            : part
        )
      )
      return { ...message, content }
    })
  )
}

/**
 * For text-only models (Groq, Cerebras, Mistral, xAI here): send attached
 * documents as their text instead of as files, which those APIs reject, and
 * leave images out of tool results.
 */
export function filesAsText(model: LanguageModelV4): LanguageModelV4 {
  return wrapLanguageModel({
    model,
    middleware: {
      specificationVersion: "v4",
      transformParams: async ({ params }) => ({
        ...params,
        prompt: await filesToText(params.prompt),
      }),
    },
  })
}
