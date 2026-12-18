import { chat } from "@trigger.dev/sdk/ai"
import { hasToolCall, stepCountIs } from "ai"
import { asc, eq } from "drizzle-orm"
import { z } from "zod"

import { db } from "@/db"
import { chatMembers, chats } from "@/db/schema"
import { buildBotInstructions } from "@/lib/ai/bot-instructions"
import {
  createComputerTools,
  type ChatUIMessage,
} from "@/lib/ai/computer-tools"
import { groupModelMessages } from "@/lib/ai/group-history"
import { createHandoffTool } from "@/lib/ai/handoff-tool"
import { getChatModel, getSearchTools } from "@/lib/ai/models"
import { openSandbox } from "@/lib/sandbox"

/** Most tool calls one reply may make before it has to answer. */
const MAX_STEPS = 50

/**
 * What the page sends with each message. In a group chat, `botId` is the
 * bot the user picked to answer.
 */
const clientDataSchema = z.object({ botId: z.string().optional() })

/**
 * What the page sends after a bot calls the handoff tool: the bot it handed
 * to, which then answers the same message.
 */
const actionSchema = z.object({
  type: z.literal("handoff"),
  botId: z.string(),
})

/**
 * Per-run state for the current turn: the bot answering it (stamped on its
 * reply), and a handoff waiting to be answered.
 */
const turn = chat.local<{
  botId: string | null
  handoff: { botId: string; fromBotId: string | null; reason: string } | null
}>({ id: "turn" })

/**
 * The bot that answers this turn: in a group chat the one picked (or handed
 * to), otherwise the chat's first (a direct chat's only) bot. The pick comes
 * from the browser, so it must be one of the chat's members. Loaded every
 * turn, so edits to the bot apply to the next reply.
 */
async function getChatBot(chatId: string, botId?: string) {
  const members = await db.query.chatMembers.findMany({
    columns: { botId: true },
    where: eq(chatMembers.chatId, chatId),
    orderBy: asc(chatMembers.joinedAt),
    with: {
      bot: {
        columns: {
          id: true,
          name: true,
          job: true,
          instructions: true,
          sandboxId: true,
        },
      },
    },
  })
  if (members.length === 0) throw new Error(`Chat ${chatId} has no bot`)
  if (!botId) return members[0].bot
  const picked = members.find((member) => member.botId === botId)
  if (!picked) throw new Error("That bot isn't in this chat.")
  return picked.bot
}

/**
 * For a group chat: its name and its bots in the order they joined. Null
 * for a direct chat.
 */
async function getGroupContext(chatId: string) {
  const chat = await db.query.chats.findFirst({
    columns: { kind: true, name: true },
    where: eq(chats.id, chatId),
    with: {
      members: {
        columns: {},
        orderBy: asc(chatMembers.joinedAt),
        with: { bot: { columns: { id: true, name: true, job: true } } },
      },
    },
  })
  if (!chat || chat.kind !== "group") return null
  return {
    name: chat.name ?? "Group chat",
    bots: chat.members.map((member) => member.bot),
  }
}

/**
 * The answering bot's sandbox, started on the first tool call of a turn and
 * reused for the rest of it.
 */
function sandboxOpener(chatId: string, botId?: string) {
  let opening: ReturnType<typeof openSandbox> | undefined
  return () => {
    opening ??= getChatBot(chatId, botId).then((bot) => {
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
export const chatAgent = chat
  .withUIMessage<ChatUIMessage>()
  .withClientData({ schema: clientDataSchema })
  .agent({
    id: "chat",
    actionSchema,
    // chat.local is per process, so it's set up on every fresh worker.
    onBoot: () => {
      turn.init({ botId: null, handoff: null })
    },
    // A handoff: the bot named in the chat's last reply answers the same
    // message in a turn of its own.
    onAction: async ({ action }) => {
      const last = chat.history.all().at(-1)
      // The history isn't typed by tool, so read the handoff result as the
      // handoff tool returns it.
      const handedTo = last?.parts
        .filter((part) => part.type === "tool-handoff")
        .map((part) =>
          "state" in part && part.state === "output-available"
            ? (part.output as { botId: string; reason: string })
            : null
        )
        .find((output) => output?.botId === action.botId)
      // Only the handoff the last reply asked for; anything else is ignored.
      if (last?.role !== "assistant" || !handedTo) return
      turn.handoff = {
        botId: action.botId,
        fromBotId:
          (last.metadata as { botId?: string } | undefined)?.botId ?? null,
        reason: handedTo.reason,
      }
      return chat.turn()
    },
    // Declared here and passed back from `run`, as the SDK requires, so each
    // screenshot's toModelOutput is applied again on later turns. Resolved per
    // turn because the tools act on the answering bot's sandbox, and group
    // chats add the handoff tool.
    tools: async ({ chatId, clientData }) => {
      const answeringId = turn.handoff?.botId ?? clientData?.botId
      const base = {
        ...getSearchTools(),
        ...createComputerTools(sandboxOpener(chatId, answeringId)),
      }
      const group = await getGroupContext(chatId)
      // No handoff in direct chats, and none from a bot that was just handed
      // the message, so bots can't pass it back and forth.
      if (!group || turn.handoff) return base
      const selfId = answeringId ?? group.bots[0]?.id
      const otherBots = group.bots.filter((bot) => bot.id !== selfId)
      if (otherBots.length === 0) return base
      return { ...base, handoff: createHandoffTool(otherBots) }
    },
    uiMessageStreamOptions: {
      // Web search results show as source links in the chat.
      sendSources: true,
      // Each reply records the bot that wrote it, for its label in a group.
      messageMetadata: ({ part }) =>
        part.type === "start" && turn.botId ? { botId: turn.botId } : undefined,
    },
    run: async ({
      chatId,
      clientData,
      messages,
      tools,
      signal,
      streamText,
    }) => {
      const model = getChatModel()
      if (!model) {
        throw new Error(
          "No AI provider is configured. Add a free API key (for example GOOGLE_GENERATIVE_AI_API_KEY or GROQ_API_KEY)."
        )
      }

      // A handoff is answered once, by this turn.
      const handoff = turn.handoff
      turn.handoff = null

      const [bot, group] = await Promise.all([
        getChatBot(chatId, handoff?.botId ?? clientData?.botId),
        getGroupContext(chatId),
      ])
      turn.botId = bot.id

      const botNames = new Map(
        (group?.bots ?? []).map((member) => [member.id, member.name])
      )
      const handedOffBy =
        handoff?.fromBotId && botNames.has(handoff.fromBotId)
          ? { name: botNames.get(handoff.fromBotId)!, reason: handoff.reason }
          : undefined

      // `streamText` comes from the run argument (not from "ai"), so the
      // SDK's managed options apply. `signal` makes Stop reach the model.
      return streamText({
        model,
        // Who the bot is, its job, its group, its sandbox, its tools, and
        // today's date.
        instructions: buildBotInstructions(bot, {
          group: group
            ? {
                name: group.name,
                otherBots: group.bots.filter((other) => other.id !== bot.id),
                canHandOff: "handoff" in tools,
                handedOffBy,
              }
            : undefined,
          webSearch: Object.keys(getSearchTools()).length > 0,
        }),
        tools,
        // In a group, other bots' replies are labeled as theirs.
        messages: group
          ? await groupModelMessages(
              chat.history.all(),
              bot.id,
              botNames,
              tools
            )
          : messages,
        abortSignal: signal,
        // Keep going after tool calls until the reply is done; a handoff
        // ends the turn.
        stopWhen: [stepCountIs(MAX_STEPS), hasToolCall("handoff")],
        // The fallback model already tries every provider; retrying the whole
        // chain again only multiplies the wait.
        maxRetries: 0,
      })
    },
  })
