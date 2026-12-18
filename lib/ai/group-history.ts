// Runs in the Trigger.dev chat agent, outside Next.js, so this module is not
// marked "server-only".
import {
  convertToModelMessages,
  type ModelMessage,
  type ToolSet,
  type UIMessage,
} from "ai"

/** What group chat messages record about who is talking. */
type GroupMetadata = { botId?: string }

function botIdOf(message: UIMessage) {
  return (message.metadata as GroupMetadata | undefined)?.botId
}

/**
 * The bot that wrote each message of a group chat: an assistant reply records
 * its author; a reply saved before that is credited to the bot its question
 * picked. User messages have none.
 */
export function replyAuthors(messages: UIMessage[]) {
  let picked: string | undefined
  return messages.map((message) => {
    if (message.role === "user") {
      picked = botIdOf(message)
      return undefined
    }
    return message.role === "assistant"
      ? (botIdOf(message) ?? picked)
      : undefined
  })
}

/**
 * In a group chat several bots reply in one conversation, but the model sees
 * every earlier assistant reply as its own, so a bot would take another
 * bot's words (and name) for its own. This builds the model's history from
 * the chat's messages one by one: the answering bot's own replies stay its
 * own, and the other bots' replies become context messages that name their
 * author. Their tool calls are left out: only what they said carries over.
 */
export async function groupModelMessages(
  messages: UIMessage[],
  selfId: string,
  botNames: ReadonlyMap<string, string>,
  tools: ToolSet
): Promise<ModelMessage[]> {
  const authors = replyAuthors(messages)
  const result: ModelMessage[] = []

  for (const [index, message] of messages.entries()) {
    const author = authors[index]
    if (message.role === "assistant" && author && author !== selfId) {
      const text = message.parts
        .flatMap((part) => (part.type === "text" ? [part.text] : []))
        .join("")
        .trim()
      if (!text) continue
      const name = botNames.get(author) ?? "Another bot"
      result.push({
        role: "user",
        content: `[${name}, another bot in this group, replied:]\n${text}`,
      })
      continue
    }
    // `tools` re-applies each tool's toModelOutput (screenshots as images).
    result.push(
      ...(await convertToModelMessages([message], {
        tools,
        ignoreIncompleteToolCalls: true,
      }))
    )
  }
  return result
}
