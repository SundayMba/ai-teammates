import "server-only"

import { auth } from "@clerk/nextjs/server"
import { asc, desc, eq } from "drizzle-orm"
import { cache } from "react"

import { db } from "@/db"
import { bots, chatMembers, chats } from "@/db/schema"

/**
 * The signed-in user's chats, most recent first, each with its bots in the
 * order they joined. `bot` is the first: a direct chat's only bot.
 * Cached per request, so the sidebar list and the search share one query.
 */
export const getChats = cache(async () => {
  const { isAuthenticated, userId } = await auth()
  if (!isAuthenticated) return []

  const rows = await db.query.chats.findMany({
    columns: {
      id: true,
      kind: true,
      name: true,
      lastMessagePreview: true,
      lastMessageAt: true,
    },
    where: eq(chats.userId, userId),
    orderBy: desc(chats.lastMessageAt),
    with: {
      members: {
        columns: {},
        orderBy: asc(chatMembers.joinedAt),
        with: {
          bot: { columns: { id: true, name: true, avatar: true } },
        },
      },
    },
  })

  return rows.map(({ members, ...chat }) => ({
    ...chat,
    bots: members.map((member) => member.bot),
    bot: members[0]?.bot ?? null,
  }))
})

export type ChatListItem = Awaited<ReturnType<typeof getChats>>[number]

/** The signed-in user's bots, oldest first, for picking group chat members. */
export const getBots = cache(async () => {
  const { isAuthenticated, userId } = await auth()
  if (!isAuthenticated) return []

  return db.query.bots.findMany({
    columns: { id: true, name: true, avatar: true },
    where: eq(bots.userId, userId),
    orderBy: asc(bots.createdAt),
  })
})

export type BotListItem = Awaited<ReturnType<typeof getBots>>[number]
