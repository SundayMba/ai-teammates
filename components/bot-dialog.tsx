"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { PlusIcon, ShuffleIcon, Trash2Icon } from "lucide-react"
import { nanoid } from "nanoid"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"

import { createBot, deleteBot, updateBot } from "@/actions/bot"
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
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { botInsertSchema, type Bot, type BotInsert } from "@/db/schema"

const presets = [
  {
    job: "Research assistant",
    instructions:
      "Answer briefly, cite sources, and ask before running anything destructive.",
  },
  {
    job: "Code reviewer",
    instructions:
      "Review changes for bugs and security issues first, then readability. Suggest concrete fixes.",
  },
  {
    job: "Writing editor",
    instructions:
      "Tighten prose and fix grammar while keeping the author's voice. Explain larger changes.",
  },
  {
    job: "Tutor",
    instructions:
      "Teach step by step, check understanding with questions, and never just hand over answers.",
  },
]

/** The fields the dialog edits when updating an existing bot. */
export type EditableBot = Pick<
  Bot,
  "id" | "name" | "avatar" | "job" | "instructions"
>

type BotDialogProps = {
  /** Pass a bot to edit it; leave out to create a new one. */
  bot?: EditableBot
  /** Control the dialog from outside, e.g. from a menu item. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Hide the trigger button when opened from elsewhere. */
  showTrigger?: boolean
  /** Replace the default "Create a new bot" button. */
  trigger?: React.ReactElement
}

export function BotDialog({
  bot,
  open: openProp,
  onOpenChange,
  showTrigger = true,
  trigger,
}: BotDialogProps) {
  const [openState, setOpenState] = useState(false)
  const open = openProp ?? openState
  const router = useRouter()

  function setOpen(next: boolean) {
    setOpenState(next)
    onOpenChange?.(next)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {showTrigger &&
        (trigger ? (
          <DialogTrigger render={trigger} />
        ) : (
          <DialogTrigger
            render={<Button variant="secondary" className="cursor-pointer" />}
          >
            <PlusIcon data-icon="inline-start" />
            Create a new bot
          </DialogTrigger>
        ))}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{bot ? "Edit bot" : "New bot"}</DialogTitle>
          <DialogDescription>
            {bot
              ? "Change its face, name, or job."
              : "Give it a face, a name, and a job to do."}
          </DialogDescription>
        </DialogHeader>
        <BotForm
          bot={bot}
          onSaved={() => setOpen(false)}
          onDeleted={() => {
            setOpen(false)
            // The bot's chat is gone, so leave its page.
            router.push("/")
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function BotForm({
  bot,
  onSaved,
  onDeleted,
}: {
  bot?: EditableBot
  onSaved: () => void
  onDeleted: () => void
}) {
  // Editing keeps the bot's face; creating starts with a random one.
  const [initialAvatar] = useState(() => bot?.avatar ?? nanoid())

  const form = useForm<BotInsert>({
    resolver: zodResolver(botInsertSchema),
    defaultValues: {
      name: bot?.name ?? "",
      avatar: initialAvatar,
      job: bot?.job ?? "",
      instructions: bot?.instructions ?? "",
    },
  })
  const avatar = useWatch({ control: form.control, name: "avatar" })

  function applyPreset(preset: (typeof presets)[number]) {
    const options = {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    }
    form.setValue("job", preset.job, options)
    form.setValue("instructions", preset.instructions, options)
  }

  async function onSubmit(values: BotInsert) {
    try {
      if (bot) {
        const updated = await updateBot(bot.id, values)
        toast.add({
          type: "success",
          title: "Bot updated",
          description: `${updated.name} is saved.`,
        })
      } else {
        const created = await createBot(values)
        toast.add({
          type: "success",
          title: "Bot created",
          description: `${created.bot.name} is ready to work.`,
        })
      }
      onSaved()
    } catch {
      toast.add({
        type: "error",
        title: bot ? "Couldn't save the bot" : "Couldn't create the bot",
        description: "Something went wrong. Please try again.",
      })
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
      <FieldGroup>
        <div className="flex flex-wrap gap-2">
          {presets.map((preset) => (
            <Button
              key={preset.job}
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => applyPreset(preset)}
            >
              {preset.job}
            </Button>
          ))}
        </div>

        <Item className="px-0">
          <ItemMedia>
            <ChatAvatar seed={avatar ?? initialAvatar} className="size-12" />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>Face</ItemTitle>
            <ItemDescription>
              Shuffle until you find one you like.
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                form.setValue("avatar", nanoid(), { shouldDirty: true })
              }
            >
              <ShuffleIcon data-icon="inline-start" />
              Shuffle
            </Button>
          </ItemActions>
        </Item>

        <Controller
          name="name"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="bot-name">Name</FieldLabel>
              <Input
                {...field}
                id="bot-name"
                placeholder="Ada"
                autoComplete="off"
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />

        <Controller
          name="job"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="bot-job">Job</FieldLabel>
              <Input
                {...field}
                id="bot-job"
                placeholder="Research assistant"
                autoComplete="off"
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />

        <Controller
          name="instructions"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="bot-instructions">
                How it should work
              </FieldLabel>
              <Textarea
                {...field}
                value={field.value ?? ""}
                id="bot-instructions"
                rows={4}
                placeholder="Answer briefly, cite sources, and ask before running anything destructive."
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />

        <DialogFooter>
          {bot && <DeleteBotButton bot={bot} onDeleted={onDeleted} />}
          <DialogClose render={<Button type="button" variant="outline" />}>
            Cancel
          </DialogClose>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && (
              <Spinner data-icon="inline-start" />
            )}
            {bot ? "Save changes" : "Create bot"}
          </Button>
        </DialogFooter>
      </FieldGroup>
    </form>
  )
}

function DeleteBotButton({
  bot,
  onDeleted,
}: {
  bot: EditableBot
  onDeleted: () => void
}) {
  const [deleting, setDeleting] = useState(false)

  async function handleDelete() {
    setDeleting(true)
    try {
      await deleteBot(bot.id)
      toast.add({
        type: "success",
        title: "Bot deleted",
        description: `${bot.name} and its chat are gone.`,
      })
      onDeleted()
    } catch {
      setDeleting(false)
      toast.add({
        type: "error",
        title: "Couldn't delete the bot",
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
          <AlertDialogTitle>Delete {bot.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes the bot and its chat. You can&apos;t undo this.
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
