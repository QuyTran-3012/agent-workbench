import type { EventRecord } from "@/modules/ai-office/types"
import { StageHeader } from "./stage-header"

const MAX_LINES = 200

export function TerminalViewer({ log, title, empty }: { log: EventRecord[]; title: string; empty: string }) {
  const lines = log.slice(-MAX_LINES)
  return (
    <section aria-label={title} data-testid="terminal-viewer" className="flex flex-col gap-2">
      <StageHeader title={title} count={log.length} />
      <pre tabIndex={0} className="max-h-64 overflow-auto rounded-lg border bg-muted/40 p-3 text-xs">
        {lines.length ? lines.map((e) => `#${e.id} ${e.type}`).join("\n") : empty}
      </pre>
    </section>
  )
}
