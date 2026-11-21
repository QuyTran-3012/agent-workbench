"use client"

import * as React from "react"
import { ChevronDown, ChevronRight, FileText } from "lucide-react"

import { dictionaries, type Locale } from "@/lib/i18n"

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
}

export function RulesTable({
  files,
  locale = "vi",
  defaultExpandedAll = false,
}: RulesTableProps) {
  const t = dictionaries[(locale as Locale) ?? "vi"].aiOffice.rules
  const [expandedFiles, setExpandedFiles] = React.useState<Record<string, boolean>>(() => {
    if (!defaultExpandedAll) return {}
    return Object.fromEntries(files.map((f) => [f.file, true]))
  })
  const [contentOverrides, setContentOverrides] = React.useState<Record<string, string>>({})
  const [loadingContent, setLoadingContent] = React.useState(false)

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
  )
}
