"use client"

import { useChat } from "@ai-sdk/react"
import { MessageSquareIcon } from "lucide-react"
import { useState } from "react"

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

/** A streaming AI chat. Messages live in memory only (no persistence yet). */
export function Chat({ chatId, botName }: { chatId: string; botName: string }) {
  const [input, setInput] = useState("")
  // `id` keeps each chat's messages separate when switching chats.
  const { messages, sendMessage, status, stop, error } = useChat({
    id: chatId,
  })

  function handleSubmit(message: PromptInputMessage) {
    if (!message.text.trim() && message.files.length === 0) return
    sendMessage({ text: message.text, files: message.files })
    setInput("")
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Conversation>
        <ConversationContent>
          {messages.length === 0 ? (
            <ConversationEmptyState
              icon={<MessageSquareIcon className="size-10" />}
              title={`Chat with ${botName}`}
              description="Send a message to get started."
            />
          ) : (
            messages.map((message) => (
              <Message from={message.role} key={message.id}>
                {/* Both sides are rounded bubbles. */}
                <MessageContent className="rounded-2xl bg-secondary px-3 py-2 group-[.is-user]:rounded-2xl group-[.is-user]:px-3 group-[.is-user]:py-2">
                  {message.parts.map((part, index) =>
                    part.type === "text" ? (
                      <MessageResponse key={`${message.id}-${index}`}>
                        {part.text}
                      </MessageResponse>
                    ) : null
                  )}
                </MessageContent>
              </Message>
            ))
          )}
          {error && (
            <p className="text-sm text-destructive">
              {error.message || "Something went wrong. Please try again."}
            </p>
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
