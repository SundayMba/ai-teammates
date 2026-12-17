import { chat } from "@trigger.dev/sdk/ai"
import { stepCountIs } from "ai"
import { asc, eq } from "drizzle-orm"

import { db } from "@/db"
import { chatMembers } from "@/db/schema"
import { buildBotInstructions } from "@/lib/ai/bot-instructions"
import {
  createComputerTools,
  type ChatUIMessage,
} from "@/lib/ai/computer-tools"
import { getChatModel, getSearchTools } from "@/lib/ai/models"
import { openSandbox } from "@/lib/sandbox"

/** Most tool calls one reply may make before it has to answer. */
const MAX_STEPS = 50

/**
 * The bot that answers in this chat. Direct chats have exactly one; group
 * chats are not created yet, so the first bot that joined stands in.
 * Loaded every turn, so edits to the bot apply to the next reply.
 */
async function getChatBot(chatId: string) {
  const member = await db.query.chatMembers.findFirst({
    columns: {},
    where: eq(chatMembers.chatId, chatId),
    orderBy: asc(chatMembers.joinedAt),
    with: {
      bot: {
        columns: { name: true, job: true, instructions: true, sandboxId: true },
      },
    },
  })
  if (!member) throw new Error(`Chat ${chatId} has no bot`)
  return member.bot
}

/**
 * The chat's bot sandbox, started on the first tool call of a turn and
 * reused for the rest of it.
 */
function sandboxOpener(chatId: string) {
  let opening: ReturnType<typeof openSandbox> | undefined
  return () => {
    opening ??= getChatBot(chatId).then((bot) => {
      if (!bot.sandboxId) throw new Error("This bot has no sandbox.")
      return openSandbox(bot.sandboxId)
    })
    // A failed start shouldn't stick for the rest of the turn.
    opening.catch(() => (opening = undefined))
    return opening
  }
}

/**
 * The AI chat. Each conversation (keyed by chatId) runs as a Trigger.dev
 * session, and its transcript is saved by the default transcript storage.
 */
export const chatAgent = chat.withUIMessage<ChatUIMessage>().agent({
  id: "chat",
  // Declared here and passed back from `run`, as the SDK requires, so each
  // screenshot's toModelOutput is applied again on later turns. Resolved per
  // turn because the tools act on this chat's bot sandbox.
  tools: ({ chatId }) => ({
    ...getSearchTools(),
    ...createComputerTools(sandboxOpener(chatId)),
  }),
  // Web search results show as source links in the chat.
  uiMessageStreamOptions: { sendSources: true },
  run: async ({ chatId, messages, tools, signal, streamText }) => {
    const model = getChatModel()
    if (!model) {
      throw new Error(
        "No AI provider is configured. Add a free API key (for example GOOGLE_GENERATIVE_AI_API_KEY or GROQ_API_KEY)."
      )
    }

    const bot = await getChatBot(chatId)

    // `streamText` comes from the run argument (not from "ai"), so the
    // SDK's managed options apply. `signal` makes Stop reach the model.
    return streamText({
      model,
      // Who the bot is, its job, its sandbox, and today's date.
      instructions: buildBotInstructions(bot),
      tools,
      messages,
      abortSignal: signal,
      // Keep going after tool calls until the reply is done.
      stopWhen: stepCountIs(MAX_STEPS),
      // The fallback model already tries every provider; retrying the whole
      // chain again only multiplies the wait.
      maxRetries: 0,
    })
  },
})
