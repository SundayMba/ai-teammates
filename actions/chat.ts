"use server"

import { auth } from "@clerk/nextjs/server"
import { auth as triggerAuth } from "@trigger.dev/sdk"
import {
  chat,
  defaultStorage,
  type ChatStartSessionParams,
} from "@trigger.dev/sdk/ai"

import { getChat } from "@/queries/chats"
import type { chatAgent } from "@/trigger/chat"

/**
 * chatId comes from the browser, so every action checks that the signed-in
 * user owns the chat (getChat is scoped to the Clerk user).
 */
async function assertOwnsChat(chatId: string) {
  const { isAuthenticated } = await auth()
  if (!isAuthenticated) throw new Error("Unauthorized")
  if (!(await getChat(chatId))) throw new Error("Chat not found")
}

const start = chat.createStartSessionAction<typeof chatAgent>("chat")

/** Creates the chat's session and first run. Idempotent per chatId. */
export async function startChatSession(
  params: ChatStartSessionParams<typeof chatAgent>
) {
  await assertOwnsChat(params.chatId)
  return start(params)
}

/** A token scoped to this chat's session. The transport refreshes with it. */
export async function mintChatAccessToken(chatId: string) {
  await assertOwnsChat(chatId)
  return triggerAuth.createPublicToken({
    scopes: { read: { sessions: chatId }, write: { sessions: chatId } },
    expirationTime: "1h",
  })
}

const load = chat.createLoadTranscriptAction(defaultStorage)

/** The chat's saved messages, read from transcript storage. */
export async function loadTranscript(params: Parameters<typeof load>[0]) {
  await assertOwnsChat(params.chatId)
  return load(params)
}
