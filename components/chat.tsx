"use client"

import { useChat } from "@ai-sdk/react"
import {
  useLoadTranscript,
  useTriggerChatTransport,
} from "@trigger.dev/sdk/chat/react"
import type { UIMessage } from "ai"
import { MessageSquareIcon, RotateCcwIcon } from "lucide-react"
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
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import type { chatAgent } from "@/trigger/chat"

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
      initialMessages={messages ?? []}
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
  initialMessages: UIMessage[]
}) {
  const [input, setInput] = useState("")
  const {
    messages,
    sendMessage,
    regenerate,
    status,
    stop: stopLocally,
    error,
  } = useChat({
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
              const hasText = message.parts.some(
                (part) => part.type === "text" && part.text.length > 0
              )
              const sources = message.parts.filter(
                (part) => part.type === "source-url"
              )
              const isPending =
                index === messages.length - 1 &&
                message.role === "assistant" &&
                !hasText &&
                (status === "submitted" || status === "streaming")

              return (
                <Message from={message.role} key={message.id}>
                  {hasText && (
                    // Both sides are rounded bubbles.
                    <MessageContent className="rounded-2xl bg-secondary px-3 py-2 group-[.is-user]:rounded-2xl group-[.is-user]:px-3 group-[.is-user]:py-2">
                      {message.parts.map((part, partIndex) =>
                        part.type === "text" ? (
                          <MessageResponse key={`${message.id}-${partIndex}`}>
                            {stripCitationMarkers(part.text)}
                          </MessageResponse>
                        ) : null
                      )}
                    </MessageContent>
                  )}
                  {isPending && (
                    <p className="text-sm text-muted-foreground">Searching…</p>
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
