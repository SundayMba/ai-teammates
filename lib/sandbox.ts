// Used by the bot server actions and by the Trigger.dev chat agent, which
// runs outside Next.js, so this module is not marked "server-only".
import { Daytona } from "@daytona/sdk"
import { DaytonaNotFoundError, type Sandbox } from "@daytona/sdk/v0"

export type { Sandbox }

// One client per process. It reads DAYTONA_API_KEY from the environment.
// The project uses Daytona v0 (app.daytona.io), so every call goes through
// the v0 namespace.
let client: Daytona | undefined
function daytona() {
  client ??= new Daytona()
  return client.v0
}

// Creates the bot's sandbox and returns its ID. Daytona v0 sandboxes stop on
// their own when idle, so code that uses one starts it first (openSandbox).
export async function createBotSandbox(botId: string, userId: string) {
  const sandbox = await daytona().create({
    labels: { app: "ai-teammates", botId, userId },
  })
  return sandbox.id
}

// Deletes the bot's sandbox. A sandbox that is already gone counts as deleted.
export async function deleteBotSandbox(sandboxId: string) {
  try {
    const sandbox = await daytona().get(sandboxId)
    await sandbox.delete()
  } catch (error) {
    if (error instanceof DaytonaNotFoundError) return
    throw error
  }
}

/** The sandbox, started if it had stopped, ready for commands and files. */
export async function openSandbox(sandboxId: string) {
  const sandbox = await daytona().get(sandboxId)
  if (sandbox.state !== "started") await sandbox.start(120)
  return sandbox
}

/**
 * Starts the sandbox's desktop (the X display, window manager and VNC) if it
 * isn't running. It doesn't survive a sandbox stop, so check before each use.
 */
export async function ensureDesktop(sandbox: Sandbox) {
  const { status } = await sandbox.computerUse.getStatus()
  if (status !== "active") await sandbox.computerUse.start()
}
