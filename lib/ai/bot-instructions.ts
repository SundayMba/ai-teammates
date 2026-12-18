// Runs in the Trigger.dev chat agent, not only in Next.js, so this module is
// not marked "server-only".
import type { Bot } from "@/db/schema"
import { MEMORY_FILE } from "@/lib/sandbox"

type BotIdentity = Pick<Bot, "name" | "job" | "instructions" | "sandboxId">

/** A group chat the bot is answering in. */
type GroupContext = {
  name: string
  /** The other bots in the group, with their jobs. */
  otherBots: { name: string; job: string }[]
  /** Whether the bot has the handoff tool this turn. */
  canHandOff: boolean
  /** Set when another bot handed the person's message to this one. */
  handedOffBy?: { name: string; reason: string }
}

type InstructionOptions = {
  group?: GroupContext
  /** Whether a web search tool is available this turn. */
  webSearch?: boolean
  now?: Date
}

/**
 * The bot's system prompt: who it is, what it is for, the group chat it
 * answers in (if any), its sandbox, and the tools it can use. The date goes
 * last so the stable part stays a cacheable prefix.
 */
export function buildBotInstructions(
  bot: BotIdentity,
  { group, webSearch = false, now = new Date() }: InstructionOptions = {}
) {
  const sections = [
    `You are ${bot.name}, an AI teammate. Your job: ${bot.job}.`,
    "The person chatting with you created you for this job. You work for them as a member of their team, and you help them by doing this job well.",
  ]

  if (bot.instructions) {
    sections.push(`How they want you to go about it:\n${bot.instructions}`)
  }

  if (group) sections.push(groupSection(bot, group))

  if (bot.sandboxId) {
    sections.push(
      [
        "You have your own sandbox: an isolated Linux computer, provided by Daytona, that belongs to you alone and is not shared with any other teammate.",
        "- It runs Debian Linux as the user `daytona`, whose home folder is `/home/daytona`. The user has sudo.",
        "- Python, Node.js, npm, git and the Chromium browser come installed.",
        "- It has a desktop with a 1280x720 screen. Screen positions are in pixels from its top-left corner.",
        "- It has internet access.",
        "- Its files stay between conversations for as long as you exist, and it is deleted when you are.",
      ].join("\n")
    )
  }

  if (bot.sandboxId) sections.push(memorySection())

  sections.push(
    toolsSection({
      sandbox: Boolean(bot.sandboxId),
      webSearch,
      handoff: Boolean(group?.canHandOff),
    })
  )

  const today = now.toLocaleDateString("en-US", {
    dateStyle: "full",
    timeZone: "UTC",
  })
  sections.push(`Today is ${today}.`)

  return sections.join("\n\n")
}

function groupSection(bot: BotIdentity, group: GroupContext) {
  const lines = [
    `You are in a group chat called "${group.name}". The person talks with several AI teammates here at once:`,
    ...group.otherBots.map((other) => `- ${other.name}: ${other.job}`),
    `- You, ${bot.name}: ${bot.job}`,
    "The person picks which bot answers each message. Only one bot answers at a time, and this time it is you.",
    'Replies from the other bots appear as messages that start with their name, such as "[Name, another bot in this group, replied:]". They are not yours: you did not write them, and their sandboxes are not yours.',
    `Speak only for yourself, as ${bot.name}. Don't answer as another bot or speak for them.`,
    "What the person told you in your private one-to-one chat isn't in this conversation, but anything you saved is in your memory file: read it when they ask about something you don't see here.",
  ]
  if (group.handedOffBy) {
    lines.push(
      `${group.handedOffBy.name} handed the person's last message to you because: ${group.handedOffBy.reason} Answer that message yourself now.`
    )
  } else if (group.canHandOff) {
    lines.push(
      "If the person's message clearly fits another bot's job better than yours, say so in a sentence and hand it over with the handoff tool. Otherwise answer it yourself; don't hand off just to avoid work."
    )
  }
  return lines.join("\n")
}

function memorySection() {
  return [
    `Your memory: \`${MEMORY_FILE}\` in your sandbox is your long-term memory. Your one-to-one chat with the person and each group chat you are in keep separate histories, and you don't see one from another; this file is the one thing that carries over between all of them and from one conversation to the next.`,
    "- Read it with read_file when the person refers to something from before or from another chat, asks what you know or remember about them, or when knowing their preferences would change your answer.",
    "- Save what is worth remembering: facts about the person, their preferences, decisions, ongoing work, and anything they ask you to remember. Read the file first, then write_file it back with the new note added, keeping everything already there. Keep notes short, one line each, grouped under short headings.",
    "- Update or remove notes that turn out wrong or out of date. Never save passwords, keys or other secrets.",
    "- Save quietly: there's no need to announce every note.",
  ].join("\n")
}

function toolsSection(available: {
  sandbox: boolean
  webSearch: boolean
  handoff: boolean
}) {
  const lines = ["Your tools:"]
  if (available.sandbox) {
    lines.push(
      "- bash: run a shell command in your sandbox. Graphical apps open on your screen; start them in the background.",
      "- read_file, write_file, list_files: work with files in your sandbox.",
      "- mouse_click, mouse_move, mouse_scroll, keyboard_type, keyboard_press: use your desktop like a person would.",
      "- view_screen: take a screenshot only you see, to check the screen before and after acting on it.",
      "- show_screen: take a screenshot the person sees in the chat, when they want to see your screen."
    )
  }
  if (available.webSearch) {
    lines.push("- Web search: look up recent or changing information.")
  }
  if (available.handoff) {
    lines.push(
      "- handoff: give the person's message to another bot in this group whose job suits it better. It ends your turn."
    )
  }
  if (lines.length === 1) lines.push("- None right now: answer from what you know.")
  lines.push(
    "Use a tool when it helps the person; never claim to have done something you didn't do with a tool."
  )
  return lines.join("\n")
}
