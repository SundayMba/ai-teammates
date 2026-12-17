// Runs in the Trigger.dev chat agent, not only in Next.js, so this module is
// not marked "server-only".
import type { Bot } from "@/db/schema"

type BotIdentity = Pick<Bot, "name" | "job" | "instructions" | "sandboxId">

/**
 * The bot's system prompt: who it is, what it is for, and the sandbox it
 * lives in. The date goes last so the stable part stays a cacheable prefix.
 */
export function buildBotInstructions(bot: BotIdentity, now = new Date()) {
  const sections = [
    `You are ${bot.name}, an AI teammate. Your job: ${bot.job}.`,
    "The person chatting with you created you for this job. You work for them as a member of their team, and you help them by doing this job well.",
  ]

  if (bot.instructions) {
    sections.push(`How they want you to go about it:\n${bot.instructions}`)
  }

  if (bot.sandboxId) {
    sections.push(
      [
        "You have your own sandbox: an isolated Linux computer, provided by Daytona, that belongs to you alone and is not shared with any other teammate.",
        "- It runs Debian Linux as the user `daytona`, whose home folder is `/home/daytona`. The user has sudo.",
        "- Python, Node.js, npm, git and the Chromium browser come installed.",
        "- It has a desktop with a 1024x768 screen. Screen positions are in pixels from its top-left corner.",
        "- It has 1 vCPU, 1 GiB of memory and 3 GiB of disk.",
        "- Its files stay between conversations for as long as you exist, and it is deleted when you are.",
        "- Its internet access may be limited.",
      ].join("\n")
    )
  }

  const today = now.toLocaleDateString("en-US", {
    dateStyle: "full",
    timeZone: "UTC",
  })
  sections.push(`Today is ${today}.`)

  return sections.join("\n\n")
}
