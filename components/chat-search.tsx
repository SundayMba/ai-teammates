"use client"

import { SearchIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { Suspense, use, useEffect, useState } from "react"

import { ChatIcon } from "@/components/group-chat-avatar"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Kbd } from "@/components/ui/kbd"
import { Spinner } from "@/components/ui/spinner"

export type ChatSearchItem = {
  id: string
  name: string
  preview: string | null
  /** A group chat shows its bots' faces together. */
  group: boolean
  /** The chat's bots' avatar seeds, in the order they joined. */
  avatars: string[]
}

/**
 * The button renders right away; only the list waits for the chats, so the
 * dialog's open state survives while the data streams in.
 */
export function ChatSearch({
  chatsPromise,
}: {
  chatsPromise: Promise<ChatSearchItem[]>
}) {
  const [open, setOpen] = useState(false)
  const router = useRouter()

  // Cmd+K (macOS) or Ctrl+K (Windows, Linux) toggles the search.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setOpen((current) => !current)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <>
      {/* Looks like an Input (its default classes), with the outline
          button's hover. In the collapsed sidebar it is a 32px icon button. */}
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-8 w-full min-w-0 cursor-pointer justify-start rounded-lg border border-input bg-transparent px-2.5 py-1 text-base font-normal text-muted-foreground transition-colors outline-none group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:border-transparent group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0! group-data-[collapsible=icon]:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30 dark:group-data-[collapsible=icon]:border-transparent dark:group-data-[collapsible=icon]:bg-transparent"
      >
        <SearchIcon data-icon="inline-start" />
        {/* Collapsed sidebar: icon only. */}
        <span className="group-data-[collapsible=icon]:hidden">Search</span>
        <Kbd className="ml-auto group-data-[collapsible=icon]:hidden">⌘K</Kbd>
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search chats"
        description="Find a chat by name or message."
      >
        <Command>
          <CommandInput placeholder="Search chats..." />
          <CommandList>
            <Suspense
              fallback={
                <div className="flex justify-center py-6">
                  <Spinner />
                </div>
              }
            >
              <ChatSearchResults
                chatsPromise={chatsPromise}
                onSelect={(chatId) => {
                  setOpen(false)
                  router.push(`/chats/${chatId}`)
                }}
              />
            </Suspense>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}

function ChatSearchResults({
  chatsPromise,
  onSelect,
}: {
  chatsPromise: Promise<ChatSearchItem[]>
  onSelect: (chatId: string) => void
}) {
  const chats = use(chatsPromise)

  return (
    <>
      <CommandEmpty>No chats found.</CommandEmpty>
      <CommandGroup heading="Chats">
        {chats.map((chat) => (
          <CommandItem
            key={chat.id}
            value={chat.id}
            keywords={[chat.name, chat.preview ?? ""]}
            onSelect={() => onSelect(chat.id)}
          >
            {chat.avatars.length > 0 && (
              <ChatIcon
                group={chat.group}
                seeds={chat.avatars}
                className="size-6"
              />
            )}
            <div className="flex min-w-0 flex-col">
              <span className="truncate">{chat.name}</span>
              {chat.preview && (
                <span className="truncate text-xs text-muted-foreground">
                  {chat.preview}
                </span>
              )}
            </div>
          </CommandItem>
        ))}
      </CommandGroup>
    </>
  )
}
