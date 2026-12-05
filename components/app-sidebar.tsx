import { UserButton } from "@clerk/nextjs"
import { formatDistanceToNowStrict } from "date-fns"
import { Suspense } from "react"

import { ChatAvatar } from "@/components/chat-avatar"
import { NewChatMenu } from "@/components/new-chat-menu"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
} from "@/components/ui/sidebar"
import { getChats } from "@/queries/bots"

export function AppSidebar() {
  return (
    <Sidebar>
      <SidebarHeader className="flex-row justify-end">
        <NewChatMenu />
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
                  rootBox: "flex! w-full!",
                  userButtonTrigger:
                    "flex! h-12! w-full! items-center rounded-md p-2 text-left text-sm text-sidebar-foreground shadow-none ring-sidebar-ring outline-hidden transition-[width,height,padding] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus:shadow-none focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground",
                  userButtonBox:
                    "flex! w-full! min-w-0 flex-row-reverse! items-center justify-end! gap-2",
                  userButtonOuterIdentifier:
                    "truncate p-0 text-sm font-medium text-inherit",
                  userButtonAvatarBox: "size-6 shrink-0 rounded-lg",
                },
              }}
            />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}

async function ChatList() {
  const chats = await getChats()

  return chats.map((chat) => (
    <SidebarMenuItem key={chat.id}>
      <SidebarMenuButton size="lg" className="h-auto">
        {chat.bot && <ChatAvatar seed={chat.bot.avatar} />}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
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
      </SidebarMenuButton>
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
