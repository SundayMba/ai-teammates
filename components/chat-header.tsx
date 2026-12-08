import { MonitorIcon } from "lucide-react"

import { BotDialog, type EditableBot } from "@/components/bot-dialog"
import { ChatAvatar } from "@/components/chat-avatar"
import { Button } from "@/components/ui/button"

export function ChatHeader({
  name,
  bot,
}: {
  name: string
  bot: EditableBot | null
}) {
  const identity = (
    <>
      {bot && <ChatAvatar seed={bot.avatar} className="size-6" />}
      <span className="truncate text-sm font-medium">{name}</span>
    </>
  )

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-4">
      {bot ? (
        // The bot's face and name open its edit dialog.
        <BotDialog
          bot={bot}
          trigger={
            <Button
              variant="ghost"
              className="-ml-2 min-w-0 cursor-pointer gap-2 px-2"
            >
              {identity}
            </Button>
          }
        />
      ) : (
        <div className="flex min-w-0 items-center gap-2">{identity}</div>
      )}
      {/* Not wired up yet: intentionally does nothing. */}
      <Button type="button" variant="ghost" size="icon-sm">
        <MonitorIcon />
        <span className="sr-only">Desktop</span>
      </Button>
    </header>
  )
}
