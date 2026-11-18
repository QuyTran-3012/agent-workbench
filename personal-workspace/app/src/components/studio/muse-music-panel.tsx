"use client"

import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { LoaderCircle, Music, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { MusicPreview } from "@/components/studio/philosophy/music-preview"
import {
  removeMuseMusicAction,
  selectMuseMusicTrackAction,
  setMuseMusicVolumeAction,
  uploadMuseMusicAction,
} from "@/modules/studio/muse/music-actions"
import type { MusicTrackView } from "@/modules/studio/philosophy/music-tracks"

interface MuseMusicPanelProps {
  videoId: string
  musicAssetId?: string | null
  musicVolume?: number | null
  musicTracks?: MusicTrackView[]
  disabled?: boolean
}

function actionErrorText(code: string): string {
  const map: Record<string, string> = {
    FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
    NOT_FOUND: "Không tìm thấy dữ liệu.",
    BUSY: "Video đang có tác vụ chạy, vui lòng chờ xong rồi thử lại.",
    INVALID: "Dữ liệu không hợp lệ.",
    INVALID_AUDIO: "Chọn một file nhạc hợp lệ.",
    FILE_TOO_LARGE: "File quá lớn (nhạc tối đa 20 MB).",
  }
  return map[code] ?? "Có lỗi xảy ra, vui lòng thử lại."
}

export function MuseMusicPanel({
  videoId,
  musicAssetId = null,
  musicVolume = 0.22,
  musicTracks = [],
  disabled = false,
}: MuseMusicPanelProps) {
  const router = useRouter()
  const musicRef = useRef<HTMLInputElement>(null)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [prevVolume, setPrevVolume] = useState(musicVolume)
  const [vol, setVol] = useState(Math.round((musicVolume ?? 0.22) * 100))
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  if (musicVolume !== prevVolume) {
    setPrevVolume(musicVolume)
    setVol(Math.round((musicVolume ?? 0.22) * 100))
  }

  const locked = disabled || isPending

  const act = (fn: () => Promise<{ ok: boolean; code?: string }>) => {
    startTransition(async () => {
      const res = await fn()
      if (!res.ok) {
        setError(actionErrorText(res.code ?? "UNKNOWN"))
      } else {
        setError(null)
      }
      router.refresh()
    })
  }

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-3.5 sm:p-4 shadow-xs">
      <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Nhạc nền
        </h3>
        {isPending && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <LoaderCircle className="size-3.5 animate-spin" />
            <span>Đang lưu...</span>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      )}

      <input
        ref={musicRef}
        type="file"
        accept="audio/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ""
          if (!file) return
          const fd = new FormData()
          fd.set("file", file)
          act(() => uploadMuseMusicAction(videoId, fd))
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={locked}
          onClick={() => musicRef.current?.click()}
        >
          <Music className="size-4" /> {musicAssetId ? "Đổi nhạc" : "Chọn file nhạc"}
        </Button>
        {musicTracks.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={locked}
            onClick={() => setLibraryOpen(true)}
          >
            <Music className="size-4" /> Nhạc có sẵn
          </Button>
        )}
      </div>

      {musicAssetId && (
        <div className="flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 py-1 pl-3 pr-1 text-xs font-medium text-primary">
          <Music className="size-3.5" />
          <span className="flex-1">Đang dùng nhạc nền</span>
          <button
            type="button"
            disabled={locked}
            aria-label="Bỏ nhạc nền"
            title="Bỏ nhạc nền"
            onClick={() => act(() => removeMuseMusicAction(videoId))}
            className="flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive disabled:opacity-50"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {musicAssetId && (
        <label className="flex items-center gap-3 text-xs">
          <span className="shrink-0">Âm lượng</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={vol}
            disabled={locked}
            aria-label="Âm lượng nhạc nền"
            onChange={(e) => setVol(Number(e.target.value))}
            onPointerUp={() => act(() => setMuseMusicVolumeAction(videoId, vol / 100))}
            onKeyUp={() => act(() => setMuseMusicVolumeAction(videoId, vol / 100))}
            className="h-1.5 flex-1 accent-primary"
          />
          <span className="w-9 text-right tabular-nums text-muted-foreground">{vol}%</span>
        </label>
      )}

      <p className="text-xs text-muted-foreground">
        Chỉ dùng nhạc bạn có bản quyền hoặc giấy phép sử dụng. Tối đa 20 MB.
      </p>

      <Dialog open={libraryOpen} onOpenChange={setLibraryOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md p-5">
          <DialogHeader>
            <DialogTitle>Nhạc nền có sẵn</DialogTitle>
            <DialogDescription className="text-xs">
              Nghe thử rồi bấm &quot;Dùng bài này&quot;. Chưa kiểm tra giấy phép các bài này.
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-3">
            {musicTracks.map((t) => (
              <li key={t.id} className="space-y-2 rounded-lg border border-border p-3 text-sm">
                <p className="font-medium [overflow-wrap:anywhere]">{t.name}</p>
                <MusicPreview src={`/api/studio/music/${t.id}`} />
                <Button
                  type="button"
                  size="sm"
                  disabled={locked}
                  onClick={() => {
                    setLibraryOpen(false)
                    act(() => selectMuseMusicTrackAction(videoId, t.id))
                  }}
                >
                  Dùng bài này
                </Button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </section>
  )
}
