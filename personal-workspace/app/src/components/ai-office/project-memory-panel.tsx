"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
// Type-only imports are erased at compile time, so no server code reaches the client bundle.
import type { MemoryOverview } from "@/modules/ai-office/project-memory-review"

export interface MemoryPanelLabels {
  title: string
  description: string
  projectLabel: string
  noProjects: string
  loading: string
  empty: string
  error: string
  denied: string
  notFound: string
  retry: string
  selectedHeading: string
  selectedHint: string
  noSelected: string
  candidatesHeading: string
  noCandidates: string
  truncated: string
  quarantined: string
  quarantineReasonsLabel: string
  quarantineReasons: Record<string, string>
  states: Record<string, string>
  noteLabel: string
  accept: string
  reject: string
  withdraw: string
  evidenceLabel: string
  tagsLabel: string
  filesLabel: string
  pending: string
  acceptedMessage: string
  withdrawnMessage: string
  rejectedMessage: string
  duplicateMessage: string
  conflictMessage: string
  quarantinedMessage: string
  deniedAction: string
  notFoundAction: string
  errorAction: string
}

export type MemoryLoadStatus = "idle" | "loading" | "ready" | "error" | "denied" | "notfound"
export type MemoryMessageKind =
  | "accepted"
  | "rejected"
  | "withdrawn"
  | "duplicate"
  | "conflict"
  | "quarantined"
  | "denied"
  | "notfound"
  | "error"

export interface MemoryPanelState {
  projectId: string | null
  status: MemoryLoadStatus
  overview: MemoryOverview | null
  pendingId: string | null
  notes: Record<string, string>
  messages: Record<string, MemoryMessageKind>
}

export type MemoryDecision = "accept" | "reject" | "withdraw"

type Listener = () => void

/** Holds panel state outside React so late responses and pending state can be tested without a DOM. */
export class MemoryPanelController {
  private state: MemoryPanelState
  private listeners = new Set<Listener>()
  private requestId = 0
  private epoch = 0
  private readonly fetcher: typeof fetch

  constructor(fetcher?: typeof fetch, initial?: Partial<MemoryPanelState>) {
    this.fetcher = fetcher ?? ((...args) => fetch(...args))
    this.state = {
      projectId: null,
      status: "idle",
      overview: null,
      pendingId: null,
      notes: {},
      messages: {},
      ...initial,
    }
  }

  getState = (): MemoryPanelState => this.state

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private set(patch: Partial<MemoryPanelState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((l) => l())
  }

  private url(projectId: string, suffix = ""): string {
    return `/api/ai-office/projects/${encodeURIComponent(projectId)}/memory${suffix}`
  }

  async selectProject(projectId: string): Promise<void> {
    this.epoch += 1
    this.set({ projectId, status: "loading", overview: null, pendingId: null, notes: {}, messages: {} })
    await this.load(false)
  }

  /** `silent` keeps the current overview on screen while refreshing (used after a decision). */
  async load(silent = false): Promise<void> {
    const projectId = this.state.projectId
    if (!projectId) return
    this.requestId += 1
    const mine = this.requestId
    if (!silent) this.set({ status: "loading" })
    let next: Partial<MemoryPanelState>
    try {
      const res = await this.fetcher(this.url(projectId), { method: "GET", headers: { accept: "application/json" } })
      if (res.status === 401 || res.status === 403) next = { status: "denied", overview: null }
      else if (res.status === 404) next = { status: "notfound", overview: null }
      else if (!res.ok) next = { status: "error", overview: null }
      else {
        const body = (await res.json()) as { ok?: boolean; overview?: MemoryOverview }
        const o = body?.overview
        next =
          body?.ok && o && typeof o.indexDigest === "string" && Array.isArray(o.accepted) && Array.isArray(o.candidates)
            ? { status: "ready", overview: o }
            : { status: "error", overview: null }
      }
    } catch {
      next = { status: "error", overview: null }
    }
    if (mine !== this.requestId) return // a newer load or project switch superseded this response
    this.set(next)
  }

  setNote(candidateId: string, text: string) {
    this.set({ notes: { ...this.state.notes, [candidateId]: text } })
  }

  async review(candidateId: string, decision: MemoryDecision): Promise<void> {
    const { projectId, overview, pendingId } = this.state
    if (!projectId || !overview || pendingId) return
    const epoch = this.epoch
    const note = (this.state.notes[candidateId] ?? "").trim()
    this.set({ pendingId: candidateId })
    const body: Record<string, unknown> = {
      candidateId,
      decision,
      expectedIndexDigest: overview.indexDigest,
    }
    if (note) body.note = note
    let kind: MemoryMessageKind = "error"
    try {
      const res = await this.fetcher(this.url(projectId, "/review"), {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(body),
      })
      if (res.status === 401 || res.status === 403) kind = "denied"
      else if (res.status === 404) kind = "notfound"
      else if (res.status === 409) kind = "conflict"
      else if (res.status === 422) kind = "quarantined"
      else if (res.ok) {
        const out = (await res.json()) as { outcome?: string }
        if (out?.outcome === "patch_created") kind = "accepted"
        else if (out?.outcome === "rejected") kind = "rejected"
        else if (out?.outcome === "withdrawn") kind = "withdrawn"
        else if (out?.outcome === "duplicate") kind = "duplicate"
        else if (out?.outcome === "conflict") kind = "conflict"
        else if (out?.outcome === "quarantined") kind = "quarantined"
        else if (out?.outcome === "not_found") kind = "notfound"
      }
    } catch {
      kind = "error"
    }
    if (epoch !== this.epoch) return // the reviewer switched project meanwhile
    const succeeded = kind === "accepted" || kind === "rejected" || kind === "withdrawn" || kind === "duplicate"
    const notes = { ...this.state.notes }
    if (succeeded) delete notes[candidateId] // on conflict/error the note text is kept
    this.set({ pendingId: null, notes, messages: { ...this.state.messages, [candidateId]: kind } })
    if (succeeded) await this.load(true)
  }
}

const MESSAGE_LABEL: Record<MemoryMessageKind, keyof MemoryPanelLabels> = {
  accepted: "acceptedMessage",
  rejected: "rejectedMessage",
  withdrawn: "withdrawnMessage",
  duplicate: "duplicateMessage",
  conflict: "conflictMessage",
  quarantined: "quarantinedMessage",
  denied: "deniedAction",
  notfound: "notFoundAction",
  error: "errorAction",
}

const FIELD_CLASS =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"

export interface MemoryPanelViewProps {
  projects: Array<{ id: string; name: string }>
  labels: MemoryPanelLabels
  state: MemoryPanelState
  onSelectProject?: (id: string) => void
  onReload?: () => void
  onNote?: (candidateId: string, text: string) => void
  onReview?: (candidateId: string, decision: MemoryDecision) => void
}

export function MemoryPanelView({
  projects,
  labels,
  state,
  onSelectProject,
  onReload,
  onNote,
  onReview,
}: MemoryPanelViewProps) {
  const selectId = React.useId()
  const { overview, status, pendingId } = state
  const statusText =
    projects.length === 0
      ? labels.noProjects
      : status === "idle" || status === "loading"
        ? labels.loading
        : status === "error"
          ? labels.error
          : status === "denied"
            ? labels.denied
            : status === "notfound"
              ? labels.notFound
              : null
  const isEmpty =
    status === "ready" && overview && overview.accepted.length === 0 && overview.candidates.length === 0

  return (
    <Card>
      <CardHeader>
        <CardTitle>{labels.title}</CardTitle>
        <CardDescription>{labels.description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {projects.length > 0 && (
          <div className="flex max-w-sm flex-col gap-1.5">
            <label htmlFor={selectId} className="text-sm font-medium">
              {labels.projectLabel}
            </label>
            <select
              id={selectId}
              className={FIELD_CLASS}
              value={state.projectId ?? ""}
              onChange={(e) => onSelectProject?.(e.target.value)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {statusText && (
          <p role={status === "loading" || status === "idle" ? "status" : "alert"} className="text-sm text-muted-foreground">
            {statusText}
          </p>
        )}
        {(status === "error" || status === "denied" || status === "notfound") && projects.length > 0 && (
          <div>
            <Button type="button" variant="outline" size="sm" onClick={onReload}>
              {labels.retry}
            </Button>
          </div>
        )}
        {isEmpty && <p className="text-sm text-muted-foreground">{labels.empty}</p>}

        {status === "ready" && overview && !isEmpty && (
          <>
            <section aria-labelledby={`${selectId}-sel`} className="flex flex-col gap-2">
              <h3 id={`${selectId}-sel`} className="text-sm font-semibold">
                {labels.selectedHeading}
              </h3>
              <p className="text-xs text-muted-foreground">{labels.selectedHint}</p>
              {overview.accepted.length === 0 ? (
                <p className="text-sm text-muted-foreground">{labels.noSelected}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {overview.accepted.map((e) => (
                    <li key={`${e.id}@${e.version}`} className="rounded-md border border-border p-3 text-sm">
                      <span className="mr-2 text-xs font-medium uppercase text-muted-foreground">{e.kind}</span>
                      {e.summary}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby={`${selectId}-cand`} className="flex flex-col gap-2">
              <h3 id={`${selectId}-cand`} className="text-sm font-semibold">
                {labels.candidatesHeading}
              </h3>
              {overview.truncated && (
                <p className="text-xs text-muted-foreground">
                  {labels.truncated} ({overview.candidates.length}/{overview.candidateTotal})
                </p>
              )}
              {overview.candidates.length === 0 ? (
                <p className="text-sm text-muted-foreground">{labels.noCandidates}</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {overview.candidates.map((c) => {
                    const quarantined = c.quarantineReasons.length > 0
                    const reviewable = !quarantined && c.state === "pending-review"
                    const message = state.messages[c.candidateId]
                    const noteId = `${selectId}-note-${c.candidateId}`
                    return (
                      <li key={c.candidateId} className="flex flex-col gap-2 rounded-md border border-border p-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded bg-muted px-2 py-0.5 font-medium text-foreground">
                            {labels.states[c.state] ?? c.state}
                          </span>
                          {quarantined && (
                            <span className="rounded bg-destructive/10 px-2 py-0.5 font-medium text-destructive">
                              {labels.quarantined}
                            </span>
                          )}
                        </div>
                        {quarantined ? (
                          <p className="text-sm">
                            <span className="font-medium">{labels.quarantineReasonsLabel}: </span>
                            {c.quarantineReasons.map((r) => labels.quarantineReasons[r] ?? r).join(", ")}
                          </p>
                        ) : (
                          <div className="flex flex-col gap-1.5 text-sm">
                            {/* The full redacted lesson: exactly what an accept writes into the patch. */}
                            <p className="whitespace-pre-wrap break-words">{c.lesson}</p>
                            {c.evidence.length > 0 && (
                              <div className="text-xs text-muted-foreground">
                                <span className="font-medium">{labels.evidenceLabel}: </span>
                                <ul className="list-disc pl-5">
                                  {c.evidence.map((ev, i) => (
                                    <li key={i} className="whitespace-pre-wrap break-words">{ev}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {c.tags.length > 0 && (
                              <p className="text-xs text-muted-foreground break-words">
                                <span className="font-medium">{labels.tagsLabel}: </span>
                                {c.tags.join(", ")}
                              </p>
                            )}
                            {c.files.length > 0 && (
                              <p className="text-xs text-muted-foreground break-words">
                                <span className="font-medium">{labels.filesLabel}: </span>
                                {c.files.join(", ")}
                              </p>
                            )}
                          </div>
                        )}
                        {c.state === "reviewed-patch" && !quarantined && (
                          <div>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={pendingId !== null}
                              onClick={() => onReview?.(c.candidateId, "withdraw")}
                            >
                              {pendingId === c.candidateId ? labels.pending : labels.withdraw}
                            </Button>
                          </div>
                        )}
                        {reviewable && (
                          <div className="flex flex-col gap-2">
                            <label htmlFor={noteId} className="text-xs font-medium">
                              {labels.noteLabel}
                            </label>
                            <textarea
                              id={noteId}
                              rows={2}
                              maxLength={500}
                              className={FIELD_CLASS}
                              value={state.notes[c.candidateId] ?? ""}
                              disabled={pendingId === c.candidateId}
                              onChange={(e) => onNote?.(c.candidateId, e.target.value)}
                            />
                            <div className="flex flex-wrap gap-2">
                              <Button
                                type="button"
                                size="sm"
                                disabled={pendingId !== null}
                                onClick={() => onReview?.(c.candidateId, "accept")}
                              >
                                {pendingId === c.candidateId ? labels.pending : labels.accept}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={pendingId !== null}
                                onClick={() => onReview?.(c.candidateId, "reject")}
                              >
                                {labels.reject}
                              </Button>
                            </div>
                          </div>
                        )}
                        {message && (
                          <p
                            role={message === "accepted" || message === "rejected" || message === "withdrawn" || message === "duplicate" ? "status" : "alert"}
                            className="text-sm text-muted-foreground"
                          >
                            {labels[MESSAGE_LABEL[message]] as string}
                          </p>
                        )}
                        {message === "conflict" && (
                          <div>
                            <Button type="button" variant="outline" size="sm" onClick={onReload}>
                              {labels.retry}
                            </Button>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </CardContent>
    </Card>
  )
}

export function ProjectMemoryPanel({
  projects,
  labels,
  fetcher,
}: {
  projects: Array<{ id: string; name: string }>
  labels: MemoryPanelLabels
  fetcher?: typeof fetch
}) {
  const [controller] = React.useState(() => new MemoryPanelController(fetcher))
  const state = React.useSyncExternalStore(controller.subscribe, controller.getState, controller.getState)
  const firstId = projects[0]?.id

  React.useEffect(() => {
    if (firstId) void controller.selectProject(firstId)
  }, [controller, firstId])

  return (
    <MemoryPanelView
      projects={projects}
      labels={labels}
      state={state}
      onSelectProject={(id) => void controller.selectProject(id)}
      onReload={() => void controller.load(false)}
      onNote={(id, text) => controller.setNote(id, text)}
      onReview={(id, d) => void controller.review(id, d)}
    />
  )
}
