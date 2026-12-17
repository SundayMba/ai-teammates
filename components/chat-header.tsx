import { BotDialog, type EditableBot } from "@/components/bot-dialog"
import { ChatAvatar } from "@/components/chat-avatar"
import { DesktopPanelToggle } from "@/components/desktop-panel"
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
      {/* Opens the desktop panel on the right of the page. */}
      <DesktopPanelToggle />
    </header>
  )
}
