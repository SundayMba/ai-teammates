"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useRouter } from "next/navigation"
import { Controller, useForm } from "react-hook-form"

import { createGroupChat } from "@/actions/chat"
import { ChatAvatar } from "@/components/chat-avatar"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { groupChatInsertSchema, type GroupChatInsert } from "@/db/schema"
import type { BotListItem } from "@/queries/bots"

type GroupChatDialogProps = {
  /** The user's bots, to pick members from. */
  bots: BotListItem[]
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Creates a group chat from a name and two or more of the user's bots. */
export function GroupChatDialog({
  bots,
  open,
  onOpenChange,
}: GroupChatDialogProps) {
  const router = useRouter()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New group chat</DialogTitle>
          <DialogDescription>
            Name the group and pick which bots are in it.
          </DialogDescription>
        </DialogHeader>
        <GroupChatForm
          bots={bots}
          onCreated={(chatId) => {
            onOpenChange(false)
            router.push(`/chats/${chatId}`)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function GroupChatForm({
  bots,
  onCreated,
}: {
  bots: BotListItem[]
  onCreated: (chatId: string) => void
}) {
  const form = useForm<GroupChatInsert>({
    resolver: zodResolver(groupChatInsertSchema),
    defaultValues: { name: "", botIds: [] },
  })

  async function onSubmit(values: GroupChatInsert) {
    try {
      const chat = await createGroupChat(values)
      toast.add({
        type: "success",
        title: "Group created",
        description: `${chat.name} is ready.`,
      })
      onCreated(chat.id)
    } catch {
      toast.add({
        type: "error",
        title: "Couldn't create the group",
        description: "Something went wrong. Please try again.",
      })
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
      <FieldGroup>
        <Controller
          name="name"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="group-name">Name</FieldLabel>
              <Input
                {...field}
                id="group-name"
                placeholder="Weekend plans"
                autoComplete="off"
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />

        <Controller
          name="botIds"
          control={form.control}
          render={({ field, fieldState }) => (
            <FieldSet data-invalid={fieldState.invalid}>
              <FieldLegend variant="label">Bots</FieldLegend>
              {bots.length < 2 && (
                <FieldDescription>
                  A group needs at least two bots. Create more bots first.
                </FieldDescription>
              )}
              <FieldGroup data-slot="checkbox-group" className="gap-3">
                {bots.map((bot) => {
                  const id = `group-bot-${bot.id}`
                  const checked = field.value.includes(bot.id)
                  return (
                    <Field key={bot.id} orientation="horizontal">
                      <Checkbox
                        id={id}
                        name={field.name}
                        checked={checked}
                        aria-invalid={fieldState.invalid}
                        onCheckedChange={(next) =>
                          field.onChange(
                            next
                              ? [...field.value, bot.id]
                              : field.value.filter((botId) => botId !== bot.id)
                          )
                        }
                      />
                      <FieldLabel htmlFor={id} className="font-normal">
                        <ChatAvatar seed={bot.avatar} className="size-6" />
                        {bot.name}
                      </FieldLabel>
                    </Field>
                  )
                })}
              </FieldGroup>
              <FieldError errors={[fieldState.error]} />
            </FieldSet>
          )}
        />

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>
            Cancel
          </DialogClose>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && (
              <Spinner data-icon="inline-start" />
            )}
            Create group
          </Button>
        </DialogFooter>
      </FieldGroup>
    </form>
  )
}
