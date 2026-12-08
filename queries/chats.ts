import "server-only"

import { auth } from "@clerk/nextjs/server"
import { and, asc, eq } from "drizzle-orm"
import { cache } from "react"

import { db } from "@/db"
import { chatMembers, chats } from "@/db/schema"

/**
 * One of the signed-in user's chats, with its first bot (group chats fall
 * back to the first bot that joined). Returns null when the chat doesn't
 * exist or belongs to someone else.
 */
export const getChat = cache(async (chatId: string) => {
  const { isAuthenticated, userId } = await auth()
  if (!isAuthenticated) return null

  const chat = await db.query.chats.findFirst({
    columns: {
      id: true,
      kind: true,
      name: true,
      lastMessageAt: true,
    },
    where: and(eq(chats.id, chatId), eq(chats.userId, userId)),
    with: {
      members: {
        columns: {},
        orderBy: asc(chatMembers.joinedAt),
        limit: 1,
        with: {
          bot: {
            columns: {
              id: true,
              name: true,
              avatar: true,
              job: true,
              instructions: true,
            },
          },
        },
      },
    },
  })
  if (!chat) return null

  const { members, ...rest } = chat
  return { ...rest, bot: members[0]?.bot ?? null }
})

export type ChatDetail = NonNullable<Awaited<ReturnType<typeof getChat>>>
