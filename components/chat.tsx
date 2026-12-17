"use client"

import { useChat } from "@ai-sdk/react"
import {
  useLoadTranscript,
  useTriggerChatTransport,
} from "@trigger.dev/sdk/chat/react"
import { MessageSquareIcon, MonitorIcon, RotateCcwIcon } from "lucide-react"
import { useState } from "react"

import {
  loadTranscript,
  mintChatAccessToken,
  startChatSession,
} from "@/actions/chat"

import {
  Attachment,
  AttachmentPreview,
  AttachmentRemove,
  Attachments,
} from "@/components/ai-elements/attachments"
import { CodeBlock } from "@/components/ai-elements/code-block"
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation"
import {
  Message,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message"
import { Shimmer } from "@/components/ai-elements/shimmer"
import {
  Source,
  Sources,
  SourcesContent,
  SourcesTrigger,
} from "@/components/ai-elements/sources"
import {
  PromptInput,
  PromptInputActionAddAttachments,
  PromptInputActionMenu,
  PromptInputActionMenuContent,
  PromptInputActionMenuTrigger,
  PromptInputBody,
  PromptInputFooter,
  PromptInputHeader,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  usePromptInputAttachments,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input"
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
} from "@/components/ai-elements/tool"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import type { ChatUIMessage } from "@/lib/ai/computer-tools"
import type { chatAgent } from "@/trigger/chat"

type MessagePart = ChatUIMessage["parts"][number]

/**
 * A streaming AI chat backed by the Trigger.dev chat agent. The conversation
 * is saved per chatId, so its history is loaded before the chat connects.
 */
export function Chat({ chatId, botName }: { chatId: string; botName: string }) {
  // `typeof chatAgent` is a type-only import: the task code stays on the server.
  const transport = useTriggerChatTransport<typeof chatAgent>({
    task: "chat",
    accessToken: ({ chatId }) => mintChatAccessToken(chatId),
    startSession: ({ chatId, clientData }) =>
      startChatSession({ chatId, clientData }),
  })
  // Also seeds the transport's resume cursor from the saved transcript.
  const { messages, isLoading } = useLoadTranscript(chatId, loadTranscript, {
    transport,
  })

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner />
      </div>
    )
  }

  return (
    <ChatView
      chatId={chatId}
      botName={botName}
      transport={transport}
      // Saved by this chat's agent, so its parts match ChatUIMessage.
      initialMessages={(messages ?? []) as ChatUIMessage[]}
    />
  )
}

function ChatView({
  chatId,
  botName,
  transport,
  initialMessages,
}: {
  chatId: string
  botName: string
  transport: ReturnType<typeof useTriggerChatTransport<typeof chatAgent>>
  initialMessages: ChatUIMessage[]
}) {
  const [input, setInput] = useState("")
  const {
    messages,
    sendMessage,
    regenerate,
    status,
    stop: stopLocally,
    error,
  } = useChat<ChatUIMessage>({
    id: chatId,
    messages: initialMessages,
    transport,
    // Reconnect to a reply that was still streaming when the page loaded.
    resume: initialMessages.length > 0,
  })

  // useChat's stop() alone doesn't reach the agent after a resume.
  function stop() {
    stopLocally()
    transport.stopGeneration(chatId)
  }

  function handleSubmit(message: PromptInputMessage) {
    if (!message.text.trim() && message.files.length === 0) return
    sendMessage({ text: message.text, files: message.files })
    setInput("")
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Conversation>
        {/* Extra room below the last reply, so it doesn't sit against the
            input (like ChatGPT). */}
        <ConversationContent className="pb-32">
          {messages.length === 0 ? (
            <ConversationEmptyState
              icon={<MessageSquareIcon className="size-10" />}
              title={`Chat with ${botName}`}
              description="Send a message to get started."
            />
          ) : (
            messages.map((message, index) => {
              const sources = message.parts.filter(
                (part) => part.type === "source-url"
              )
              const isLast = index === messages.length - 1
              const lastPart = message.parts.at(-1)
              // Something is on its way but nothing new is showing yet: no
              // text so far, or a tool call has just finished.
              const isWorking =
                isLast &&
                message.role === "assistant" &&
                (status === "submitted" || status === "streaming") &&
                (lastPart?.type !== "text" || lastPart.text.length === 0)

              return (
                <Message from={message.role} key={message.id}>
                  {/* Text and tool calls in the order they happened. */}
                  {message.parts.map((part, partIndex) => {
                    const key = `${message.id}-${partIndex}`
                    if (part.type === "text") {
                      if (part.text.length === 0) return null
                      return (
                        // Both sides are rounded bubbles.
                        <MessageContent
                          key={key}
                          className="rounded-2xl bg-secondary px-3 py-2 group-[.is-user]:rounded-2xl group-[.is-user]:px-3 group-[.is-user]:py-2"
                        >
                          <MessageResponse>
                            {stripCitationMarkers(part.text)}
                          </MessageResponse>
                        </MessageContent>
                      )
                    }
                    return <ToolCall key={key} part={part} />
                  })}
                  {isWorking && (
                    <Shimmer className="text-sm">
                      {lastPart && lastPart.type !== "text"
                        ? "Working…"
                        : "Thinking…"}
                    </Shimmer>
                  )}
                  {/* Web pages the answer came from. */}
                  {sources.length > 0 && (
                    <Sources>
                      <SourcesTrigger count={sources.length} />
                      <SourcesContent>
                        {sources.map((source) => (
                          <Source
                            key={source.sourceId}
                            href={source.url}
                            title={source.title ?? new URL(source.url).hostname}
                          />
                        ))}
                      </SourcesContent>
                    </Sources>
                  )}
                </Message>
              )
            })
          )}
          {error && (
            <div className="flex items-center gap-2 text-sm text-destructive">
              <p>
                {error.message || "Something went wrong. Please try again."}
              </p>
              {/* The next try goes to the next model if this one failed. */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 cursor-pointer"
                onClick={() => regenerate()}
              >
                <RotateCcwIcon data-icon="inline-start" />
                Retry
              </Button>
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="p-4 pt-0">
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputHeader>
            <AttachedFiles />
          </PromptInputHeader>
          <PromptInputBody>
            <PromptInputTextarea
              className="min-h-10"
              value={input}
              onChange={(event) => setInput(event.currentTarget.value)}
            />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools>
              <PromptInputActionMenu>
                <PromptInputActionMenuTrigger />
                <PromptInputActionMenuContent>
                  <PromptInputActionAddAttachments />
                </PromptInputActionMenuContent>
              </PromptInputActionMenu>
            </PromptInputTools>
            <PromptInputSubmit
              // After a failed reply, show the normal send icon again.
              status={status === "error" ? "ready" : status}
              onStop={stop}
            />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  )
}

/** What each computer-use call did, in a few words. */
function toolTitle(part: ComputerToolPart): string {
  switch (part.type) {
    case "tool-bash":
      return part.input?.command
        ? `Ran ${truncate(part.input.command, 60)}`
        : "Ran a command"
    case "tool-read_file":
      return part.input?.path ? `Read ${part.input.path}` : "Read a file"
    case "tool-write_file":
      return part.input?.path ? `Wrote ${part.input.path}` : "Wrote a file"
    case "tool-list_files":
      return `Listed ${part.input?.path ?? "the home folder"}`
    case "tool-mouse_click":
      return part.input?.x !== undefined
        ? `${part.input.double ? "Double-clicked" : "Clicked"} at ${part.input.x}, ${part.input.y}`
        : "Clicked"
    case "tool-mouse_move":
      return part.input?.x !== undefined
        ? `Moved the mouse to ${part.input.x}, ${part.input.y}`
        : "Moved the mouse"
    case "tool-mouse_scroll":
      return part.input?.direction
        ? `Scrolled ${part.input.direction}`
        : "Scrolled"
    case "tool-keyboard_type":
      return part.input?.text
        ? `Typed "${truncate(part.input.text, 40)}"`
        : "Typed"
    case "tool-keyboard_press":
      return part.input?.key
        ? `Pressed ${[...(part.input.modifiers ?? []), part.input.key].join("+")}`
        : "Pressed a key"
    case "tool-view_screen":
      return "Looked at the screen"
    case "tool-show_screen":
      return "Showed the screen"
  }
}

function truncate(text: string, max: number) {
  const line = text.replace(/\s+/g, " ").trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

type ComputerToolPart = Extract<
  MessagePart,
  {
    type:
      | "tool-bash"
      | "tool-read_file"
      | "tool-write_file"
      | "tool-list_files"
      | "tool-mouse_click"
      | "tool-mouse_move"
      | "tool-mouse_scroll"
      | "tool-keyboard_type"
      | "tool-keyboard_press"
      | "tool-view_screen"
      | "tool-show_screen"
  }
>

const COMPUTER_TOOL_TYPES = new Set<string>([
  "tool-bash",
  "tool-read_file",
  "tool-write_file",
  "tool-list_files",
  "tool-mouse_click",
  "tool-mouse_move",
  "tool-mouse_scroll",
  "tool-keyboard_type",
  "tool-keyboard_press",
  "tool-view_screen",
  "tool-show_screen",
])

function isComputerToolPart(part: MessagePart): part is ComputerToolPart {
  return COMPUTER_TOOL_TYPES.has(part.type)
}

/**
 * One computer-use call. Each is a collapsed row that opens to its details.
 * show_screen also puts the screenshot in the chat; view_screen's screenshot
 * is only for the bot, so it never shows here.
 */
function ToolCall({ part }: { part: MessagePart }) {
  // Other parts (sources, web search, step markers) render elsewhere or not at all.
  if (!isComputerToolPart(part)) return null

  const header = (
    <ToolHeader title={toolTitle(part)} type={part.type} state={part.state} />
  )

  if (part.type === "tool-show_screen" && part.state === "output-available") {
    return (
      <figure className="flex flex-col gap-2">
        {/* A data URL from the tool result, so next/image has nothing to optimize. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`data:${part.output.mediaType};base64,${part.output.image}`}
          alt="Screenshot of the bot's screen"
          width={part.output.width}
          height={part.output.height}
          className="h-auto w-full max-w-2xl rounded-md border"
        />
        <figcaption className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <MonitorIcon className="size-3.5" />
          The bot&apos;s screen
        </figcaption>
      </figure>
    )
  }

  if (part.type === "tool-view_screen" || part.type === "tool-show_screen") {
    return (
      <Tool>
        {header}
        {part.state === "output-error" && (
          <ToolContent>
            <ToolOutput output={undefined} errorText={part.errorText} />
          </ToolContent>
        )}
      </Tool>
    )
  }

  return (
    <Tool>
      {header}
      <ToolContent>
        {part.type === "tool-bash" ? (
          <>
            {part.input?.command && (
              <CodeBlock code={part.input.command} language="bash" />
            )}
            {part.state === "output-available" && (
              <ToolOutput
                output={
                  <CodeBlock
                    code={part.output.output || "(no output)"}
                    language="log"
                  />
                }
                errorText={
                  part.output.exitCode === 0
                    ? undefined
                    : `Exited with code ${part.output.exitCode}`
                }
              />
            )}
          </>
        ) : (
          <>
            <ToolInput input={part.input} />
            {part.state === "output-available" && (
              <ToolOutput output={part.output} errorText={undefined} />
            )}
          </>
        )}
        {part.state === "output-error" && (
          <ToolOutput output={undefined} errorText={part.errorText} />
        )}
      </ToolContent>
    </Tool>
  )
}

/**
 * Groq's browser search leaves raw citation markers like 【2†L13-L19】 in the
 * text without returning the sources themselves, so hide them.
 */
function stripCitationMarkers(text: string) {
  return text.replace(/【[^】]*】/g, "")
}

/** Files added with the + menu, shown above the textarea. */
function AttachedFiles() {
  const attachments = usePromptInputAttachments()
  if (attachments.files.length === 0) return null

  return (
    <Attachments variant="inline">
      {attachments.files.map((attachment) => (
        <Attachment
          data={attachment}
          key={attachment.id}
          onRemove={() => attachments.remove(attachment.id)}
        >
          <AttachmentPreview />
          <AttachmentRemove />
        </Attachment>
      ))}
    </Attachments>
  )
}
