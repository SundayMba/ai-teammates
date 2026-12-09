// Used by the Trigger.dev chat agent (trigger/chat.ts), which runs outside
// Next.js, so this module is not marked "server-only".
import { cerebras } from "@ai-sdk/cerebras"
import { google } from "@ai-sdk/google"
import { groq } from "@ai-sdk/groq"
import { mistral } from "@ai-sdk/mistral"
import type { LanguageModelV4 } from "@ai-sdk/provider"
import { xai } from "@ai-sdk/xai"

import { fallbackModel } from "@/lib/ai/fallback-model"
import { filesAsText } from "@/lib/ai/files-as-text"

/**
 * Free-tier models, tried in this order. A provider is only used when its API
 * key is set, so add keys to .env.local (and Railway) to enable more.
 * Gemini reads attached files itself; the text-only models get their text.
 */
function availableModels(): LanguageModelV4[] {
  const env = process.env
  return [
    // Google AI Studio free tier: https://aistudio.google.com/apikey
    ...(env.GOOGLE_GENERATIVE_AI_API_KEY
      ? [google("gemini-flash-latest"), google("gemini-flash-lite-latest")]
      : []),
    // Groq free tier: https://console.groq.com/keys
    ...(env.GROQ_API_KEY
      ? [
          filesAsText(groq("openai/gpt-oss-120b")),
          filesAsText(groq("llama-3.3-70b-versatile")),
        ]
      : []),
    // Cerebras free tier: https://cloud.cerebras.ai
    ...(env.CEREBRAS_API_KEY ? [filesAsText(cerebras("gpt-oss-120b"))] : []),
    // Mistral free "Experiment" plan: https://console.mistral.ai/api-keys
    ...(env.MISTRAL_API_KEY
      ? [filesAsText(mistral("mistral-small-latest"))]
      : []),
    // xAI (needs account credits): https://console.x.ai
    ...(env.XAI_API_KEY ? [filesAsText(xai("grok-latest"))] : []),
  ]
}

let chatModel: LanguageModelV4 | null | undefined

/** The chat model, or null when no provider key is configured. */
export function getChatModel(): LanguageModelV4 | null {
  if (chatModel === undefined) {
    const models = availableModels()
    chatModel = models.length > 0 ? fallbackModel(models) : null
  }
  return chatModel
}

/**
 * Web search for whichever model answers: Gemini uses Google Search, Groq's
 * gpt-oss models use browser search. Both run on the providers' side with the
 * existing API keys; other models answer without search.
 */
export function getSearchTools() {
  return {
    ...(process.env.GOOGLE_GENERATIVE_AI_API_KEY
      ? { google_search: google.tools.googleSearch({}) }
      : {}),
    ...(process.env.GROQ_API_KEY
      ? { browser_search: groq.tools.browserSearch({}) }
      : {}),
  }
}
