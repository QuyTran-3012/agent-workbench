"use client"

import * as React from "react"
import { AlertCircle, CheckCircle2, FolderGit2, Plus, RefreshCw, Save, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { dictionaries, type Locale } from "@/lib/i18n"

export interface ProjectData {
  id: string
  key: string
  name: string
  repoRoot: string
  defaultBranch: string
  protectedBranches: string[] | string
  concurrencyLimit: number
  deployConfig: unknown
  version: number
  createdAt?: string
  updatedAt?: string
}

interface ProjectSettingsFormProps {
  initialProjects: ProjectData[]
  locale: string
}

export function ProjectSettingsForm({
  initialProjects,
  locale,
}: ProjectSettingsFormProps) {
  const t = dictionaries[(locale as Locale) ?? "vi"]

  const [projects, setProjects] = React.useState<ProjectData[]>(initialProjects)
  const [selectedId, setSelectedId] = React.useState<string>(
    initialProjects[0]?.id ?? "new"
  )
  const isNew = selectedId === "new"

  const currentProject = projects.find((p) => p.id === selectedId)

  // Form states initialized from first project for immediate SSR and client hydration
  const initialProj = initialProjects[0]
  const [key, setKey] = React.useState(initialProj?.key ?? "")
  const [name, setName] = React.useState(initialProj?.name ?? "")
  const [repoRoot, setRepoRoot] = React.useState(initialProj?.repoRoot ?? "")
  const [defaultBranch, setDefaultBranch] = React.useState(initialProj?.defaultBranch ?? "main")
  const [protectedBranches, setProtectedBranches] = React.useState(
    Array.isArray(initialProj?.protectedBranches)
      ? initialProj.protectedBranches.join(", ")
      : typeof initialProj?.protectedBranches === "string"
      ? initialProj.protectedBranches
      : "main"
  )
  const [concurrencyLimit, setConcurrencyLimit] = React.useState(initialProj?.concurrencyLimit ?? 1)
  const [deployConfigText, setDeployConfigText] = React.useState(
    initialProj?.deployConfig ? JSON.stringify(initialProj.deployConfig, null, 2) : ""
  )

  const [loading, setLoading] = React.useState(false)
  const [conflictError, setConflictError] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [success, setSuccess] = React.useState<string | null>(null)

  const handleSelect = (id: string) => {
    setSelectedId(id)
    setConflictError(null)
    setError(null)
    setSuccess(null)

    const proj = projects.find((p) => p.id === id)
    if (proj) {
      setKey(proj.key)
      setName(proj.name)
      setRepoRoot(proj.repoRoot)
      setDefaultBranch(proj.defaultBranch || "main")

      const branches = Array.isArray(proj.protectedBranches)
        ? proj.protectedBranches.join(", ")
        : typeof proj.protectedBranches === "string"
        ? proj.protectedBranches
        : "main"
      setProtectedBranches(branches)
      setConcurrencyLimit(proj.concurrencyLimit || 1)
      setDeployConfigText(
        proj.deployConfig ? JSON.stringify(proj.deployConfig, null, 2) : ""
      )
    } else {
      setKey("")
      setName("")
      setRepoRoot("")
      setDefaultBranch("main")
      setProtectedBranches("main")
      setConcurrencyLimit(1)
      setDeployConfigText("")
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setConflictError(null)
    setSuccess(null)

    let parsedDeployConfig: unknown = null
    if (deployConfigText.trim()) {
      try {
        parsedDeployConfig = JSON.parse(deployConfigText)
      } catch {
        setError("Deploy Config phải là chuỗi JSON hợp lệ.")
        setLoading(false)
        return
      }
    }

    const branchesArray = protectedBranches
      .split(",")
      .map((b) => b.trim())
      .filter(Boolean)

    try {
      if (isNew) {
        // Create new project
        const res = await fetch("/api/ai-office-clone/projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            key: key.trim(),
            name: name.trim(),
            repoRoot: repoRoot.trim(),
            defaultBranch: defaultBranch.trim() || "main",
            protectedBranches: branchesArray.length > 0 ? branchesArray : ["main"],
            concurrencyLimit: Number(concurrencyLimit) || 1,
            deployConfig: parsedDeployConfig,
          }),
        })

        const data = await res.json()
        if (!res.ok) {
          throw new Error(data.error || "Lỗi tạo dự án mới")
        }

        const created: ProjectData = data.data
        setProjects((prev) => [...prev, created])
        setSelectedId(created.id)
        setSuccess(t.aiOfficeClone.projects.createSuccess)
      } else {
        // Update existing project with expectedVersion
        if (!currentProject) return

        const res = await fetch(`/api/ai-office-clone/projects/${currentProject.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            repoRoot: repoRoot.trim(),
            defaultBranch: defaultBranch.trim() || "main",
            protectedBranches: branchesArray.length > 0 ? branchesArray : ["main"],
            concurrencyLimit: Number(concurrencyLimit) || 1,
            deployConfig: parsedDeployConfig,
            expectedVersion: currentProject.version,
          }),
        })

        const data = await res.json()
        if (res.status === 409 || data.code === "CONCURRENCY_CONFLICT") {
          setConflictError(t.aiOfficeClone.projects.versionConflict)
          return
        }

        if (!res.ok) {
          throw new Error(data.error || "Lỗi cập nhật dự án")
        }

        const updated: ProjectData = data.data
        setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
        setSuccess(t.aiOfficeClone.projects.updateSuccess)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi")
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async () => {
    if (!currentProject || isNew) return
    if (!confirm(`Bạn có chắc chắn muốn xóa dự án '${currentProject.name}'?`)) return

    setLoading(true)
    setError(null)
    setConflictError(null)

    try {
      const res = await fetch(`/api/ai-office-clone/projects/${currentProject.id}`, {
        method: "DELETE",
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Lỗi khi xóa dự án")
      }

      const remaining = projects.filter((p) => p.id !== currentProject.id)
      setProjects(remaining)
      setSelectedId(remaining[0]?.id ?? "new")
      setSuccess(t.aiOfficeClone.projects.deleteSuccess)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi xóa dự án")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      {/* Project Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border bg-card text-card-foreground">
        <div className="flex items-center gap-3">
          <FolderGit2 className="size-5 text-primary" />
          <div className="flex flex-col">
            <span className="text-xs text-muted-foreground font-medium">
              {t.aiOfficeClone.projects.selectProject}
            </span>
            <select
              aria-label={t.aiOfficeClone.projects.selectProject}
              value={selectedId}
              onChange={(e) => handleSelect(e.target.value)}
              className="bg-background border rounded-md px-3 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.key}) — v{p.version}
                </option>
              ))}
              <option value="new">+ {t.aiOfficeClone.projects.newProject}</option>
            </select>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setSelectedId("new")}
          className="flex items-center gap-1.5"
        >
          <Plus className="size-4" />
          {t.aiOfficeClone.projects.newProject}
        </Button>
      </div>

      {/* 409 Conflict Alert Banner */}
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

      {/* Form Card */}
      <form onSubmit={handleSave}>
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>
                  {isNew
                    ? t.aiOfficeClone.projects.newProject
                    : `${currentProject?.name} (${currentProject?.key})`}
                </CardTitle>
                <CardDescription>
                  {t.aiOfficeClone.projects.description}
                </CardDescription>
              </div>
              {!isNew && currentProject && (
                <span className="text-xs px-2.5 py-1 rounded-full border bg-muted text-muted-foreground font-mono">
                  Version: {currentProject.version}
                </span>
              )}
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Project Key */}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="proj-key">{t.aiOfficeClone.projects.key}</Label>
                <Input
                  id="proj-key"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  disabled={!isNew}
                  placeholder="e.g. personal-workspace"
                  required
                />
              </div>

              {/* Project Name */}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="proj-name">{t.aiOfficeClone.projects.name}</Label>
                <Input
                  id="proj-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Personal Workspace"
                  required
                />
              </div>
            </div>

            {/* Repo Root */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="proj-repoRoot">{t.aiOfficeClone.projects.repoRoot}</Label>
              <Input
                id="proj-repoRoot"
                value={repoRoot}
                onChange={(e) => setRepoRoot(e.target.value)}
                placeholder="D:\Claude-storage"
                required
              />
              <span className="text-xs text-muted-foreground">
                Đường dẫn thư mục tuyệt đối trên máy chủ (chỉ lưu trữ và điều hướng làm việc).
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Default Branch */}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="proj-defaultBranch">
                  {t.aiOfficeClone.projects.defaultBranch}
                </Label>
                <Input
                  id="proj-defaultBranch"
                  value={defaultBranch}
                  onChange={(e) => setDefaultBranch(e.target.value)}
                  placeholder="main"
                  required
                />
              </div>

              {/* Concurrency Limit */}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="proj-concurrency">
                  {t.aiOfficeClone.projects.concurrencyLimit}
                </Label>
                <Input
                  id="proj-concurrency"
                  type="number"
                  min={1}
                  max={10}
                  value={concurrencyLimit}
                  onChange={(e) => setConcurrencyLimit(Number(e.target.value))}
                  required
                />
                <span className="text-xs text-muted-foreground">
                  Số lượng agent chạy đồng thời tối đa trong dự án này (mặc định 1).
                </span>
              </div>
            </div>

            {/* Protected Branches */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="proj-protectedBranches">
                {t.aiOfficeClone.projects.protectedBranches}
              </Label>
              <Input
                id="proj-protectedBranches"
                value={protectedBranches}
                onChange={(e) => setProtectedBranches(e.target.value)}
                placeholder="main, master, release"
                required
              />
              <span className="text-xs text-muted-foreground">
                Các nhánh bảo vệ không cho phép commit trực tiếp, chỉ cho phép tạo PR.
              </span>
            </div>

            {/* Deploy Config */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="proj-deployConfig">
                {t.aiOfficeClone.projects.deployConfig}
              </Label>
              <textarea
                id="proj-deployConfig"
                rows={4}
                value={deployConfigText}
                onChange={(e) => setDeployConfigText(e.target.value)}
                placeholder='{\n  "staging": ["docker", "compose", "up", "-d"],\n  "production": ["npm", "run", "deploy"]\n}'
                className="w-full rounded-md border bg-background px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <span className="text-xs text-muted-foreground">
                Cấu hình mảng lệnh deploy chỉ lưu trữ dữ liệu mô tả; backend không tự ý kích hoạt thực thi trực tiếp khi chưa có duyệt riêng.
              </span>
            </div>
          </CardContent>

          <CardFooter className="flex items-center justify-between border-t pt-4">
            {!isNew ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleDelete}
                disabled={loading}
                className="flex items-center gap-1.5"
              >
                <Trash2 className="size-4" />
                Xóa dự án
              </Button>
            ) : (
              <div />
            )}

            <Button
              type="submit"
              disabled={loading}
              className="flex items-center gap-1.5"
            >
              {loading ? (
                <RefreshCw className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {t.aiOfficeClone.projects.save}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  )
}
