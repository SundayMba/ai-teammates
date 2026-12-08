import { auth } from "@clerk/nextjs/server"
import { notFound } from "next/navigation"

import { Chat } from "@/components/chat"
import { ChatHeader } from "@/components/chat-header"
import { getChat } from "@/queries/chats"

export default async function ChatPage({
  params,
}: {
  params: Promise<{ chatId: string }>
}) {
  // Signed-out visitors are redirected to /sign-in.
  await auth.protect()

  const { chatId } = await params
  // Missing chats and other users' chats both 404.
  const chat = await getChat(chatId)
  if (!chat) notFound()

  const name = chat.name ?? chat.bot?.name ?? "Untitled chat"

  return (
    // Fill the viewport so the conversation scrolls, not the page.
    <div className="flex h-svh flex-col">
      <ChatHeader name={name} bot={chat.bot} />
      {/* key: a fresh chat state for each chat. */}
      <Chat key={chat.id} chatId={chat.id} botName={name} />
    </div>
  )
}
