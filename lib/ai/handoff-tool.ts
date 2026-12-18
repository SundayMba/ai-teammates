// Runs in the Trigger.dev chat agent, outside Next.js, so this module is not
// marked "server-only".
import { tool } from "ai"
import { z } from "zod"

/** Another bot in the group, as the answering bot sees it. */
export type GroupBot = { id: string; name: string; job: string }

/**
 * Lets a bot in a group chat pass the person's message to another bot in the
 * group that suits it better. The turn ends with the call; the page then asks
 * the chosen bot to answer the same message.
 */
export function createHandoffTool(otherBots: GroupBot[]) {
  return tool({
    description:
      "Hand the person's message to another bot in this group chat when their job suits it better than yours. The other bot then answers it. Before calling it, tell the person in a sentence who you are handing them to and why. Call it at most once, as the last thing you do.",
    inputSchema: z.object({
      to: z
        .string()
        .min(1)
        .describe(
          `The name of the bot to hand to: one of ${otherBots.map((bot) => bot.name).join(", ")}.`
        ),
      reason: z
        .string()
        .min(1)
        .describe("Why that bot suits the message better, in one sentence."),
    }),
    execute: async ({ to, reason }) => {
      const target = otherBots.find(
        (bot) => bot.name.trim().toLowerCase() === to.trim().toLowerCase()
      )
      if (!target) {
        throw new Error(
          `No other bot in this group is called "${to}". Pick one of: ${otherBots.map((bot) => bot.name).join(", ")}.`
        )
      }
      return { botId: target.id, botName: target.name, reason }
    },
  })
}

export type HandoffTool = ReturnType<typeof createHandoffTool>
