"use client"

import { copyText } from "@/lib/copy-text"
import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Check, Copy, Pencil } from "lucide-react"

import { Button } from "@/components/ui/button"
import { buildTiktokCaption } from "@/modules/studio/philosophy/caption"
import { updatePhiloMetaAction } from "@/modules/studio/philosophy/media-actions"
import type { PhiloMeta, StoredQuote } from "@/modules/studio/philosophy/script-schema"
import { actionErrorText } from "./philo-scene-card"

const FIELD = "w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean)

export function PhiloCaptionPanel({
  videoId,
  meta,
  quotes,
  locked = false,
  language = "vi",
}: {
  videoId: string
  meta: PhiloMeta | null
  quotes: StoredQuote[]
  locked?: boolean
  language?: "vi" | "en"
}) {
  const router = useRouter()
  const [copied, setCopied] = useState(false)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const [title, setTitle] = useState("")
  const [opening, setOpening] = useState("")
  const [body, setBody] = useState("")
  const [takeaway, setTakeaway] = useState("")
  const [question, setQuestion] = useState("")
  const [hashtags, setHashtags] = useState("")

  if (!meta) {
    return <p className="text-sm text-muted-foreground">Chưa có caption. Caption được tạo cùng kịch bản.</p>
  }
  const caption = buildTiktokCaption(meta.tiktok, { hasUnverifiedQuote: quotes.some((q) => q.status !== "verified"), language })

  const open = () => {
    setTitle(meta.title)
    setOpening(meta.tiktok.opening)
    setBody(meta.tiktok.body.join("\n"))
    setTakeaway(meta.tiktok.takeaway)
    setQuestion(meta.tiktok.question)
    setHashtags(meta.tiktok.hashtags.join(" "))
    setError(null)
    setEditing(true)
  }

  const save = () =>
    start(async () => {
      const res = await updatePhiloMetaAction(videoId, {
        title: title.trim(),
        tiktok: {
          opening: opening.trim(),
          body: lines(body),
          takeaway: takeaway.trim(),
          question: question.trim(),
          hashtags: hashtags.split(/\s+/).filter(Boolean),
        },
      })
      if (res.ok) {
        setEditing(false)
        setError(null)
        router.refresh()
      } else {
        setError(
          res.code === "INVALID"
            ? "Không hợp lệ: tiêu đề tối đa 70 ký tự, 2–4 đoạn thân bài, 4–6 hashtag dạng #VanHoa (mỗi từ viết hoa chữ đầu, không dấu)."
            : actionErrorText(res.code)
        )
      }
    })

  if (editing) {
    return (
      <div className="space-y-2">
        <label className="block text-xs text-muted-foreground">
          Tiêu đề ({title.length}/70)
          <input className={FIELD} value={title} maxLength={70} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="block text-xs text-muted-foreground">
          Mở đầu
          <textarea className={FIELD} rows={2} value={opening} onChange={(e) => setOpening(e.target.value)} />
        </label>
        <label className="block text-xs text-muted-foreground">
          Thân bài (mỗi dòng một đoạn, 2–4 đoạn)
          <textarea className={FIELD} rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <label className="block text-xs text-muted-foreground">
          Ý chốt
          <textarea className={FIELD} rows={2} value={takeaway} onChange={(e) => setTakeaway(e.target.value)} />
        </label>
        <label className="block text-xs text-muted-foreground">
          Câu hỏi cuối
          <textarea className={FIELD} rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} />
        </label>
        <label className="block text-xs text-muted-foreground">
          Hashtag (cách nhau bằng dấu cách, 4–6 cái)
          <input className={FIELD} value={hashtags} onChange={(e) => setHashtags(e.target.value)} />
        </label>
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        <div className="flex gap-2">
          <Button type="button" size="sm" disabled={pending || locked} onClick={save}>
            Lưu
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => setEditing(false)}>
            Hủy
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium [overflow-wrap:anywhere]">{meta.title}</p>
      <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/40 p-3 text-xs [overflow-wrap:anywhere]">{caption}</pre>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={async () => {
            try {
              await copyText(caption)
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            } catch {
              setCopied(false)
            }
          }}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Đã chép" : "Chép caption"}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={locked} onClick={open}>
          <Pencil className="size-4" /> Sửa
        </Button>
      </div>
    </div>
  )
}
