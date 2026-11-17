"use client"

import * as React from "react"
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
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
import { Input } from "@/components/ui/input"
import { dictionaries, type Locale } from "@/lib/i18n"
import {
  checkDeveloperQaCliConflict,
  isApproverRole,
} from "@/modules/ai-office-clone/roles"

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

interface RoleAssignmentTableProps {
  initialProfiles: EditableProfile[]
  initialWarning?: string | null
  projects: ProjectOption[]
  locale: string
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
      const res = await fetch(`/api/ai-office-clone/roles${queryProj}`)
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
          const res = await fetch(`/api/ai-office-clone/roles/${p.id}`, {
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
          const res = await fetch("/api/ai-office-clone/roles", {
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

      setSuccess(t.aiOfficeClone.roles.updateSuccess)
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
      const res = await fetch("/api/ai-office-clone/roles/seed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Lỗi nạp cấu hình mẫu")
      }

      setSuccess(t.aiOfficeClone.roles.seedSuccess)
      await fetchProfiles(selectedProjectId)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi nạp seed")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Scope Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border bg-card text-card-foreground">
        <div className="flex items-center gap-3">
          <FolderGit2 className="size-5 text-primary" />
          <div className="flex flex-col">
            <span className="text-xs text-muted-foreground font-medium">
              {t.aiOfficeClone.roles.filterProject}
            </span>
            <select
              aria-label={t.aiOfficeClone.roles.filterProject}
              value={selectedProjectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="bg-background border rounded-md px-3 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="global">{t.aiOfficeClone.roles.globalProfiles}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.key})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSeedDefaults}
            disabled={loading}
            className="flex items-center gap-1.5"
          >
            <Sparkles className="size-4 text-amber-500" />
            {t.aiOfficeClone.roles.seedDefaults}
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={loading}
            className="flex items-center gap-1.5"
          >
            {loading ? (
              <RefreshCw className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {t.aiOfficeClone.roles.save}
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
      <Card>
        <CardHeader>
          <CardTitle>{t.aiOfficeClone.roles.title}</CardTitle>
          <CardDescription>{t.aiOfficeClone.roles.description}</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b bg-muted/50 text-xs text-muted-foreground uppercase tracking-wider">
                <th className="p-3 pl-4">{t.aiOfficeClone.roles.stage}</th>
                <th className="p-3">{t.aiOfficeClone.roles.role}</th>
                <th className="p-3">{t.aiOfficeClone.roles.cli}</th>
                <th className="p-3">{t.aiOfficeClone.roles.model}</th>
                <th className="p-3">{t.aiOfficeClone.roles.effort}</th>
                <th className="p-3">{t.aiOfficeClone.roles.skills}</th>
                <th className="p-3 pr-4 text-center">Version</th>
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
                    {/* Stage */}
                    <td className="p-3 pl-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                      {p.stage}
                    </td>

                    {/* Role */}
                    <td className="p-3 font-medium whitespace-nowrap flex items-center gap-1.5">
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
                    </td>

                    {/* CLI */}
                    <td className="p-3 whitespace-nowrap min-w-[170px]">
                      {approver ? (
                        <span className="text-xs text-muted-foreground italic flex items-center gap-1">
                          <ShieldAlert className="size-3 text-muted-foreground" />
                          {t.aiOfficeClone.roles.approverNotice}
                        </span>
                      ) : (
                        <select
                          aria-label={`CLI for ${p.role}`}
                          value={p.cli || "claude"}
                          onChange={(e) => updateProfileField(idx, "cli", e.target.value)}
                          className="w-full bg-background border rounded px-2 py-1 text-xs focus:ring-1 focus:ring-primary focus:outline-none"
                        >
                          {AVAILABLE_CLIS.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>

                    {/* Model */}
                    <td className="p-3 min-w-[160px]">
                      {approver ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <Input
                          aria-label={`Model for ${p.role}`}
                          value={p.model || ""}
                          onChange={(e) => updateProfileField(idx, "model", e.target.value)}
                          placeholder="e.g. opus, gemini-3.8-flash-high"
                          className="h-8 text-xs font-mono"
                        />
                      )}
                    </td>

                    {/* Effort */}
                    <td className="p-3 min-w-[110px]">
                      {approver ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <select
                          aria-label={`Effort for ${p.role}`}
                          value={p.effort || "medium"}
                          onChange={(e) => updateProfileField(idx, "effort", e.target.value)}
                          className="w-full bg-background border rounded px-2 py-1 text-xs focus:ring-1 focus:ring-primary focus:outline-none"
                        >
                          <option value="high">High</option>
                          <option value="medium">Medium</option>
                          <option value="low">Low</option>
                        </select>
                      )}
                    </td>

                    {/* Skills */}
                    <td className="p-3 max-w-[200px]">
                      <div className="flex flex-wrap gap-1">
                        {p.skills && p.skills.length > 0 ? (
                          p.skills.map((s) => (
                            <span
                              key={s}
                              className="text-[10px] px-1.5 py-0.5 rounded border bg-muted/60 font-mono text-muted-foreground"
                            >
                              {s}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground italic">
                            (none)
                          </span>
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
        </CardContent>
      </Card>
    </div>
  )
}
