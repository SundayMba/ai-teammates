import { ChatAvatar } from "@/components/chat-avatar"
import { cn } from "@/lib/utils"

/** At most this many faces show; the rest become a "+N" tile. */
const MAX_FACES = 3

/**
 * Where each item sits in the square, by how many items there are, as
 * percentages of the square: two overlap side by side, three form a
 * triangle, four fill a 2x2 grid.
 */
const LAYOUTS: Record<number, { left: number; top: number; size: number }[]> = {
  1: [{ left: 0, top: 0, size: 100 }],
  2: [
    { left: 0, top: 20, size: 60 },
    { left: 40, top: 20, size: 60 },
  ],
  3: [
    { left: 25, top: 0, size: 50 },
    { left: 0, top: 50, size: 50 },
    { left: 50, top: 50, size: 50 },
  ],
  4: [
    { left: 0, top: 0, size: 50 },
    { left: 50, top: 0, size: 50 },
    { left: 0, top: 50, size: 50 },
    { left: 50, top: 50, size: 50 },
  ],
}

type GroupChatAvatarProps = {
  /** The bots' avatar seeds, in the order they joined. */
  seeds: string[]
  /** Resize with size-*, like ChatAvatar (defaults to 32px). */
  className?: string
}

/**
 * A group chat's avatar: its bots' faces packed into the same square a
 * single ChatAvatar takes, so lists and headers line up either way.
 */
export function GroupChatAvatar({ seeds, className }: GroupChatAvatarProps) {
  const faces = seeds.slice(0, MAX_FACES)
  const rest = seeds.length - faces.length
  const items = rest > 0 ? [...faces, null] : faces
  const layout = LAYOUTS[Math.max(1, items.length)]

  return (
    // @container: the "+N" text scales with the square, whatever its size.
    <div className={cn("@container relative size-8 shrink-0", className)}>
      {items.map((seed, index) => {
        const { left, top, size } = layout[index]
        const style = {
          left: `${left}%`,
          top: `${top}%`,
          width: `${size}%`,
          height: `${size}%`,
        }
        return seed === null ? (
          <span
            key="rest"
            style={style}
            className="absolute flex items-center justify-center rounded-full bg-muted text-[22cqw] leading-none font-medium text-muted-foreground"
          >
            +{rest}
          </span>
        ) : (
          <span key={`${seed}-${index}`} style={style} className="absolute">
            <ChatAvatar seed={seed} className="size-full" />
          </span>
        )
      })}
    </div>
  )
}

/**
 * A chat's avatar: the group avatar for a group chat, the bot's face for a
 * direct chat. Both take the same square.
 */
export function ChatIcon({
  group,
  seeds,
  className,
}: {
  group: boolean
  /** The chat's bots' avatar seeds, in the order they joined. */
  seeds: string[]
  className?: string
}) {
  if (group) return <GroupChatAvatar seeds={seeds} className={className} />
  return seeds[0] ? <ChatAvatar seed={seeds[0]} className={className} /> : null
}
