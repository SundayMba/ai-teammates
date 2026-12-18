import { UserButton } from "@clerk/nextjs"
import { formatDistanceToNowStrict } from "date-fns"
import { Suspense } from "react"

import { ChatMenuButton } from "@/components/chat-menu-button"
import { ChatSearch, type ChatSearchItem } from "@/components/chat-search"
import { ChatIcon } from "@/components/group-chat-avatar"
import { NewChatMenu } from "@/components/new-chat-menu"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarRail,
} from "@/components/ui/sidebar"
import { getBots, getChats } from "@/queries/bots"

export async function AppSidebar() {
  // A short list the group chat form picks from.
  const bots = await getBots()

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <NewChatMenu bots={bots} />
        {/* Not awaited: the button renders now, the list streams in. */}
        <ChatSearch chatsPromise={getSearchItems()} />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <Suspense fallback={<ChatListSkeleton />}>
                <ChatList />
              </Suspense>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            {/* Styled like a large SidebarMenuButton: avatar first, then name.
                The trigger fills the whole menu item, so the full row is clickable. */}
            <UserButton
              showName
              appearance={{
                elements: {
                  rootBox:
                    "flex! w-full! group-data-[collapsible=icon]:size-8!",
                  // Collapsed: a 32px square with just the avatar, like the
                  // other icon buttons.
                  userButtonTrigger:
                    "flex! h-12! w-full! items-center rounded-md p-2 text-left text-sm text-sidebar-foreground shadow-none ring-sidebar-ring outline-hidden transition-[width,height,padding] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus:shadow-none focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0!",
                  userButtonBox:
                    "flex! w-full! min-w-0 flex-row-reverse! items-center justify-end! gap-2 group-data-[collapsible=icon]:justify-center!",
                  userButtonOuterIdentifier:
                    "truncate p-0 text-sm font-medium text-inherit group-data-[collapsible=icon]:hidden",
                  userButtonAvatarBox: "size-6 shrink-0 rounded-lg",
                },
              }}
            />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

async function getSearchItems(): Promise<ChatSearchItem[]> {
  const chats = await getChats()

  return chats.map((chat) => ({
    id: chat.id,
    name: chat.name ?? chat.bot?.name ?? "Untitled chat",
    preview: chat.lastMessagePreview,
    group: chat.kind === "group",
    avatars: chat.bots.map((bot) => bot.avatar),
  }))
}

async function ChatList() {
  const chats = await getChats()

  return chats.map((chat) => (
    <SidebarMenuItem key={chat.id}>
      <ChatMenuButton
        chatId={chat.id}
        tooltip={chat.name ?? chat.bot?.name ?? "Untitled chat"}
      >
        <ChatIcon
          group={chat.kind === "group"}
          seeds={chat.bots.map((bot) => bot.avatar)}
          className="group-data-[collapsible=icon]:size-6"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 group-data-[collapsible=icon]:hidden">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate font-medium">
              {chat.name ?? chat.bot?.name ?? "Untitled chat"}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatDistanceToNowStrict(chat.lastMessageAt)}
            </span>
          </div>
          {chat.lastMessagePreview && (
            <span className="truncate text-xs text-muted-foreground">
              {chat.lastMessagePreview}
            </span>
          )}
        </div>
      </ChatMenuButton>
    </SidebarMenuItem>
  ))
}

function ChatListSkeleton() {
  return Array.from({ length: 3 }, (_, index) => (
    <SidebarMenuItem key={index}>
      <SidebarMenuSkeleton showIcon />
    </SidebarMenuItem>
  ))
}
