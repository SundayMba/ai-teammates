import { BotDialog, type EditableBot } from "@/components/bot-dialog"
import { DesktopPanelToggle } from "@/components/desktop-panel"
import { ChatIcon } from "@/components/group-chat-avatar"
import { Button } from "@/components/ui/button"

/**
 * A direct chat's header edits its bot and toggles the desktop panel. A
 * group chat's header only shows the group: it has no desktop panel.
 */
export function ChatHeader({
  name,
  group,
  bots,
}: {
  name: string
  group: boolean
  /** The chat's bots in the order they joined; a direct chat has one. */
  bots: EditableBot[]
}) {
  const bot = group ? null : (bots[0] ?? null)
  const identity = (
    <>
      <ChatIcon
        group={group}
        seeds={bots.map((member) => member.avatar)}
        className="size-6"
      />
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
      {!group && <DesktopPanelToggle />}
    </header>
  )
}
