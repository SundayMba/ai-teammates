// Runs in the Trigger.dev chat agent, outside Next.js, so this module is not
// marked "server-only".
import type { InferChatUIMessageFromTools } from "@trigger.dev/sdk/ai"
import { tool } from "ai"
import { z } from "zod"

import type { HandoffTool } from "@/lib/ai/handoff-tool"
import { DESKTOP_DISPLAY, ensureDesktop, type Sandbox } from "@/lib/sandbox"

/** Long outputs are cut so one command can't fill the model's context. */
const MAX_OUTPUT_CHARS = 20_000
const HOME = "/home/daytona"
/** The desktop the sandbox shows; coordinates are in these pixels. */
export const SCREEN = { width: 1280, height: 720 }

function clip(text: string) {
  return text.length > MAX_OUTPUT_CHARS
    ? `${text.slice(0, MAX_OUTPUT_CHARS)}\n[...cut off after ${MAX_OUTPUT_CHARS} characters]`
    : text
}

/** Paths may be relative to the home folder. */
function resolvePath(path: string) {
  return path.startsWith("/") ? path : `${HOME}/${path}`
}

const x = z
  .number()
  .int()
  .min(0)
  .max(SCREEN.width - 1)
  .describe("Pixels from the left edge of the screen.")
const y = z
  .number()
  .int()
  .min(0)
  .max(SCREEN.height - 1)
  .describe("Pixels from the top edge of the screen.")

export type Screenshot = {
  /** Base64 JPEG. */
  image: string
  mediaType: "image/jpeg"
  width: number
  height: number
  cursor: { x: number; y: number } | null
}

async function takeScreenshot(sandbox: Sandbox): Promise<Screenshot> {
  await ensureDesktop(sandbox)
  const shot = await sandbox.computerUse.screen.screenshot({
    format: "jpeg",
    quality: 70,
    showCursor: true,
  })
  if (!shot.screenshot) throw new Error("The screenshot came back empty.")
  return {
    image: shot.screenshot,
    mediaType: "image/jpeg",
    width: SCREEN.width,
    height: SCREEN.height,
    cursor: shot.cursorPosition
      ? { x: shot.cursorPosition.x, y: shot.cursorPosition.y }
      : null,
  }
}

/** The model sees the screenshot as an image, not as base64 text. */
function screenshotForModel({ output }: { output: Screenshot }) {
  const cursor = output.cursor
    ? ` The mouse is at (${output.cursor.x}, ${output.cursor.y}).`
    : ""
  return {
    type: "content" as const,
    value: [
      {
        type: "text" as const,
        text: `Screenshot of the ${output.width}x${output.height} screen.${cursor}`,
      },
      {
        type: "file" as const,
        mediaType: output.mediaType,
        data: { type: "data" as const, data: output.image },
      },
    ],
  }
}

/**
 * Tools that act on the bot's own sandbox. `getSandbox` returns the started
 * sandbox; it is called on first use, so a turn that uses no tool never
 * wakes the sandbox.
 */
export function createComputerTools(getSandbox: () => Promise<Sandbox>) {
  async function desktop() {
    const sandbox = await getSandbox()
    await ensureDesktop(sandbox)
    return sandbox
  }

  return {
    bash: tool({
      description:
        "Run a shell command in your sandbox and get its exit code and output (stdout and stderr together). Commands start in your home folder unless cwd is given. DISPLAY is set, so graphical apps open on the screen; start them in the background so the command returns, for example `nohup chromium >/dev/null 2>&1 &`.",
      inputSchema: z.object({
        command: z.string().min(1).describe("The command to run."),
        cwd: z
          .string()
          .optional()
          .describe("The folder to run it in. Defaults to the home folder."),
        timeoutSeconds: z
          .number()
          .int()
          .min(1)
          .max(600)
          .optional()
          .describe("How long to wait before giving up. Defaults to 120."),
      }),
      execute: async ({ command, cwd, timeoutSeconds }) => {
        // The desktop must be up for a graphical app the command opens, or
        // the app finds no display and quits.
        const sandbox = await desktop()
        const seconds = timeoutSeconds ?? 120
        const result = await sandbox.process.run(command, {
          cwd: cwd ? resolvePath(cwd) : HOME,
          env: { DISPLAY: DESKTOP_DISPLAY },
          timeoutSeconds: seconds,
        })
        if (result.reason === "timed_out") {
          throw new Error(
            `The command didn't finish within ${seconds} seconds and is still running in the background.`
          )
        }
        return {
          exitCode: result.exitCode ?? null,
          output: clip(result.output),
        }
      },
    }),

    read_file: tool({
      description:
        "Read a text file from your sandbox. Paths may be absolute or relative to your home folder.",
      inputSchema: z.object({
        path: z.string().min(1).describe("The file to read."),
      }),
      execute: async ({ path }) => {
        const sandbox = await getSandbox()
        const file = resolvePath(path)
        const content = await sandbox.fs.readText(file)
        return { path: file, content: clip(content) }
      },
    }),

    write_file: tool({
      description:
        "Write a text file in your sandbox, replacing it if it exists and creating missing folders. Paths may be absolute or relative to your home folder.",
      inputSchema: z.object({
        path: z.string().min(1).describe("The file to write."),
        content: z.string().describe("The whole new content of the file."),
      }),
      execute: async ({ path, content }) => {
        const sandbox = await getSandbox()
        const file = resolvePath(path)
        // Creates missing parent folders.
        await sandbox.fs.writeText(file, content)
        return { path: file, bytes: Buffer.byteLength(content, "utf8") }
      },
    }),

    list_files: tool({
      description:
        "List the files and folders in a folder of your sandbox. Defaults to your home folder.",
      inputSchema: z.object({
        path: z
          .string()
          .optional()
          .describe("The folder to list. Defaults to the home folder."),
      }),
      execute: async ({ path }) => {
        const sandbox = await getSandbox()
        const folder = path ? resolvePath(path) : HOME
        const { items } = await sandbox.fs.list(folder)
        return {
          path: folder,
          entries: items
            .map((file) => ({
              name: file.name,
              type: file.isDir ? ("folder" as const) : ("file" as const),
              size: file.size,
            }))
            .sort((a, b) => a.name.localeCompare(b.name)),
        }
      },
    }),

    mouse_click: tool({
      description:
        "Click the mouse at a point on the screen. Take a look with view_screen first to find where to click.",
      inputSchema: z.object({
        x,
        y,
        button: z
          .enum(["left", "right", "middle"])
          .optional()
          .describe("Defaults to left."),
        double: z.boolean().optional().describe("Double-click instead."),
      }),
      execute: async ({ x, y, button, double }) => {
        const sandbox = await desktop()
        await sandbox.computerUse.mouse.click({
          x,
          y,
          button: button ?? "left",
          double,
        })
        return { x, y, button: button ?? "left", double: double ?? false }
      },
    }),

    mouse_move: tool({
      description: "Move the mouse to a point on the screen without clicking.",
      inputSchema: z.object({ x, y }),
      execute: async ({ x, y }) => {
        const sandbox = await desktop()
        const position = await sandbox.computerUse.mouse.move({ x, y })
        return { x: position.x, y: position.y }
      },
    }),

    mouse_scroll: tool({
      description: "Scroll the mouse wheel at a point on the screen.",
      inputSchema: z.object({
        x,
        y,
        direction: z.enum(["up", "down"]),
        amount: z
          .number()
          .int()
          .min(1)
          .max(50)
          .optional()
          .describe("Wheel notches to scroll. Defaults to 3."),
      }),
      execute: async ({ x, y, direction, amount }) => {
        const sandbox = await desktop()
        await sandbox.computerUse.mouse.scroll({
          x,
          y,
          direction,
          amount: amount ?? 3,
        })
        return { x, y, direction, amount: amount ?? 3 }
      },
    }),

    keyboard_type: tool({
      description:
        "Type text with the keyboard into whatever has focus on the screen. A newline presses Enter.",
      inputSchema: z.object({
        text: z.string().min(1).describe("The text to type."),
      }),
      execute: async ({ text }) => {
        const sandbox = await desktop()
        await sandbox.computerUse.keyboard.type({ text })
        return { typed: text.length }
      },
    }),

    keyboard_press: tool({
      description:
        "Press one key, optionally with modifiers, for example enter, escape, tab, backspace, up, f5, or c with ctrl.",
      inputSchema: z.object({
        key: z
          .string()
          .min(1)
          .describe(
            "The key: a letter, digit, or a name such as enter, escape, tab, space, backspace, delete, home, end, pageup, pagedown, up, down, left, right, f1 to f12."
          ),
        modifiers: z
          .array(z.enum(["ctrl", "alt", "shift", "cmd"]))
          .optional()
          .describe("Keys to hold while pressing it."),
      }),
      execute: async ({ key, modifiers }) => {
        const sandbox = await desktop()
        await sandbox.computerUse.keyboard.key({ key, modifiers })
        return { key, modifiers: modifiers ?? [] }
      },
    }),

    view_screen: tool({
      description:
        "Take a screenshot so you can see what is on the screen, for example before clicking or to check what an action did. The person you're chatting with doesn't see it; use show_screen when they ask to see the screen.",
      inputSchema: z.object({}),
      execute: async () => takeScreenshot(await getSandbox()),
      toModelOutput: screenshotForModel,
    }),

    show_screen: tool({
      description:
        "Take a screenshot and show it to the person you're chatting with. Use it when they ask what is on the screen or want to see it. You see it too.",
      inputSchema: z.object({}),
      execute: async () => takeScreenshot(await getSandbox()),
      toModelOutput: screenshotForModel,
    }),
  }
}

export type ComputerTools = ReturnType<typeof createComputerTools>

/**
 * Chat messages with typed parts for the bots' tools (handoff only appears in
 * group chats), for the agent and UI.
 */
export type ChatUIMessage = InferChatUIMessageFromTools<
  ComputerTools & { handoff: HandoffTool }
>
