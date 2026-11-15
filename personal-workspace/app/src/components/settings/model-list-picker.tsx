"use client"

import { useState, useTransition } from "react"
import { LoaderCircle, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { listApiProviderModelsAction } from "@/modules/api-keys/actions"

export function ModelListPicker({ providerId, existingKeys, disabled, isVi, onPick }: {
  providerId: string
  existingKeys: string[]
  disabled: boolean
  isVi: boolean
  onPick: (key: string) => void
}) {
  const [pending, startTransition] = useTransition()
  const [models, setModels] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const visibleModels = models?.filter((key) => key.toLowerCase().includes(search.toLowerCase()))

  function load() {
    setError(null)
    setModels(null)
    startTransition(async () => {
      try {
        const result = await listApiProviderModelsAction(providerId)
        if (result.ok) setModels(result.data ?? [])
        else setError(result.message)
      } catch {
        setError(isVi ? "Không thể lấy danh sách model. Thử lại." : "Could not fetch models. Please retry.")
      }
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" variant="outline" size="sm" onClick={load} disabled={pending || disabled} className="self-start text-xs">
        {pending ? <LoaderCircle className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
        {isVi ? "Lấy danh sách model" : "Fetch model list"}
      </Button>
      {disabled && <p className="text-xs text-muted-foreground">{isVi ? "Lưu URL và API key trước khi lấy danh sách model." : "Save the URL and API key before fetching models."}</p>}
      <div aria-live="polite" className="text-xs">
        {error && <p role="alert" className="text-destructive">{error}</p>}
        {models && !disabled && (
          <div className="flex flex-col gap-2">
            <Input aria-label={isVi ? "Tìm model" : "Search models"} placeholder={isVi ? "Tìm model..." : "Search models..."} value={search} onChange={(e) => setSearch(e.target.value)} />
            <p className="text-muted-foreground">{isVi ? `Lấy được ${models.length} model. Chọn để thêm.` : `Found ${models.length} models. Select one to add.`}</p>
            <div className="max-h-48 overflow-y-auto">
              {visibleModels?.length === 0 && <p className="py-2 text-muted-foreground">{isVi ? "Không có model phù hợp." : "No matching models."}</p>}
              {visibleModels?.map((key) => (
                <Button key={key} type="button" variant="ghost" size="sm" disabled={existingKeys.includes(key)} onClick={() => onPick(key)} className="h-auto w-full justify-start whitespace-normal break-all text-left font-mono text-xs">
                  {key}{existingKeys.includes(key) ? (isVi ? " · Đã thêm" : " · Added") : ""}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
