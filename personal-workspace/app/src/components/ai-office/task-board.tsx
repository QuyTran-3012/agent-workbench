import type { MissionState } from "@/modules/ai-office/event-projection"
import { StageHeader } from "./stage-header"
import { TaskCard } from "./task-card"

export function TaskBoard({
  tasks,
  title,
  stateLabels,
  onOpenInput,
  inputOpenLabel,
}: {
  tasks: MissionState["tasks"]
  title: string
  stateLabels: Record<string, string>
  onOpenInput?: (taskId: string) => void
  inputOpenLabel?: string
}) {
  const rows = Object.entries(tasks)
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <StageHeader title={title} count={rows.length} />
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(([id, t]) => (
          <TaskCard
            key={id}
            taskId={id}
            taskKey={t.key}
            title={t.title}
            state={stateLabels[t.state] ?? t.state}
            rawState={t.state}
            inputKind={t.inputKind}
            itemLabels={t.itemLabels}
            reason={t.reason}
            onOpenInput={onOpenInput ? () => onOpenInput(id) : undefined}
            inputOpenLabel={inputOpenLabel}
          />
        ))}
      </ul>
    </section>
  )
}
