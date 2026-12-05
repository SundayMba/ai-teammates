import { Avatar, Style } from "@dicebear/core"
import gaze from "@dicebear/styles/gaze.json"
import Image from "next/image"

import { cn } from "@/lib/utils"

// Parse the style once and reuse it for every avatar.
const style = new Style(gaze)

type ChatAvatarProps = {
  /** Same seed, same face. */
  seed: string
  /** Eyes wander and blink while the body hops. */
  animated?: boolean
  /** Resize with size-* (defaults to 32px). */
  className?: string
}

export function ChatAvatar({
  seed,
  animated = false,
  className,
}: ChatAvatarProps) {
  const src = new Avatar(style, { seed, animation: animated }).toDataUri()

  return (
    <Image
      src={src}
      alt=""
      width={32}
      height={32}
      unoptimized
      className={cn("size-8 shrink-0", className)}
    />
  )
}
