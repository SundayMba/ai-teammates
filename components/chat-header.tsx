import { BotDialog, type EditableBot } from "@/components/bot-dialog"
import { DesktopPanelToggle } from "@/components/desktop-panel"
import { ChatIcon } from "@/components/group-chat-avatar"
import { GroupChatDialog } from "@/components/group-chat-dialog"
import { Button } from "@/components/ui/button"
import type { BotListItem } from "@/queries/bots"

/**
 * A direct chat's header edits its bot and toggles the desktop panel. A
 * group chat's header edits the group (name, members, delete); group chats
 * have no desktop panel.
 */
export function ChatHeader({
  chatId,
  name,
  group,
  bots,
  allBots = [],
}: {
  chatId: string
  name: string
  group: boolean
  /** The chat's bots in the order they joined; a direct chat has one. */
  bots: EditableBot[]
  /** Group chats: all of the user's bots, to pick members from. */
  allBots?: BotListItem[]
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

  const identityButton = (
    <Button variant="ghost" className="-ml-2 min-w-0 cursor-pointer gap-2 px-2">
      {identity}
    </Button>
  )

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-4">
      {group ? (
        // The group's faces and name open its edit dialog.
        <GroupChatDialog
          bots={allBots}
          group={{
            id: chatId,
            name,
            botIds: bots.map((member) => member.id),
          }}
          trigger={identityButton}
        />
      ) : bot ? (
        // The bot's face and name open its edit dialog.
        <BotDialog bot={bot} trigger={identityButton} />
      ) : (
        <div className="flex min-w-0 items-center gap-2">{identity}</div>
      )}
      {/* Opens the desktop panel on the right of the page. */}
      {!group && <DesktopPanelToggle />}
    </header>
  )
}
