"use server"

import { auth } from "@clerk/nextjs/server"
import { auth as triggerAuth } from "@trigger.dev/sdk"
import { and, eq, inArray } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import {
  chat,
  defaultStorage,
  type ChatStartSessionParams,
} from "@trigger.dev/sdk/ai"

import { db } from "@/db"
import {
  bots,
  chatMembers,
  chats,
  groupChatInsertSchema,
  type GroupChatInsert,
} from "@/db/schema"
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

/** Creates a group chat with the user's chosen bots. */
export async function createGroupChat(input: GroupChatInsert) {
  const { isAuthenticated, userId } = await auth()
  if (!isAuthenticated) throw new Error("Unauthorized")

  // The client already validated, but server actions are public endpoints.
  const data = groupChatInsertSchema.parse(input)
  const botIds = [...new Set(data.botIds)]

  // Only the user's own bots can join.
  const owned = await db
    .select({ id: bots.id })
    .from(bots)
    .where(and(inArray(bots.id, botIds), eq(bots.userId, userId)))
  if (owned.length !== botIds.length) throw new Error("Bot not found")

  const chat = await db.transaction(async (tx) => {
    const [chat] = await tx
      .insert(chats)
      .values({ userId, kind: "group", name: data.name })
      .returning()
    // Members are listed by joinedAt, and now() is the same for every row
    // in a transaction, so space them out to keep the order picked.
    const start = Date.now()
    await tx.insert(chatMembers).values(
      botIds.map((botId, index) => ({
        chatId: chat.id,
        botId,
        joinedAt: new Date(start + index),
      }))
    )
    return chat
  })

  revalidatePath("/", "layout")
  return chat
}
