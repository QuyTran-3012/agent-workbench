import { MISSION_STAGES, type MissionState } from "@/modules/ai-office-clone/event-projection"
import { StageHeader } from "./stage-header"

export function ExecutionTimeline({
  nodes,
  title,
  stageLabel,
}: {
  nodes: MissionState["nodes"]
  title: string
  stageLabel: (s: string) => string
}) {
  const started = MISSION_STAGES.filter((s) => nodes[s]?.startedAt)
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <StageHeader title={title} />
      <ol className="flex flex-col gap-1 text-xs">
        {started.map((s) => (
          <li key={s}>
            <time dateTime={nodes[s].startedAt}>{nodes[s].startedAt}</time> {stageLabel(s)}
          </li>
        ))}
      </ol>
    </section>
  )
}
