"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import { SidebarMenuButton } from "@/components/ui/sidebar"

/** A sidebar chat link that shows as active while its chat is open. */
export function ChatMenuButton({
  chatId,
  tooltip,
  children,
}: {
  chatId: string
  tooltip: string
  children: React.ReactNode
}) {
  const href = `/chats/${chatId}`
  const isActive = usePathname() === href

  return (
    <SidebarMenuButton
      size="lg"
      tooltip={tooltip}
      isActive={isActive}
      // Hover is a lighter tint than the active chat, so only the open chat
      // looks selected while another row is hovered.
      className="h-auto group-data-[collapsible=icon]:justify-center hover:bg-sidebar-accent/50 data-open:hover:bg-sidebar-accent/50 data-active:bg-sidebar-accent data-active:hover:bg-sidebar-accent"
      render={<Link href={href} aria-current={isActive ? "page" : undefined} />}
    >
      {children}
    </SidebarMenuButton>
  )
}
