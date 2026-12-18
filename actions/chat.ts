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

/**
 * Checks a group chat form's input: validated again (server actions are
 * public endpoints), and only the user's own bots can join.
 */
async function parseGroupChat(input: GroupChatInsert, userId: string) {
  const data = groupChatInsertSchema.parse(input)
  const botIds = [...new Set(data.botIds)]

  const owned = await db
    .select({ id: bots.id })
    .from(bots)
    .where(and(inArray(bots.id, botIds), eq(bots.userId, userId)))
  if (owned.length !== botIds.length) throw new Error("Bot not found")

  return { name: data.name, botIds }
}

/**
 * Member rows for a group in the order picked. Members are listed by
 * joinedAt, and now() is the same for every row in a transaction, so their
 * times are spaced out to keep that order.
 */
function memberRows(chatId: string, botIds: string[]) {
  const start = Date.now()
  return botIds.map((botId, index) => ({
    chatId,
    botId,
    joinedAt: new Date(start + index),
  }))
}

/** Creates a group chat with the user's chosen bots. */
export async function createGroupChat(input: GroupChatInsert) {
  const { isAuthenticated, userId } = await auth()
  if (!isAuthenticated) throw new Error("Unauthorized")

  const data = await parseGroupChat(input, userId)
  const botIds = data.botIds

  const chat = await db.transaction(async (tx) => {
    const [chat] = await tx
      .insert(chats)
      .values({ userId, kind: "group", name: data.name })
      .returning()
    await tx.insert(chatMembers).values(memberRows(chat.id, botIds))
    return chat
  })

  revalidatePath("/", "layout")
  return chat
}

/** Renames a group chat and replaces its members with the ones picked. */
export async function updateGroupChat(chatId: string, input: GroupChatInsert) {
  const { isAuthenticated, userId } = await auth()
  if (!isAuthenticated) throw new Error("Unauthorized")

  const data = await parseGroupChat(input, userId)

  const chat = await db.transaction(async (tx) => {
    // Only the owner's group chat matches, so another user's id changes nothing.
    const [chat] = await tx
      .update(chats)
      .set({ name: data.name })
      .where(
        and(
          eq(chats.id, chatId),
          eq(chats.userId, userId),
          eq(chats.kind, "group")
        )
      )
      .returning()
    if (!chat) throw new Error("Chat not found")

    // The form lists current members first, in their order, then new ones,
    // so rewriting the rows keeps the order the members show in.
    await tx.delete(chatMembers).where(eq(chatMembers.chatId, chat.id))
    await tx.insert(chatMembers).values(memberRows(chat.id, data.botIds))
    return chat
  })

  // The name and faces show in the sidebar and the chat header.
  revalidatePath("/", "layout")
  return chat
}

/** Deletes a group chat. Its bots stay; their memberships go with it. */
export async function deleteGroupChat(chatId: string) {
  const { isAuthenticated, userId } = await auth()
  if (!isAuthenticated) throw new Error("Unauthorized")

  // Only the owner's group chat matches, so another user's id deletes nothing.
  const [chat] = await db
    .delete(chats)
    .where(
      and(
        eq(chats.id, chatId),
        eq(chats.userId, userId),
        eq(chats.kind, "group")
      )
    )
    .returning({ id: chats.id })
  if (!chat) throw new Error("Chat not found")

  revalidatePath("/", "layout")
}
