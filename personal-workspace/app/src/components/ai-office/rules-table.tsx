"use client"

import * as React from "react"
import { ChevronDown, ChevronRight, FileText } from "lucide-react"

import { dictionaries, type Locale } from "@/lib/i18n"
// Type-only import: erased at compile time, no server code reaches the client bundle.
import type { CatalogueEntryView } from "@/modules/ai-office/run-context-view"

export interface RulesCatalogueData {
  entries: CatalogueEntryView[]
  total: number
  truncated: boolean
}

export type CatalogueState =
  | { status: "loading" }
  | { status: "empty" }
  | { status: "error" }
  | { status: "denied" }
  | { status: "ready"; data: RulesCatalogueData }

type CatalogueFetcher = (url: string) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>

export async function loadRulesCatalogue(
  fetcher: CatalogueFetcher = (url) => fetch(url)
): Promise<CatalogueState> {
  try {
    const res = await fetcher("/api/ai-office/rules?include=catalogue")
    if (res.status === 401 || res.status === 403) return { status: "denied" }
    const json = (await res.json()) as { ok?: boolean; data?: Partial<RulesCatalogueData> }
    if (!res.ok || !json?.ok) return { status: "error" }
    const data = json.data
    if (!data || !Array.isArray(data.entries)) return { status: "error" }
    if (data.entries.length === 0) return { status: "empty" }
    return {
      status: "ready",
      data: { entries: data.entries, total: data.total ?? data.entries.length, truncated: !!data.truncated },
    }
  } catch {
    return { status: "error" }
  }
}

export function RulesCatalogue({ state, locale = "vi" }: { state: CatalogueState; locale?: string }) {
  const t = dictionaries[(locale as Locale) ?? "vi"].aiOffice.rules.catalogue
  return (
    <section
      aria-labelledby="rules-catalogue-title"
      className="rounded-xl border border-border bg-card text-card-foreground shadow-xs overflow-hidden"
    >
      <header className="border-b px-4 py-3">
        <h2 id="rules-catalogue-title" className="text-sm font-semibold">{t.title}</h2>
        <p className="text-xs text-muted-foreground">{t.hint}</p>
      </header>
      {state.status === "loading" && (
        <p aria-busy="true" role="status" className="p-4 text-sm text-muted-foreground">{t.loading}</p>
      )}
      {state.status === "empty" && <p role="status" className="p-4 text-sm text-muted-foreground">{t.empty}</p>}
      {state.status === "error" && <p role="alert" className="p-4 text-sm text-destructive">{t.error}</p>}
      {state.status === "denied" && <p role="alert" className="p-4 text-sm text-destructive">{t.denied}</p>}
      {state.status === "ready" && (
        <>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-labelledby="rules-catalogue-title">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b bg-muted/50 text-xs text-muted-foreground uppercase tracking-wider text-left">
                  <th scope="col" className="py-2 px-4 font-semibold">{t.colId}</th>
                  <th scope="col" className="py-2 px-4 font-semibold">{t.colLayer}</th>
                  <th scope="col" className="py-2 px-4 font-semibold">{t.colVersion}</th>
                  <th scope="col" className="py-2 px-4 font-semibold">{t.colRequired}</th>
                  <th scope="col" className="py-2 px-4 font-semibold">{t.colStages}</th>
                  <th scope="col" className="py-2 px-4 font-semibold">{t.colSummary}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {state.data.entries.map((e) => (
                  <tr key={`${e.file}:${e.id ?? ""}`}>
                    <td className="py-2 px-4 font-mono text-xs">{e.id ?? e.file}</td>
                    <td className="py-2 px-4 text-muted-foreground">{e.layer ?? "-"}</td>
                    <td className="py-2 px-4 text-muted-foreground">{e.version ?? "-"}</td>
                    <td className="py-2 px-4 text-muted-foreground">
                      {e.required === undefined ? "-" : e.required ? t.required : t.optional}
                    </td>
                    <td className="py-2 px-4 text-muted-foreground">
                      {e.stages && e.stages.length > 0 ? e.stages.join(", ") : t.allStages}
                    </td>
                    <td className="py-2 px-4 text-muted-foreground">{e.summary ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {state.data.truncated && (
            <p className="border-t px-4 py-2 text-xs text-muted-foreground">
              {t.truncated
                .replace("{shown}", String(state.data.entries.length))
                .replace("{total}", String(state.data.total))}
            </p>
          )}
        </>
      )}
    </section>
  )
}

export interface RuleFileItem {
  file: string
  sha256: string
  roles: string[]
  content?: string
}

export interface RulesTableProps {
  files: RuleFileItem[]
  locale?: string
  defaultExpandedAll?: boolean
  /** Test/SSR override; when absent the catalogue is fetched on mount. */
  catalogueState?: CatalogueState
}

export function RulesTable({
  files,
  locale = "vi",
  defaultExpandedAll = false,
  catalogueState,
}: RulesTableProps) {
  const t = dictionaries[(locale as Locale) ?? "vi"].aiOffice.rules
  const [expandedFiles, setExpandedFiles] = React.useState<Record<string, boolean>>(() => {
    if (!defaultExpandedAll) return {}
    return Object.fromEntries(files.map((f) => [f.file, true]))
  })
  const [contentOverrides, setContentOverrides] = React.useState<Record<string, string>>({})
  const [loadingContent, setLoadingContent] = React.useState(false)
  const [fetchedCatalogue, setFetchedCatalogue] = React.useState<CatalogueState>({ status: "loading" })

  React.useEffect(() => {
    if (catalogueState) return
    let cancelled = false
    void loadRulesCatalogue().then((s) => {
      if (!cancelled) setFetchedCatalogue(s)
    })
    return () => {
      cancelled = true
    }
  }, [catalogueState])

  const toggleRow = async (fileName: string) => {
    const nextState = !expandedFiles[fileName]
    setExpandedFiles((prev) => ({ ...prev, [fileName]: nextState }))

    const fileItem = files.find((f) => f.file === fileName)
    const currentContent = contentOverrides[fileName] ?? fileItem?.content
    if (nextState && !currentContent && !loadingContent) {
      setLoadingContent(true)
      try {
        const res = await fetch("/api/ai-office/rules?include=content")
        const json = await res.json()
        if (res.ok && json.ok && Array.isArray(json.data)) {
          const newOverrides: Record<string, string> = {}
          for (const item of json.data as RuleFileItem[]) {
            if (item.content) {
              newOverrides[item.file] = item.content
            }
          }
          setContentOverrides(newOverrides)
        }
      } catch {
        // keep existing state
      } finally {
        setLoadingContent(false)
      }
    }
  }

  return (
    <div className="flex flex-col gap-6">
    <div className="rounded-xl border border-border bg-card text-card-foreground shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b bg-muted/50 text-xs text-muted-foreground uppercase tracking-wider text-left">
              <th className="py-3 px-4 w-10"></th>
              <th className="py-3 px-4 font-semibold">{t.colFile}</th>
              <th className="py-3 px-4 font-semibold">{t.colRoles}</th>
              <th className="py-3 px-4 font-semibold">{t.colSha256 ?? "SHA-256"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {files.map((f) => {
              const isExpanded = !!expandedFiles[f.file]
              const content = contentOverrides[f.file] ?? f.content

              return (
                <React.Fragment key={f.file}>
                  <tr
                    onClick={() => toggleRow(f.file)}
                    className="hover:bg-muted/30 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 text-muted-foreground">
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono font-medium text-foreground flex items-center gap-2">
                      <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                      <span>{f.file}</span>
                    </td>
                    <td className="py-3 px-4 text-muted-foreground">
                      {f.roles[0] === "*" ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-medium">
                          {t.global}
                        </span>
                      ) : (
                        f.roles.join(", ")
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs">
                      <code className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                        {f.sha256.slice(0, 12)}
                      </code>
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr className="bg-muted/10">
                      <td colSpan={4} className="p-4 pt-1">
                        <div className="rounded-lg border border-border/60 bg-muted/30 p-3">
                          <div className="flex items-center justify-between mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            <span>
                              {t.colFile}: {f.file}
                            </span>
                            <span className="font-mono text-[10px]">{f.sha256}</span>
                          </div>
                          <pre className="font-mono text-xs text-foreground whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto bg-background/80 p-3 rounded border border-border">
                            {content ||
                              (loadingContent
                                ? "Đang tải nội dung..."
                                : t.emptyContent ?? "(Nội dung trống)")}
                          </pre>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
    <RulesCatalogue state={catalogueState ?? fetchedCatalogue} locale={locale} />
    </div>
  )
}
