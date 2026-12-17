"use server"

import { auth } from "@clerk/nextjs/server"
import { eq } from "drizzle-orm"

import { db } from "@/db"
import { bots } from "@/db/schema"
import { desktopVncUrl, ensureDesktop, openSandbox } from "@/lib/sandbox"
import { getChat } from "@/queries/chats"

/** How long the desktop link works; the page asks for a new one on reload. */
const LINK_SECONDS = 8 * 60 * 60

/**
 * The WebSocket address of the chat bot's desktop, for the page's noVNC
 * client. Its token reaches only that sandbox's desktop and expires, so it
 * can go to the browser. Resumes the sandbox and starts its desktop if
 * needed.
 */
export async function getDesktopUrl(chatId: string) {
  const { isAuthenticated } = await auth()
  if (!isAuthenticated) throw new Error("Unauthorized")

  // chatId comes from the browser; getChat only finds the user's own chats.
  const chat = await getChat(chatId)
  if (!chat?.bot) throw new Error("Chat not found")

  const bot = await db.query.bots.findFirst({
    columns: { sandboxId: true },
    where: eq(bots.id, chat.bot.id),
  })
  if (!bot?.sandboxId) throw new Error("This bot has no sandbox.")

  const sandbox = await openSandbox(bot.sandboxId)
  await ensureDesktop(sandbox)
  return desktopVncUrl(sandbox, LINK_SECONDS)
}
