import "server-only"

import { auth } from "@clerk/nextjs/server"
import { asc, desc, eq } from "drizzle-orm"
import { cache } from "react"

import { db } from "@/db"
import { chatMembers, chats } from "@/db/schema"

/**
 * The signed-in user's chats, most recent first, each with its first bot
 * (group chats fall back to the first bot that joined).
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
        limit: 1,
        with: {
          bot: { columns: { id: true, name: true, avatar: true } },
        },
      },
    },
  })

  return rows.map(({ members, ...chat }) => ({
    ...chat,
    bot: members[0]?.bot ?? null,
  }))
})

export type ChatListItem = Awaited<ReturnType<typeof getChats>>[number]
