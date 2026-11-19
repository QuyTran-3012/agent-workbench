"use client"

import { ShieldCheck, ShieldQuestion } from "lucide-react"

export interface PanelSkill {
  id: string
  version: string
  sha256: string
}

export interface SkillExecutionPanelProps {
  title: string
  cli: string
  skills: PanelSkill[]
  /** True only when the CLI's capability fixture says it reports skill loading. */
  loadReported: boolean
  labels: { loadVerified: string; loadUnverified: string }
}

export function SkillExecutionPanel({ title, cli, skills, loadReported, labels }: SkillExecutionPanelProps) {
  const Icon = loadReported ? ShieldCheck : ShieldQuestion
  return (
    <div className="rounded-lg border p-3" data-testid={`skill-panel-${cli}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          {title} <span className="text-muted-foreground">({cli})</span>
        </h3>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <Icon className="size-3.5" />
          {loadReported ? labels.loadVerified : labels.loadUnverified}
        </span>
      </div>
      <ul className="mt-2 flex flex-col gap-1 text-xs">
        {skills.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-2">
            <span className="[overflow-wrap:anywhere]">
              {s.id} <span className="text-muted-foreground">v{s.version}</span>
            </span>
            <code className="text-muted-foreground">{s.sha256.slice(0, 8)}</code>
          </li>
        ))}
      </ul>
    </div>
  )
}
