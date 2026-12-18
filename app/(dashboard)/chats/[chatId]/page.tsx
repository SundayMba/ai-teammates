import { auth } from "@clerk/nextjs/server"
import { notFound } from "next/navigation"

import { Chat } from "@/components/chat"
import { ChatHeader } from "@/components/chat-header"
import { DesktopPanel, DesktopPanelProvider } from "@/components/desktop-panel"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import { getBots } from "@/queries/bots"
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
  const group = chat.kind === "group"

  const header = (
    <ChatHeader
      chatId={chat.id}
      name={name}
      group={group}
      bots={chat.bots}
      // A group's edit dialog picks members from all of the user's bots.
      allBots={group ? await getBots() : undefined}
    />
  )
  // key: a fresh chat state for each chat.
  const conversation = (
    <Chat
      key={chat.id}
      chatId={chat.id}
      name={name}
      group={group}
      bots={chat.bots}
    />
  )

  // Group chats have no desktop panel.
  if (group) {
    return (
      // Fill the viewport so the conversation scrolls, not the page.
      <div className="flex h-svh flex-col">
        {header}
        {conversation}
      </div>
    )
  }

  return (
    // The header's desktop button toggles the panel on the right.
    // key: each chat has its own bot, sandbox and desktop.
    <DesktopPanelProvider key={chat.id} chatId={chat.id} botName={name}>
      {/* Fill the viewport so the conversation scrolls, not the page. The
          group sets an inline height of 100%, so the fixed height goes on
          this wrapper rather than on the group. */}
      <div className="h-svh overflow-hidden">
        <ResizablePanelGroup orientation="horizontal">
          <ResizablePanel id="chat" minSize="30%">
            <div className="flex h-full min-w-0 flex-col">
              {header}
              {conversation}
            </div>
          </ResizablePanel>
          <ResizableHandle withHandle />
          <DesktopPanel />
        </ResizablePanelGroup>
      </div>
    </DesktopPanelProvider>
  )
}
