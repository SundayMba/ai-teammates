"use server"

import { auth } from "@clerk/nextjs/server"
import { eq } from "drizzle-orm"

import { db } from "@/db"
import { bots } from "@/db/schema"
import { ensureDesktop, openSandbox } from "@/lib/sandbox"
import { getChat } from "@/queries/chats"

/** noVNC's websockify proxy listens on this port in Daytona's default sandboxes. */
const NOVNC_PORT = 6080
/** How long the desktop link works; the page asks for a new one on reload. */
const LINK_SECONDS = 8 * 60 * 60

/**
 * The WebSocket address of the chat bot's desktop (its noVNC websockify
 * endpoint), made from a signed preview URL: it works only for that port,
 * expires, and needs no headers. The page connects to it with the noVNC
 * client directly. WebSocket connections skip Daytona's preview warning
 * page, which loading Daytona's own vnc.html in an iframe would show.
 * Starts the sandbox and its desktop if they aren't running.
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
  const { url } = await sandbox.getSignedPreviewUrl(NOVNC_PORT, LINK_SECONDS)

  return `${url.replace(/^https:/, "wss:")}/websockify`
}
