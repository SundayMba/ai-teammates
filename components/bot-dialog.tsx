"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { PlusIcon, ShuffleIcon } from "lucide-react"
import { nanoid } from "nanoid"
import { useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"

import { createBot } from "@/actions/bot"
import { ChatAvatar } from "@/components/chat-avatar"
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
import {
  botInsertSchema,
  type Bot,
  type BotInsert,
  type Chat,
} from "@/db/schema"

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

type BotDialogProps = {
  /** Control the dialog from outside, e.g. from a menu item. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Hide the built-in "Create a new bot" button when opened from elsewhere. */
  showTrigger?: boolean
}

export function BotDialog({
  open: openProp,
  onOpenChange,
  showTrigger = true,
}: BotDialogProps) {
  const [openState, setOpenState] = useState(false)
  const open = openProp ?? openState

  function setOpen(next: boolean) {
    setOpenState(next)
    onOpenChange?.(next)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {showTrigger && (
        <DialogTrigger
          render={<Button variant="secondary" className="cursor-pointer" />}
        >
          <PlusIcon data-icon="inline-start" />
          Create a new bot
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New bot</DialogTitle>
          <DialogDescription>
            Give it a face, a name, and a job to do.
          </DialogDescription>
        </DialogHeader>
        <BotForm onCreated={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function BotForm({
  onCreated,
}: {
  onCreated: (created: { bot: Bot; chat: Chat }) => void
}) {
  const [initialAvatar] = useState(() => nanoid())

  const form = useForm<BotInsert>({
    resolver: zodResolver(botInsertSchema),
    defaultValues: {
      name: "",
      avatar: initialAvatar,
      job: "",
      instructions: "",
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
      const { bot, chat } = await createBot(values)
      toast.add({
        type: "success",
        title: "Bot created",
        description: `${bot.name} is ready to work.`,
      })
      onCreated({ bot, chat })
    } catch {
      toast.add({
        type: "error",
        title: "Couldn't create the bot",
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
          <DialogClose render={<Button type="button" variant="outline" />}>
            Cancel
          </DialogClose>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && (
              <Spinner data-icon="inline-start" />
            )}
            Create bot
          </Button>
        </DialogFooter>
      </FieldGroup>
    </form>
  )
}
