"use client"

import * as React from "react"
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Cpu,
  FolderGit2,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { dictionaries, type Locale } from "@/lib/i18n"
import {
  defaultModel,
  effortsFor,
  modelsFor,
} from "@/modules/ai-office/model-catalog"
import {
  checkDeveloperQaCliConflict,
  isApproverRole,
} from "@/modules/ai-office/roles"

export interface ProjectOption {
  id: string
  key: string
  name: string
}

export interface EditableProfile {
  id?: string
  projectId?: string | null
  stage: string
  role: string
  cli: string
  model: string | null
  effort: string | null
  skills: string[]
  permissions: Record<string, unknown>
  enabled: boolean
  source?: "global" | "project"
  version: number
}

export interface RoleAssignmentTableProps {
  initialProfiles: EditableProfile[]
  initialWarning?: string | null
  projects: ProjectOption[]
  locale: string
  skillScopes?: Record<string, "ui" | "backend">
}

const AVAILABLE_CLIS = [
  { value: "claude", label: "Claude Code (claude)" },
  { value: "agy", label: "Google Antigravity (agy)" },
  { value: "codex", label: "OpenAI Codex (codex)" },
]

export function RoleAssignmentTable({
  initialProfiles,
  initialWarning = null,
  projects,
  locale,
  skillScopes,
}: RoleAssignmentTableProps) {
  const t = dictionaries[(locale as Locale) ?? "vi"]

  const [selectedProjectId, setSelectedProjectId] = React.useState<string>("global")
  const [profiles, setProfiles] = React.useState<EditableProfile[]>(initialProfiles)
  const conflictWarning = React.useMemo(() => {
    return checkDeveloperQaCliConflict(profiles) ?? initialWarning
  }, [profiles, initialWarning])
  const [conflictError, setConflictError] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [success, setSuccess] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(false)

  const fetchProfiles = async (projId: string) => {
    setLoading(true)
    setError(null)
    setConflictError(null)

    const queryProj = projId === "global" ? "" : `?projectId=${projId}&effective=true`
    try {
      const res = await fetch(`/api/ai-office/roles${queryProj}`)
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Lỗi tải danh sách vai trò")
      }

      if (projId === "global") {
        setProfiles(data.data)
      } else {
        setProfiles(data.data.profiles || [])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi")
    } finally {
      setLoading(false)
    }
  }

  const handleProjectChange = (val: string) => {
    setSelectedProjectId(val)
    fetchProfiles(val)
  }

  const updateProfileField = (
    index: number,
    field: keyof EditableProfile,
    val: string | boolean | string[] | Record<string, unknown> | null
  ) => {
    setProfiles((prev) => {
      const copy = [...prev]
      copy[index] = { ...copy[index], [field]: val }
      return copy
    })
  }

  const handleCliChange = (index: number, newCli: string) => {
    const newModel = defaultModel(newCli) ?? ""
    setProfiles((prev) => {
      const copy = [...prev]
      const current = copy[index]
      const validEfforts = effortsFor(newCli, newModel)
      const keepEffort = current.effort && validEfforts.includes(current.effort)
      copy[index] = {
        ...current,
        cli: newCli,
        model: newModel,
        effort: keepEffort ? current.effort : "",
      }
      return copy
    })
  }

  const handleModelChange = (index: number, newModel: string) => {
    setProfiles((prev) => {
      const copy = [...prev]
      const current = copy[index]
      const validEfforts = effortsFor(current.cli || "claude", newModel)
      const keepEffort = current.effort && validEfforts.includes(current.effort)
      copy[index] = {
        ...current,
        model: newModel,
        effort: keepEffort ? current.effort : "",
      }
      return copy
    })
  }

  const handleSave = async () => {
    setLoading(true)
    setError(null)
    setConflictError(null)
    setSuccess(null)

    try {
      for (const p of profiles) {
        // Approver roles cannot have CLI
        if (isApproverRole(p.role)) continue

        if (p.id) {
          // Update existing profile with expectedVersion
          const res = await fetch(`/api/ai-office/roles/${p.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              cli: p.cli,
              model: p.model,
              effort: p.effort,
              skills: p.skills,
              permissions: p.permissions,
              enabled: p.enabled,
              expectedVersion: p.version,
            }),
          })

          const data = await res.json()
          if (res.status === 409 || data.code === "CONCURRENCY_CONFLICT") {
            setConflictError(
              `Vai trò '${p.role}' đã bị cập nhật bởi phiên khác (409 Conflict). Vui lòng làm mới trang.`
            )
            setLoading(false)
            return
          }

          if (!res.ok) {
            throw new Error(data.error || `Lỗi cập nhật vai trò '${p.role}'`)
          }
        } else {
          // Create project override profile if editing project
          const res = await fetch("/api/ai-office/roles", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              projectId: selectedProjectId === "global" ? null : selectedProjectId,
              stage: p.stage,
              role: p.role,
              cli: p.cli,
              model: p.model,
              effort: p.effort,
              skills: p.skills,
              permissions: p.permissions,
              enabled: p.enabled,
            }),
          })

          const data = await res.json()
          if (res.status === 409 || data.code === "DUPLICATE_PROFILE") {
            setConflictError(
              `Vai trò '${p.role}' đã tồn tại trong cấu hình này (409 Conflict).`
            )
            setLoading(false)
            return
          }

          if (!res.ok) {
            throw new Error(data.error || `Lỗi lưu vai trò '${p.role}'`)
          }
        }
      }

      setSuccess(t.aiOffice.roles.updateSuccess)
      await fetchProfiles(selectedProjectId)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi lưu vai trò")
    } finally {
      setLoading(false)
    }
  }

  const handleSeedDefaults = async () => {
    if (!confirm("Khôi phục toàn bộ cấu hình vai trò mẫu từ profiles.yaml?")) return

    setLoading(true)
    setError(null)
    setConflictError(null)

    try {
      const res = await fetch("/api/ai-office/roles/seed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Lỗi nạp cấu hình mẫu")
      }

      setSuccess(t.aiOffice.roles.seedSuccess)
      await fetchProfiles(selectedProjectId)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi nạp seed")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-6 w-full max-w-full min-w-0">
      {/* Scope Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border bg-card text-card-foreground">
        <div className="flex w-full sm:w-auto sm:flex-1 items-center gap-3 min-w-0 max-w-full">
          <FolderGit2 className="size-5 text-primary shrink-0" />
          <div className="flex flex-col flex-1 min-w-0 max-w-full">
            <span className="text-xs text-muted-foreground font-medium">
              {t.aiOffice.roles.filterProject}
            </span>
            <select
              aria-label={t.aiOffice.roles.filterProject}
              value={selectedProjectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="max-w-full w-full sm:w-auto min-w-0 bg-background border rounded-md px-3 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary dark:[color-scheme:dark] [color-scheme:light]"
            >
              <option value="global">{t.aiOffice.roles.globalProfiles}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.key})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSeedDefaults}
            disabled={loading}
            className="flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Sparkles className="size-4 text-amber-500" />
            {t.aiOffice.roles.seedDefaults}
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={loading}
            className="flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {loading ? (
              <RefreshCw className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {t.aiOffice.roles.save}
          </Button>
        </div>
      </div>

      {/* Developer & QA Engineer CLI Conflict Warning */}
      {conflictWarning && (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-xl border border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm"
        >
          <AlertTriangle className="size-5 shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1">
            <span className="font-semibold">Cảnh báo tính độc lập kiểm thử</span>
            <span>{conflictWarning}</span>
          </div>
        </div>
      )}

      {/* 409 Version Conflict Alert */}
      {conflictError && (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-xl border border-destructive/50 bg-destructive/10 text-destructive text-sm"
        >
          <AlertCircle className="size-5 shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1">
            <span className="font-semibold">Xung đột phiên bản (409 Conflict)</span>
            <span>{conflictError}</span>
          </div>
        </div>
      )}

      {/* General Error Banner */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-3 p-4 rounded-xl border border-destructive/50 bg-destructive/10 text-destructive text-sm"
        >
          <AlertCircle className="size-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Success Banner */}
      {success && (
        <div
          role="status"
          className="flex items-center gap-3 p-4 rounded-xl border border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-sm"
        >
          <CheckCircle2 className="size-5 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Roles Table Card */}
      <Card className="w-full max-w-full overflow-hidden">
        <CardHeader>
          <CardTitle>{t.aiOffice.roles.title}</CardTitle>
          <CardDescription>{t.aiOffice.roles.description}</CardDescription>
        </CardHeader>
        <CardContent className="p-0 w-full max-w-full">
          {/* Stacked layout under 640px */}
          <div className="divide-y divide-border sm:hidden">
            {profiles.map((p, idx) => {
              const approver = isApproverRole(p.role)
              return (
                <div key={`mobile-${p.stage}-${p.role}-${idx}`} className="p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 font-medium text-sm">
                        {approver ? (
                          <UserCheck className="size-4 text-emerald-500 shrink-0" />
                        ) : (
                          <Cpu className="size-4 text-primary shrink-0" />
                        )}
                        <span className="break-words">{p.role}</span>
                        {approver && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-normal">
                            Cổng người
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                        {t.aiOffice.roles.stage}: {p.stage}
                      </p>
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded-full border bg-muted text-muted-foreground font-mono shrink-0">
                      v{p.version || 1}
                    </span>
                  </div>

                  {approver ? (
                    <span className="text-xs text-muted-foreground italic flex items-center gap-1">
                      <ShieldAlert className="size-3 text-muted-foreground shrink-0" />
                      {t.aiOffice.roles.approverNotice}
                    </span>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {t.aiOffice.roles.cli}
                        </span>
                        <div className="relative">
                          <select
                            aria-label={`CLI for ${p.role} (mobile)`}
                            value={p.cli || "claude"}
                            onChange={(e) => handleCliChange(idx, e.target.value)}
                            className="w-full appearance-none pr-10 bg-background border rounded px-2 py-1.5 text-xs focus:ring-1 focus:ring-primary focus:outline-none dark:[color-scheme:dark] [color-scheme:light]"
                          >
                            {AVAILABLE_CLIS.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                        </div>
                      </div>

                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {t.aiOffice.roles.model}
                        </span>
                        <div className="relative">
                          <select
                            aria-label={`Model for ${p.role} (mobile)`}
                            value={p.model || ""}
                            onChange={(e) => handleModelChange(idx, e.target.value)}
                            className="w-full appearance-none pr-10 bg-background border rounded px-2 py-1.5 text-xs font-mono focus:ring-1 focus:ring-primary focus:outline-none dark:[color-scheme:dark] [color-scheme:light]"
                          >
                            {!p.model && (
                              <option value="">{t.aiOffice.roles.selectModel}</option>
                            )}
                            {modelsFor(p.cli || "claude").map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                            {p.model && !modelsFor(p.cli || "claude").includes(p.model) && (
                              <option key={p.model} value={p.model}>
                                {p.model}
                              </option>
                            )}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                        </div>
                      </div>

                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {t.aiOffice.roles.effort}
                        </span>
                        <div className="relative">
                          <select
                            aria-label={`Effort for ${p.role} (mobile)`}
                            value={p.effort || ""}
                            onChange={(e) => updateProfileField(idx, "effort", e.target.value)}
                            className="w-full appearance-none pr-10 bg-background border rounded px-2 py-1.5 text-xs focus:ring-1 focus:ring-primary focus:outline-none dark:[color-scheme:dark] [color-scheme:light]"
                          >
                            <option value="">{t.aiOffice.roles.effortDefault}</option>
                            {effortsFor(p.cli || "claude", p.model).map((ef) => (
                              <option key={ef} value={ef}>
                                {ef === "xhigh" ? "X-High" : ef.charAt(0).toUpperCase() + ef.slice(1)}
                              </option>
                            ))}
                            {p.effort && !effortsFor(p.cli || "claude", p.model).includes(p.effort) && (
                              <option key={p.effort} value={p.effort}>
                                {p.effort}
                              </option>
                            )}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                        </div>
                      </div>
                    </div>
                  )}

                  {(p.skills?.length > 0 || (p.permissions && Object.keys(p.permissions).length > 0)) && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {p.skills?.map((s) => (
                        <span
                          key={s}
                          className="text-[10px] px-1.5 py-0.5 rounded border bg-muted/60 font-mono text-muted-foreground inline-flex max-w-full items-center gap-1 break-words"
                        >
                          <span>{s}</span>
                          {skillScopes?.[s] && (
                            <span className="text-[9px] px-1 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-sans font-medium uppercase shrink-0">
                              {skillScopes[s] === "ui" ? "UI" : "Backend"}
                            </span>
                          )}
                        </span>
                      ))}
                      {p.permissions &&
                        Object.entries(p.permissions).map(([key, value]) => {
                          const valStr =
                            typeof value === "boolean"
                              ? value
                                ? "true"
                                : "false"
                              : String(value ?? "")
                          return (
                            <span
                              key={key}
                              className="inline-flex items-center text-[10px] px-1.5 py-0.5 rounded border bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-mono"
                            >
                              {valStr ? `${key}: ${valStr}` : key}
                            </span>
                          )
                        })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Horizontal scrollable table with sticky first column from 640px up */}
          <div className="hidden sm:block w-full max-w-full overflow-x-auto">
            <table className="w-full min-w-[1440px] text-left text-sm border-collapse">
              <thead>
                <tr className="border-b bg-muted/50 text-xs text-muted-foreground uppercase tracking-wider">
                  <th className="sticky left-0 z-20 bg-muted/95 backdrop-blur-xs border-r border-border/60 p-3 pl-4 w-[120px] min-w-[120px]">
                    {t.aiOffice.roles.stage}
                  </th>
                  <th className="p-3 w-[180px] min-w-[180px]">{t.aiOffice.roles.role}</th>
                  <th className="p-3 min-w-[225px]">{t.aiOffice.roles.cli}</th>
                  <th className="p-3 min-w-[250px]">{t.aiOffice.roles.model}</th>
                  <th className="p-3 min-w-[155px]">{t.aiOffice.roles.effort}</th>
                  <th className="p-3 min-w-[260px]">{t.aiOffice.roles.skills}</th>
                  <th className="p-3 min-w-[160px]">{t.aiOffice.roles.permissions}</th>
                  <th className="p-3 pr-4 text-center w-[75px] min-w-[75px]">Phiên bản</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {profiles.map((p, idx) => {
                  const approver = isApproverRole(p.role)
                  return (
                    <tr
                      key={`${p.stage}-${p.role}-${idx}`}
                      className="hover:bg-muted/30 transition-colors"
                    >
                      {/* Stage (sticky first column) */}
                      <td className="sticky left-0 z-10 bg-card border-r border-border/60 p-3 pl-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                        {p.stage}
                      </td>

                    {/* Role */}
                    <td className="p-3 font-medium whitespace-nowrap min-w-[180px]">
                      <div className="flex items-center gap-1.5">
                        {approver ? (
                          <UserCheck className="size-4 text-emerald-500 shrink-0" />
                        ) : (
                          <Cpu className="size-4 text-primary shrink-0" />
                        )}
                        <span>{p.role}</span>
                        {approver && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-normal">
                            Cổng người
                          </span>
                        )}
                      </div>
                    </td>

                    {/* CLI */}
                    <td className="p-3 whitespace-nowrap min-w-[225px]">
                      {approver ? (
                        <span className="text-xs text-muted-foreground italic flex items-center gap-1">
                          <ShieldAlert className="size-3 text-muted-foreground" />
                          {t.aiOffice.roles.approverNotice}
                        </span>
                      ) : (
                        <div className="relative">
                          <select
                            aria-label={`CLI for ${p.role}`}
                            value={p.cli || "claude"}
                            onChange={(e) => handleCliChange(idx, e.target.value)}
                            className="w-full min-w-[200px] appearance-none pr-10 bg-background border rounded px-2 py-1 text-xs focus:ring-1 focus:ring-primary focus:outline-none dark:[color-scheme:dark] [color-scheme:light]"
                          >
                            {AVAILABLE_CLIS.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                        </div>
                      )}
                    </td>

                    {/* Model */}
                    <td className="p-3 min-w-[250px]">
                      {approver ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <div className="relative">
                          <select
                            aria-label={`Model for ${p.role}`}
                            value={p.model || ""}
                            onChange={(e) => handleModelChange(idx, e.target.value)}
                            className="w-full min-w-[226px] appearance-none pr-10 bg-background border rounded px-2 py-1 text-xs font-mono focus:ring-1 focus:ring-primary focus:outline-none dark:[color-scheme:dark] [color-scheme:light]"
                          >
                            {!p.model && (
                              <option value="">
                                {t.aiOffice.roles.selectModel}
                              </option>
                            )}
                            {modelsFor(p.cli || "claude").map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                            {p.model && !modelsFor(p.cli || "claude").includes(p.model) && (
                              <option key={p.model} value={p.model}>
                                {p.model}
                              </option>
                            )}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                        </div>
                      )}
                    </td>

                    {/* Effort */}
                    <td className="p-3 min-w-[155px]">
                      {approver ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <div className="relative">
                          <select
                            aria-label={`Effort for ${p.role}`}
                            value={p.effort || ""}
                            onChange={(e) => updateProfileField(idx, "effort", e.target.value)}
                            className="w-full min-w-[130px] appearance-none pr-10 bg-background border rounded px-2 py-1 text-xs focus:ring-1 focus:ring-primary focus:outline-none dark:[color-scheme:dark] [color-scheme:light]"
                          >
                            <option value="">{t.aiOffice.roles.effortDefault}</option>
                            {effortsFor(p.cli || "claude", p.model).map((ef) => (
                              <option key={ef} value={ef}>
                                {ef === "xhigh" ? "X-High" : ef.charAt(0).toUpperCase() + ef.slice(1)}
                              </option>
                            ))}
                            {p.effort && !effortsFor(p.cli || "claude", p.model).includes(p.effort) && (
                              <option key={p.effort} value={p.effort}>
                                {p.effort}
                              </option>
                            )}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                        </div>
                      )}
                    </td>

                    {/* Skills */}
                    <td className="p-3 min-w-[260px]">
                      <div className="flex flex-wrap gap-1.5 min-w-[236px]">
                        {p.skills && p.skills.length > 0 ? (
                          p.skills.map((s) => (
                            <span
                              key={s}
                              className="text-[10px] px-1.5 py-0.5 rounded border bg-muted/60 font-mono text-muted-foreground inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <span>{s}</span>
                              {skillScopes?.[s] && (
                                <span className="text-[9px] px-1 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-sans font-medium uppercase shrink-0">
                                  {skillScopes[s] === "ui" ? "UI" : "Backend"}
                                </span>
                              )}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground italic">
                            (none)
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Permissions (read-only) */}
                    <td className="p-3 min-w-[160px] max-w-[240px]">
                      <div className="flex flex-wrap gap-1">
                        {p.permissions && Object.keys(p.permissions).length > 0 ? (
                          Object.entries(p.permissions).map(([key, value]) => {
                            const valStr =
                              typeof value === "boolean"
                                ? value
                                  ? "true"
                                  : "false"
                                : String(value ?? "")
                            return (
                              <span
                                key={key}
                                className="inline-flex items-center text-[10px] px-1.5 py-0.5 rounded border bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-mono"
                              >
                                {valStr ? `${key}: ${valStr}` : key}
                              </span>
                            )
                          })
                        ) : (
                          <span className="text-xs text-muted-foreground italic">—</span>
                        )}
                      </div>
                    </td>

                    {/* Version */}
                    <td className="p-3 pr-4 text-center whitespace-nowrap">
                      <span className="text-xs px-2 py-0.5 rounded-full border bg-muted text-muted-foreground font-mono">
                        v{p.version || 1}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
