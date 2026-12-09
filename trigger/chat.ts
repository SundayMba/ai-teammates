import { chat } from "@trigger.dev/sdk/ai"

import { getChatModel, getSearchTools } from "@/lib/ai/models"

/**
 * The AI chat. Each conversation (keyed by chatId) runs as a Trigger.dev
 * session, and its transcript is saved by the default transcript storage.
 */
export const chatAgent = chat.agent({
  id: "chat",
  // Declared here and passed back from `run`, as the SDK requires.
  tools: getSearchTools(),
  // Web search results show as source links in the chat.
  uiMessageStreamOptions: { sendSources: true },
  run: async ({ messages, tools, signal, streamText }) => {
    const model = getChatModel()
    if (!model) {
      throw new Error(
        "No AI provider is configured. Add a free API key (for example GOOGLE_GENERATIVE_AI_API_KEY or GROQ_API_KEY)."
      )
    }

    const today = new Date().toLocaleDateString("en-US", {
      dateStyle: "full",
      timeZone: "UTC",
    })

    // `streamText` comes from the run argument (not from "ai"), so the
    // SDK's managed options apply. `signal` makes Stop reach the model.
    return streamText({
      model,
      // Models only know their training data; tell them today's date and to
      // search for anything recent.
      instructions: `Today is ${today}. Your built-in knowledge may be out of date. For news, current events, prices, or anything that may have changed recently, use web search when it is available, and say when your information might be outdated.`,
      tools,
      messages,
      abortSignal: signal,
      // The fallback model already tries every provider; retrying the whole
      // chain again only multiplies the wait.
      maxRetries: 0,
    })
  },
})
