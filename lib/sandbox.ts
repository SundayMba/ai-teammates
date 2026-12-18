// Used by the bot server actions and by the Trigger.dev chat agent, which
// runs outside Next.js, so this module is not marked "server-only".
import { Daytona } from "@daytona/sdk"
import { NotFoundError, type Sandbox } from "@daytona/sdk/v2"

export type { Sandbox }

/**
 * The image every bot's sandbox boots from, built from sandbox/Dockerfile
 * with `npm run sandbox:image`. It has the apps; the desktop comes from
 * Daytona's runtime.
 */
const BOT_IMAGE = "ai-teammates-bot"

/** The X display the Daytona v2 desktop runs on. */
export const DESKTOP_DISPLAY = ":99"

/**
 * The bot's memory: a Markdown file in its sandbox that it reads and writes
 * itself, so what it learns in one chat (direct or group) carries over to
 * the others.
 */
export const MEMORY_FILE = "/home/daytona/memory.md"

// One client per process. It reads DAYTONA_API_KEY, a Daytona v2 project API
// key, from the environment.
let client: Daytona | undefined
function daytona() {
  client ??= new Daytona()
  return client.v2
}

/**
 * Creates the bot's sandbox, with an empty memory file, and returns its ID.
 * It is persistent, so its disk lives as long as the bot. It pauses after 15
 * idle minutes, and after 24 hours of running, keeping its memory and
 * desktop; openSandbox resumes it.
 */
export async function createBotSandbox(botId: string, userId: string) {
  const sandbox = await daytona().create(BOT_IMAGE, {
    persistent: true,
    labels: { app: "ai-teammates", botId, userId },
    lifecyclePolicy: {
      timeoutSeconds: 24 * 60 * 60,
      onTimeout: "pause",
      idleExpirySeconds: 15 * 60,
      onIdleTimeout: "pause",
    },
  })
  try {
    await sandbox.fs.writeText(MEMORY_FILE, "")
  } catch (error) {
    // A bot without its memory file isn't set up, so don't keep the sandbox.
    await sandbox.delete().catch(() => {})
    throw error
  }
  return sandbox.id
}

// Deletes the bot's sandbox. A sandbox that is already gone counts as deleted.
export async function deleteBotSandbox(sandboxId: string) {
  try {
    await daytona().delete(sandboxId)
  } catch (error) {
    if (error instanceof NotFoundError) return
    throw error
  }
}

/** The sandbox, resumed or started if it isn't running. */
export async function openSandbox(sandboxId: string) {
  const sandbox = await daytona().get(sandboxId)
  // Let a pause, stop or start that is under way finish first.
  if (!["started", "paused", "stopped"].includes(sandbox.state)) {
    await sandbox.wait({
      until: ["started", "paused", "stopped"],
      timeoutSeconds: 120,
    })
  }
  if (sandbox.state === "paused") await sandbox.resume({ timeoutSeconds: 120 })
  if (sandbox.state === "stopped") await sandbox.start({ timeoutSeconds: 120 })
  return sandbox
}

/**
 * Starts the sandbox's desktop if it isn't ready, or restarts it if it
 * failed. It survives a pause but not a stop, so check before each use.
 */
export async function ensureDesktop(sandbox: Sandbox) {
  const { desktop } = await sandbox.computerUse.status()
  if (desktop === "ready") return
  if (desktop === "failed") await sandbox.computerUse.restart()
  else await sandbox.computerUse.start()
}

/**
 * A WebSocket address for a VNC client to show the sandbox's desktop. Its
 * token reaches only this sandbox's desktop (not its files, commands or
 * ports) and expires, so it can go to the browser.
 */
export async function desktopVncUrl(sandbox: Sandbox, ttlSeconds: number) {
  const [{ accessToken }, host] = await Promise.all([
    sandbox.createAccessToken({
      operations: ["desktop"],
      ports: [],
      ttlSeconds,
    }),
    toolboxProxyHost(sandbox.id),
  ])
  const query = new URLSearchParams({ daytona_token: accessToken })
  return `wss://${host}/vnc/${sandbox.id}?${query}`
}

/**
 * The host of the sandbox's region proxy, which serves its desktop. The SDK
 * keeps the toolbox proxy URL private, so this reads it from the API.
 */
async function toolboxProxyHost(sandboxId: string) {
  const apiUrl = process.env.DAYTONA_V2_API_URL ?? "https://api.daytona.com"
  const response = await fetch(`${apiUrl}/sandboxes/${sandboxId}`, {
    headers: { authorization: `Bearer ${process.env.DAYTONA_API_KEY}` },
  })
  if (!response.ok) {
    throw new Error(`Couldn't look up the sandbox (${response.status}).`)
  }
  const { toolbox_proxy_url: url } = (await response.json()) as {
    toolbox_proxy_url?: string
  }
  if (!url) throw new Error("The sandbox has no desktop address.")
  return new URL(url).host
}
