"use client"

import { ArrowRightLeft } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { Locale } from "@/lib/i18n"
import { getTasksMessages } from "@/modules/tasks/messages"
import { TASK_STATUSES, type TaskStatus } from "@/modules/tasks/types"

import { TaskStatusBadge } from "./task-badge"

export type TaskStatusMenuProps = {
  locale: Locale
  ticketKey: string
  currentStatus: TaskStatus
  disabled?: boolean
  onStatusChange: (nextStatus: TaskStatus) => void
}

export function TaskStatusMenu({
  locale,
  ticketKey,
  currentStatus,
  disabled = false,
  onStatusChange,
}: TaskStatusMenuProps) {
  const t = getTasksMessages(locale)

  const otherStatuses = TASK_STATUSES.filter((s) => s !== currentStatus)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={disabled}
            aria-label={`${t.board.moveTo}: ${ticketKey}`}
            className="size-7 text-muted-foreground hover:text-foreground"
          />
        }
      >
        <ArrowRightLeft className="size-3.5" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <div className="px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground select-none">
          {t.board.moveTo}
        </div>
        {otherStatuses.map((st) => (
          <DropdownMenuItem
            key={st}
            onClick={() => onStatusChange(st)}
            className="flex items-center justify-between py-1.5 text-xs cursor-pointer"
          >
            <TaskStatusBadge status={st} locale={locale} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
