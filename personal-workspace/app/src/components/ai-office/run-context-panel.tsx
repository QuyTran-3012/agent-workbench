import type {
  ArtifactLink,
  OutcomeView,
  PermissionView,
  RunContextView,
} from "@/modules/ai-office/run-context-view"
import { dictionaries } from "@/lib/i18n"

export interface RunContextPanelView {
  run: RunContextView
  permissions: PermissionView
  outcomes: OutcomeView
  artifactLinks: ArtifactLink[]
}

type Text = (typeof dictionaries)["vi"]["aiOffice"]["taskDetail"]["runContext"]

type Tone = "ok" | "bad" | "warn" | "muted" | "info"

const TONE: Record<Tone, string> = {
  ok: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  bad: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  warn: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  info: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  muted: "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300",
}

function Badge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium break-words ${TONE[tone]}`}>
      {children}
    </span>
  )
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wide text-neutral-500 dark:text-neutral-400">{label}</dt>
      <dd className="font-mono text-xs break-all text-neutral-900 dark:text-neutral-100">{value}</dd>
    </div>
  )
}

const short = (h: string | null | undefined) => (h ? h : "-")

function outcomeText(o: OutcomeView, t: Text) {
  const impl = {
    completed: [t.st_completed, "ok"],
    "in-progress": [t.st_in_progress, "info"],
    "not-completed": [t.st_not_completed, "muted"],
  }[o.implementation.status] as [string, Tone]

  const v = o.verification.status
  const ver: [string, Tone] =
    v === "passed" ? [t.st_passed, "ok"]
    : v === "failed" ? [t.st_failed, "bad"]
    : v === "incomplete" ? [t.st_incomplete, "warn"]
    : [t.st_unknown, "muted"]

  const ig = o.integration.status
  const integ: [string, Tone] =
    ig === "integrated" ? [t.st_integrated, "ok"]
    : ig === "pushed" ? [t.st_pushed, "info"]
    : ig === "failed" ? [t.st_failed, "bad"]
    : [t.st_unknown, "muted"]

  const d = o.deployment.status
  const dep: [string, Tone] =
    d === "deployed" ? [t.st_deployed, "ok"]
    : d === "failed" ? [t.st_failed, "bad"]
    : d === "rolled-back" ? [t.st_rolled_back, "warn"]
    : d === "deploying" ? [t.st_deploying, "info"]
    : d === "pending-approval" ? [t.st_pending_approval, "warn"]
    : d === "none" ? [t.st_none, "muted"]
    : [t.st_unknown_deploy, "muted"]
  return { impl, ver, integ, dep }
}

export function RunContextPanel({ view, text }: { view: RunContextPanelView | null; text: Text }) {
  const t = text
  if (!view) {
    return (
      <section aria-label={t.title} className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 text-xs text-neutral-500">
        {t.loading}
      </section>
    )
  }
  const { run, permissions, outcomes, artifactLinks } = view
  const o = outcomeText(outcomes, t)
  const released = outcomes.deployment.status === "deployed" && outcomes.integration.status === "integrated"
  const verifLabel = run.verification === "hash-verified" ? t.verifHash : run.verification === "unverified" ? t.verifUnverified : t.verifUnknown
  const deliveryLabel = run.delivery === "provided" ? t.deliveryProvided : run.delivery === "selected" ? t.deliverySelected : t.deliveryUnknown
  const stageEntries = Object.entries(permissions.stages)

  const card = "rounded-lg border border-neutral-200 dark:border-neutral-800 p-3 min-w-0"
  const h3 = "text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-2"
  const summary = "cursor-pointer text-xs font-medium text-neutral-700 dark:text-neutral-300 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"

  return (
    <section
      aria-label={t.title}
      data-testid="run-context-panel"
      className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 sm:p-6 shadow-xs min-w-0 max-w-full space-y-4"
    >
      <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{t.title}</h2>

      <div className={card}>
        <h3 className={h3}>{t.outcomesTitle}</h3>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">
          {t.taskState}: <strong className="font-mono">{outcomes.taskState}</strong>. {t.outcomesNote}
        </p>
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div data-outcome="implementation" className="min-w-0">
            <dt className="text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">{t.implementation}</dt>
            <dd><Badge tone={o.impl[1]}>{o.impl[0]}</Badge></dd>
          </div>
          <div data-outcome="verification" className="min-w-0">
            <dt className="text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">{t.verification}</dt>
            <dd>
              <Badge tone={o.ver[1]}>{o.ver[0]}</Badge>
              {outcomes.verification.counts && (
                <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                  {outcomes.verification.counts.passed} {t.passedCount}, {outcomes.verification.counts.failed} {t.failedCount}, {outcomes.verification.counts.skipped} {t.skippedCount}, {outcomes.verification.counts.blocked} {t.blockedCount}
                </p>
              )}
            </dd>
          </div>
          <div data-outcome="integration" className="min-w-0">
            <dt className="text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">{t.integration}</dt>
            <dd>
              <Badge tone={o.integ[1]}>{o.integ[0]}</Badge>
              {outcomes.integration.reason && (
                <p className="mt-1 text-[11px] break-words text-red-700 dark:text-red-300">{t.reason}: {outcomes.integration.reason}</p>
              )}
              {outcomes.integration.sha && <p className="mt-1 font-mono text-[11px] break-all">{outcomes.integration.sha}</p>}
            </dd>
          </div>
          <div data-outcome="deployment" className="min-w-0">
            <dt className="text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">{t.deployment}</dt>
            <dd>
              <Badge tone={o.dep[1]}>{o.dep[0]}</Badge>
              {outcomes.deployment.reason && (
                <p className="mt-1 text-[11px] break-words text-red-700 dark:text-red-300">{t.reason}: {outcomes.deployment.reason}</p>
              )}
              {outcomes.deployment.target && <p className="mt-1 font-mono text-[11px] break-all">{outcomes.deployment.target}</p>}
            </dd>
          </div>
        </dl>
        {outcomes.implementation.status === "completed" && (
          <p role="status" className={`mt-3 text-xs font-medium ${released ? "text-emerald-700 dark:text-emerald-300" : "text-amber-800 dark:text-amber-300"}`}>
            {released ? t.released : t.notReleased}
          </p>
        )}
      </div>

      <div className={card}>
        <h3 className={h3}>{t.manifestTitle}</h3>
        {run.legacy && (
          <p role="note" className="mb-2 text-xs text-amber-800 dark:text-amber-300">{t.legacyRun}</p>
        )}
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-2">{t.manifestNote}</p>
        <div className="flex flex-wrap gap-2 mb-3">
          <Badge tone={run.verification === "hash-verified" ? "ok" : run.verification === "unverified" ? "warn" : "muted"}>{verifLabel}</Badge>
          <Badge tone="info">{deliveryLabel}</Badge>
        </div>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
          <Fact label={t.mode} value={run.mode ?? "-"} />
          <Fact label={t.schema} value={run.schemaVersion ?? "-"} />
          <Fact label={t.baseCommit} value={short(run.baseCommit)} />
          <Fact label={t.inputTree} value={short(run.inputTreeHash)} />
          <Fact label={t.resolver} value={run.resolverVersion ?? "-"} />
          <Fact label={t.indexDigest} value={run.indexDigest ?? "-"} />
          <Fact label={t.rulesCount} value={run.rules.total} />
          {run.contextEstimate && <Fact label={t.rulesTokens} value={run.contextEstimate.rulesTokens} />}
        </dl>
        {run.rules.selected.length > 0 && (
          <details className="mt-3">
            <summary className={summary}>{t.manifestTitle} ({run.rules.total})</summary>
            {run.rules.truncated && <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">{t.truncated}</p>}
            <ul className="mt-2 space-y-2">
              {run.rules.selected.map((r) => (
                <li key={`${r.id}-${r.version}`} className="rounded-md bg-neutral-50 dark:bg-neutral-800/50 p-2 text-xs min-w-0">
                  <div className="font-mono font-medium break-all">{r.id} <span className="text-neutral-500">v{r.version}</span>{r.layer ? ` · ${r.layer}` : ""}{r.required === true ? ` · ${t.required}` : r.required === false ? ` · ${t.optional}` : ""}</div>
                  <div className="break-words text-neutral-600 dark:text-neutral-300">{t.reasonCol}: {r.selectionReason}</div>
                  <div className="break-all text-neutral-500">{t.sourceCol}: {r.source}</div>
                  <div className="font-mono break-all text-neutral-500">{t.hashCol}: {r.sha256}</div>
                </li>
              ))}
            </ul>
          </details>
        )}
        {run.diagnostics.length > 0 && (
          <details className="mt-3">
            <summary className={summary}>{t.diagnostics} ({run.diagnostics.length})</summary>
            <ul className="mt-2 list-disc pl-4 text-xs break-words">
              {run.diagnostics.map((d, i) => <li key={i}>{d}</li>)}
            </ul>
          </details>
        )}
      </div>

      <div className={card}>
        <h3 className={h3}>{t.memoryTitle}</h3>
        {run.memory ? (
          <>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
              <Fact label={t.mode} value={run.memory.mode ?? "-"} />
              <Fact label={t.memorySource} value={short(run.memory.sourceCommit)} />
              <Fact label={t.memoryDigest} value={short(run.memory.digest)} />
              <Fact label={t.indexDigest} value={short(run.memory.indexDigest)} />
            </dl>
            {run.memory.entries.length > 0 && (
              <details className="mt-3">
                <summary className={summary}>{t.memoryTitle} ({run.memory.total})</summary>
                <ul className="mt-2 space-y-2">
                  {run.memory.entries.map((m) => (
                    <li key={`${m.id}-${m.version}`} className="rounded-md bg-neutral-50 dark:bg-neutral-800/50 p-2 text-xs min-w-0">
                      <div className="font-mono font-medium break-all">{m.id} <span className="text-neutral-500">v{m.version}</span></div>
                      <div>{t.memoryStatus}: {m.status}</div>
                      <div className="break-words text-neutral-600 dark:text-neutral-300">{t.reasonCol}: {m.selectionReason}</div>
                      <div className="font-mono break-all text-neutral-500">{t.hashCol}: {m.sha256}</div>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        ) : (
          <p className="text-xs text-neutral-500">{t.noMemory}</p>
        )}
      </div>

      <div className={card}>
        <h3 className={h3}>{t.permissionTitle}</h3>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
          <Fact label={t.enforcement} value={run.permission.enforcementMode} />
          <Fact label={t.allowedFiles} value={run.permission.totalFiles} />
        </dl>
        <p className="mt-2 text-xs break-words text-neutral-600 dark:text-neutral-300">{run.permission.reason}</p>
        <p className="mt-1 text-[11px] text-neutral-500">{t.enforcementNote}</p>
        {stageEntries.length > 0 && (
          <ul className="mt-2 space-y-1 text-xs">
            {stageEntries.map(([stage, s]) => (
              <li key={stage} className="break-words">
                <span className="font-mono font-medium">{stage}</span>
                {s.role ? ` (${s.role})` : ""}: {s.effective.join(", ") || "-"}
                {Object.entries(s.capabilities).length > 0 && (
                  <span className="text-neutral-500"> [{Object.entries(s.capabilities).map(([c, d]) => `${c}:${d.enforcementMode}`).join(", ")}]</span>
                )}
              </li>
            ))}
          </ul>
        )}
        {run.permission.allowedFiles.length > 0 && (
          <details className="mt-2">
            <summary className={summary}>{t.allowedFiles} ({run.permission.totalFiles})</summary>
            <ul className="mt-1 font-mono text-xs break-all space-y-0.5">
              {run.permission.allowedFiles.map((f) => <li key={f}>{f}</li>)}
            </ul>
          </details>
        )}
      </div>

      <div className={card}>
        <h3 className={h3}>{t.receiptsTitle}</h3>
        {outcomes.verification.counts ? (
          <p className="text-xs">
            <Badge tone={o.ver[1]}>{o.ver[0]}</Badge>{" "}
            {outcomes.verification.counts.passed} {t.passedCount}, {outcomes.verification.counts.failed} {t.failedCount}, {outcomes.verification.counts.skipped} {t.skippedCount}, {outcomes.verification.counts.blocked} {t.blockedCount}
          </p>
        ) : (
          <p className="text-xs text-neutral-500">{t.noReceipts}</p>
        )}
      </div>

      <div className={card}>
        <h3 className={h3}>{t.artifactsTitle}</h3>
        {artifactLinks.length === 0 ? (
          <p className="text-xs text-neutral-500">{t.noArtifacts}</p>
        ) : (
          <ul className="space-y-1 text-xs">
            {artifactLinks.map((a) => (
              <li key={a.id} className="min-w-0 break-all">
                <span className="font-medium">{a.name}</span>{" "}
                <span className="text-neutral-500">({a.kind})</span>{" "}
                <span className="font-mono text-neutral-500">{a.sha256}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
