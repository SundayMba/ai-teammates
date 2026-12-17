"use server"

import { auth } from "@clerk/nextjs/server"
import { eq } from "drizzle-orm"

import { db } from "@/db"
import { bots } from "@/db/schema"
import { ensureDesktop, openSandbox } from "@/lib/sandbox"
import { getChat } from "@/queries/chats"

/** noVNC's web client listens on this port in Daytona's default sandboxes. */
const NOVNC_PORT = 6080
/** How long the desktop link works; the page asks for a new one on reload. */
const LINK_SECONDS = 8 * 60 * 60

/**
 * A link to the chat bot's desktop for the noVNC web client, made with a
 * signed preview URL: it works only for that port, expires, and needs no
 * headers, so it can be embedded in an iframe. Starts the sandbox and its
 * desktop if they aren't running.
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

  const params = new URLSearchParams({
    autoconnect: "true",
    // Scale the 1024x768 desktop to fit the frame, in the panel and full screen.
    resize: "scale",
    // Reconnect on its own after a network blip or a sandbox restart.
    reconnect: "true",
    reconnect_delay: "2000",
  })
  return `${url}/vnc.html?${params}`
}
