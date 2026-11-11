"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, LoaderCircle, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { deleteVideoAction } from "@/modules/studio/video-actions"

export interface DeleteVideoButtonProps {
  videoId: string
  videoName: string
  locale: Locale
  mode?: "list" | "detail"
  className?: string
}

export function DeleteVideoButton({
  videoId,
  videoName,
  locale,
  mode = "list",
  className,
}: DeleteVideoButtonProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isVi = locale === "vi"

  async function handleDelete(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    setIsDeleting(true)
    setError(null)
    try {
      const res = await deleteVideoAction(videoId)
      if (res.ok) {
        setOpen(false)
        if (mode === "detail") {
          router.push("/youtube")
        } else {
          router.refresh()
        }
      } else {
        if (res.code === "FORBIDDEN") {
          setError(
            isVi
              ? "Bạn không có quyền xóa video này."
              : "You do not have permission to delete this video."
          )
        } else if (res.code === "BUSY") {
          setError(
            isVi
              ? "Video đang có tác vụ xử lý (đang chờ hoặc đang chạy), không thể xóa."
              : "Video has an active background task, cannot delete."
          )
        } else {
          setError(
            isVi
              ? "Không tìm thấy video cần xóa."
              : "Video not found."
          )
        }
      }
    } catch {
      setError(
        isVi
          ? "Đã xảy ra lỗi khi xóa video. Vui lòng thử lại."
          : "An error occurred while deleting the video. Please try again."
      )
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <>
      {mode === "list" ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setError(null)
            setOpen(true)
          }}
          title={isVi ? "Xóa video" : "Delete video"}
          aria-label={isVi ? "Xóa video" : "Delete video"}
          className={cn(
            "h-7 w-7 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive shrink-0",
            className
          )}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setError(null)
            setOpen(true)
          }}
          className={cn(
            "h-9 sm:h-8 gap-1.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30",
            className
          )}
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{isVi ? "Xóa video" : "Delete video"}</span>
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          onClick={(e) => e.stopPropagation()}
          className="max-w-[calc(100%-2rem)] sm:max-w-md p-5"
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" />
              {isVi ? "Xác nhận xóa video" : "Confirm video deletion"}
            </DialogTitle>
            <DialogDescription className="text-xs pt-1 leading-relaxed">
              {isVi
                ? `Bạn có chắc chắn muốn xóa video "${videoName}"? Mọi phân cảnh, kịch bản và dữ liệu liên quan sẽ bị xóa vĩnh viễn.`
                : `Are you sure you want to delete video "${videoName}"? All scenes, script, and related data will be permanently removed.`}
            </DialogDescription>
          </DialogHeader>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <DialogFooter className="mt-2 flex flex-row items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeleting}
              onClick={(e) => {
                e.stopPropagation()
                setOpen(false)
              }}
              className="h-8 text-xs"
            >
              {isVi ? "Hủy" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isDeleting}
              onClick={handleDelete}
              className="h-8 text-xs gap-1.5"
            >
              {isDeleting ? (
                <>
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  <span>{isVi ? "Đang xóa..." : "Deleting..."}</span>
                </>
              ) : (
                <>
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isVi ? "Xóa vĩnh viễn" : "Delete"}</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
