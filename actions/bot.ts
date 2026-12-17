"use server"

import { auth } from "@clerk/nextjs/server"
import { and, eq, inArray } from "drizzle-orm"
import { nanoid } from "nanoid"
import { revalidatePath } from "next/cache"

import { db } from "@/db"
import {
  botInsertSchema,
  bots,
  chatMembers,
  chats,
  type BotInsert,
} from "@/db/schema"
import { createBotSandbox, deleteBotSandbox } from "@/lib/sandbox"

export async function createBot(input: BotInsert) {
  const { isAuthenticated, userId } = await auth()
  if (!isAuthenticated) throw new Error("Unauthorized")

  // The client already validated, but server actions are public endpoints.
  const data = botInsertSchema.parse(input)

  // Every bot gets its own sandbox. Create it first so the bot row is never
  // saved without one.
  const botId = nanoid()
  const sandboxId = await createBotSandbox(botId, userId)

  // Create the bot, its direct chat, and the membership together: if any
  // insert fails, none of them are kept.
  const { bot, chat } = await db
    .transaction(async (tx) => {
      const [bot] = await tx
        .insert(bots)
        .values({
          ...data,
          id: botId,
          instructions: data.instructions || null,
          userId,
          sandboxId,
        })
        .returning()

      // Direct chats have no name; they show the bot's name.
      const [chat] = await tx
        .insert(chats)
        .values({ userId, kind: "direct" })
        .returning()

      await tx.insert(chatMembers).values({ chatId: chat.id, botId: bot.id })

      return { bot, chat }
    })
    .catch(async (error) => {
      // No bot was saved, so its sandbox would be orphaned.
      await deleteBotSandbox(sandboxId).catch(() => {})
      throw error
    })

  revalidatePath("/")
  return { bot, chat }
}

export async function updateBot(botId: string, input: BotInsert) {
  const { isAuthenticated, userId } = await auth()
  if (!isAuthenticated) throw new Error("Unauthorized")

  const data = botInsertSchema.parse(input)

  // Only the owner's bot matches, so another user's id updates nothing.
  const [bot] = await db
    .update(bots)
    .set({ ...data, instructions: data.instructions || null })
    .where(and(eq(bots.id, botId), eq(bots.userId, userId)))
    .returning()
  if (!bot) throw new Error("Bot not found")

  // The name and face show in the sidebar and chat headers on every page.
  revalidatePath("/", "layout")
  return bot
}

export async function deleteBot(botId: string) {
  const { isAuthenticated, userId } = await auth()
  if (!isAuthenticated) throw new Error("Unauthorized")

  // Only the owner's bot matches, so another user's id deletes nothing.
  const owned = await db.query.bots.findFirst({
    columns: { sandboxId: true },
    where: and(eq(bots.id, botId), eq(bots.userId, userId)),
  })
  if (!owned) throw new Error("Bot not found")

  // Delete the sandbox before the row: if this fails, the bot stays and
  // still knows its sandbox, so deleting it again can finish the job.
  if (owned.sandboxId) await deleteBotSandbox(owned.sandboxId)

  await db.transaction(async (tx) => {
    const bot = await tx.query.bots.findFirst({
      columns: { id: true },
      where: and(eq(bots.id, botId), eq(bots.userId, userId)),
    })
    if (!bot) throw new Error("Bot not found")

    // Its direct chats would be left without a bot, so remove them too.
    // Group chats stay; the bot's membership goes with the bot (cascade).
    const directChats = tx
      .select({ id: chatMembers.chatId })
      .from(chatMembers)
      .innerJoin(chats, eq(chats.id, chatMembers.chatId))
      .where(
        and(
          eq(chatMembers.botId, bot.id),
          eq(chats.kind, "direct"),
          eq(chats.userId, userId)
        )
      )
    await tx.delete(chats).where(inArray(chats.id, directChats))

    await tx.delete(bots).where(eq(bots.id, bot.id))
  })

  revalidatePath("/", "layout")
}
