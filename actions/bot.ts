"use server"

import { auth } from "@clerk/nextjs/server"
import { revalidatePath } from "next/cache"

import { db } from "@/db"
import { botInsertSchema, bots, type BotInsert } from "@/db/schema"

export async function createBot(input: BotInsert) {
  const { isAuthenticated, userId } = await auth()
  if (!isAuthenticated) throw new Error("Unauthorized")

  // The client already validated, but server actions are public endpoints.
  const data = botInsertSchema.parse(input)

  const [bot] = await db
    .insert(bots)
    .values({ ...data, instructions: data.instructions || null, userId })
    .returning()

  revalidatePath("/")
  return bot
}
