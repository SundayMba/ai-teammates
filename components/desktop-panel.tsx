"use client"

import { MaximizeIcon, MonitorIcon, RotateCcwIcon } from "lucide-react"
import {
  createContext,
  use,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { usePanelRef } from "react-resizable-panels"

import { getDesktopUrl } from "@/actions/desktop"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ResizablePanel } from "@/components/ui/resizable"
import { Spinner } from "@/components/ui/spinner"

type DesktopLink =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; url: string }
  | { status: "error"; message: string }

type DesktopPanelContextValue = {
  panelRef: ReturnType<typeof usePanelRef>
  open: boolean
  onPanelResize: (open: boolean) => void
  link: DesktopLink
  load: () => void
  setPanelSlot: (element: HTMLDivElement | null) => void
}

const DesktopPanelContext = createContext<DesktopPanelContextValue | null>(null)

function useDesktopPanel() {
  const context = use(DesktopPanelContext)
  if (!context) {
    throw new Error("Use the desktop panel inside DesktopPanelProvider.")
  }
  return context
}

/**
 * The bot's desktop, shown in the panel on the right and full screen in a
 * dialog. Its noVNC iframe is rendered once, here, and laid over whichever of
 * the two is showing, so it never moves in the DOM and never reloads.
 */
export function DesktopPanelProvider({
  chatId,
  botName,
  children,
}: {
  chatId: string
  botName: string
  children: ReactNode
}) {
  const panelRef = usePanelRef()
  const [open, setOpen] = useState(false)
  const [fullScreen, setFullScreen] = useState(false)
  const [link, setLink] = useState<DesktopLink>({ status: "idle" })
  const [panelSlot, setPanelSlot] = useState<HTMLDivElement | null>(null)
  const [dialogSlot, setDialogSlot] = useState<HTMLDivElement | null>(null)
  // onResize fires many times while the panel opens; ask for a link once.
  const requested = useRef(false)

  function load() {
    requested.current = true
    setLink({ status: "loading" })
    getDesktopUrl(chatId).then(
      (url) => setLink({ status: "ready", url }),
      (error: unknown) =>
        setLink({
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "Couldn't open the desktop.",
        })
    )
  }

  // The desktop loads the first time the panel opens, not with the page, so
  // viewing a chat doesn't wake its sandbox.
  function onPanelResize(nextOpen: boolean) {
    setOpen(nextOpen)
    if (nextOpen && !requested.current) load()
  }

  const target = fullScreen ? dialogSlot : open ? panelSlot : null

  return (
    <DesktopPanelContext
      value={{ panelRef, open, onPanelResize, link, load, setPanelSlot }}
    >
      {children}
      {link.status === "ready" && (
        <DesktopFrame
          url={link.url}
          target={target}
          fullScreen={fullScreen}
          onExpand={() => setFullScreen(true)}
        />
      )}
      <Dialog
        open={fullScreen}
        // Not modal: a modal dialog would pull keyboard focus back out of
        // the iframe, which sits outside it in the DOM.
        modal={false}
        disablePointerDismissal
        onOpenChange={(nextOpen, details) => {
          // Only the close button closes it. Keys and clicks belong to the
          // desktop while it's full screen.
          if (!nextOpen && details.reason !== "close-press") {
            details.cancel()
            return
          }
          setFullScreen(nextOpen)
        }}
      >
        <DialogContent className="flex h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] max-w-none flex-col gap-3 sm:max-w-none">
          <DialogHeader className="pr-8">
            <DialogTitle>{botName}&apos;s desktop</DialogTitle>
            <DialogDescription className="sr-only">
              The bot&apos;s sandbox desktop. Mouse and keyboard input go to it.
            </DialogDescription>
          </DialogHeader>
          {/* The shared iframe is laid over this box. */}
          <div
            ref={setDialogSlot}
            className="min-h-0 flex-1 overflow-hidden rounded-md bg-black"
          />
        </DialogContent>
      </Dialog>
    </DesktopPanelContext>
  )
}

/**
 * The one noVNC iframe. It stays in place in the DOM and follows `target`'s
 * position on screen; with no target it is hidden but stays connected.
 */
function DesktopFrame({
  url,
  target,
  fullScreen,
  onExpand,
}: {
  url: string
  target: HTMLElement | null
  fullScreen: boolean
  onExpand: () => void
}) {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    if (!target) {
      host.style.visibility = "hidden"
      return
    }

    // Follow the target every frame: it moves and resizes with the panel
    // handle, the sidebar and the dialog's opening animation.
    let frame = 0
    let last = ""
    const follow = () => {
      const rect = target.getBoundingClientRect()
      const key = `${rect.left},${rect.top},${rect.width},${rect.height}`
      if (key !== last) {
        last = key
        host.style.left = `${rect.left}px`
        host.style.top = `${rect.top}px`
        host.style.width = `${rect.width}px`
        host.style.height = `${rect.height}px`
        host.style.visibility =
          rect.width > 0 && rect.height > 0 ? "visible" : "hidden"
      }
      frame = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [target])

  return (
    <div
      ref={hostRef}
      // Above the dialog (z-50) when full screen; below popovers otherwise.
      className={fullScreen ? "fixed z-60" : "fixed z-40"}
      style={{ visibility: "hidden" }}
    >
      <iframe
        src={url}
        title="Bot desktop"
        allow="clipboard-read; clipboard-write"
        className="size-full border-0 bg-black"
      />
      {/* In the panel the preview is view-only: a click opens full screen. */}
      {!fullScreen && (
        <button
          type="button"
          onClick={onExpand}
          className="group absolute inset-0 flex cursor-zoom-in items-end justify-end p-2"
        >
          <span className="flex items-center gap-1.5 rounded-md bg-background/90 px-2 py-1 text-xs opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            <MaximizeIcon className="size-3.5" />
            Open full screen
          </span>
        </button>
      )}
    </div>
  )
}

/** The right-hand panel. Starts closed; the desktop shows over it. */
export function DesktopPanel() {
  const { panelRef, onPanelResize, link, load, setPanelSlot } =
    useDesktopPanel()

  return (
    <ResizablePanel
      id="desktop"
      panelRef={panelRef}
      collapsible
      collapsedSize={0}
      defaultSize={0}
      minSize="25%"
      maxSize="60%"
      // Also catches opening and closing by dragging the handle.
      onResize={(size) => onPanelResize(size.asPercentage > 0)}
    >
      <div className="flex size-full items-start p-3">
        {/* Pinned to the top, 4:3 like the 1024x768 desktop; the shared
            iframe is laid over it. */}
        <div
          ref={setPanelSlot}
          className="flex aspect-4/3 w-full items-center justify-center overflow-hidden rounded-md border bg-muted text-sm text-muted-foreground"
        >
          {link.status === "loading" && (
            <span className="flex items-center gap-2">
              <Spinner />
              Starting the desktop…
            </span>
          )}
          {link.status === "error" && (
            <div className="flex flex-col items-center gap-2 p-4 text-center">
              <p className="text-destructive">{link.message}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="cursor-pointer"
                onClick={load}
              >
                <RotateCcwIcon data-icon="inline-start" />
                Try again
              </Button>
            </div>
          )}
        </div>
      </div>
    </ResizablePanel>
  )
}

/** Opens and closes the desktop panel. */
export function DesktopPanelToggle() {
  const { panelRef, open } = useDesktopPanel()

  function toggle() {
    const panel = panelRef.current
    if (!panel) return
    if (!panel.isCollapsed()) {
      panel.collapse()
      return
    }
    panel.expand()
    // Never opened yet, so there's no earlier size to restore.
    if (panel.isCollapsed()) panel.resize("40%")
  }

  return (
    <Button
      type="button"
      variant={open ? "secondary" : "ghost"}
      size="icon-sm"
      aria-pressed={open}
      className="cursor-pointer"
      onClick={toggle}
    >
      <MonitorIcon />
      <span className="sr-only">{open ? "Hide desktop" : "Show desktop"}</span>
    </Button>
  )
}
