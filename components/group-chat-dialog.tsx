"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Trash2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Controller, useForm } from "react-hook-form"

import {
  createGroupChat,
  deleteGroupChat,
  updateGroupChat,
} from "@/actions/chat"
import { ChatAvatar } from "@/components/chat-avatar"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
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
  DialogTrigger,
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

/** The fields the dialog edits when updating an existing group chat. */
export type EditableGroupChat = {
  id: string
  name: string
  /** Its bots, in the order they joined. */
  botIds: string[]
}

type GroupChatDialogProps = {
  /** The user's bots, to pick members from. */
  bots: BotListItem[]
  /** Pass a group chat to edit it; leave out to create a new one. */
  group?: EditableGroupChat
  /** Control the dialog from outside, e.g. from a menu item. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** A button that opens the dialog, e.g. the chat header. */
  trigger?: React.ReactElement
}

/**
 * Creates a group chat from a name and two or more of the user's bots, or
 * edits one: rename it, change its members, or delete it.
 */
export function GroupChatDialog({
  bots,
  group,
  open: openProp,
  onOpenChange,
  trigger,
}: GroupChatDialogProps) {
  const [openState, setOpenState] = useState(false)
  const open = openProp ?? openState
  const router = useRouter()

  function setOpen(next: boolean) {
    setOpenState(next)
    onOpenChange?.(next)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger render={trigger} />}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {group ? "Edit group chat" : "New group chat"}
          </DialogTitle>
          <DialogDescription>
            {group
              ? "Rename it, or change which bots are in it."
              : "Name the group and pick which bots are in it."}
          </DialogDescription>
        </DialogHeader>
        <GroupChatForm
          bots={bots}
          group={group}
          onSaved={(chatId) => {
            setOpen(false)
            if (!group) router.push(`/chats/${chatId}`)
          }}
          onDeleted={() => {
            setOpen(false)
            // The chat is gone, so leave its page.
            router.push("/")
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function GroupChatForm({
  bots,
  group,
  onSaved,
  onDeleted,
}: {
  bots: BotListItem[]
  group?: EditableGroupChat
  onSaved: (chatId: string) => void
  onDeleted: () => void
}) {
  const form = useForm<GroupChatInsert>({
    resolver: zodResolver(groupChatInsertSchema),
    defaultValues: { name: group?.name ?? "", botIds: group?.botIds ?? [] },
  })

  async function onSubmit(values: GroupChatInsert) {
    try {
      if (group) {
        const updated = await updateGroupChat(group.id, values)
        toast.add({
          type: "success",
          title: "Group updated",
          description: `${updated.name} is saved.`,
        })
        onSaved(updated.id)
      } else {
        const created = await createGroupChat(values)
        toast.add({
          type: "success",
          title: "Group created",
          description: `${created.name} is ready.`,
        })
        onSaved(created.id)
      }
    } catch {
      toast.add({
        type: "error",
        title: group ? "Couldn't save the group" : "Couldn't create the group",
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
                              ? // New members join at the end.
                                [...field.value, bot.id]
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
          {group && <DeleteGroupButton group={group} onDeleted={onDeleted} />}
          <DialogClose render={<Button type="button" variant="outline" />}>
            Cancel
          </DialogClose>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && (
              <Spinner data-icon="inline-start" />
            )}
            {group ? "Save changes" : "Create group"}
          </Button>
        </DialogFooter>
      </FieldGroup>
    </form>
  )
}

function DeleteGroupButton({
  group,
  onDeleted,
}: {
  group: EditableGroupChat
  onDeleted: () => void
}) {
  const [deleting, setDeleting] = useState(false)

  async function handleDelete() {
    setDeleting(true)
    try {
      await deleteGroupChat(group.id)
      toast.add({
        type: "success",
        title: "Group deleted",
        description: `${group.name} is gone. Its bots are still here.`,
      })
      onDeleted()
    } catch {
      setDeleting(false)
      toast.add({
        type: "error",
        title: "Couldn't delete the group",
        description: "Something went wrong. Please try again.",
      })
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button type="button" variant="destructive" className="sm:mr-auto" />
        }
      >
        <Trash2Icon data-icon="inline-start" />
        Delete
      </AlertDialogTrigger>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {group.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes the group chat and its messages. Its bots stay. You
            can&apos;t undo this.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button" disabled={deleting}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            type="button"
            variant="destructive"
            disabled={deleting}
            onClick={handleDelete}
          >
            {deleting && <Spinner data-icon="inline-start" />}
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
