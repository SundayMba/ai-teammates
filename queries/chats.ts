import "server-only"

import { auth } from "@clerk/nextjs/server"
import { and, asc, eq } from "drizzle-orm"
import { cache } from "react"

import { db } from "@/db"
import { chatMembers, chats } from "@/db/schema"

/**
 * One of the signed-in user's chats, with its bots in the order they joined.
 * `bot` is the first: a direct chat's only bot. Returns null when the chat
 * doesn't exist or belongs to someone else.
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
  return {
    ...rest,
    bots: members.map((member) => member.bot),
    bot: members[0]?.bot ?? null,
  }
})

export type ChatDetail = NonNullable<Awaited<ReturnType<typeof getChat>>>
