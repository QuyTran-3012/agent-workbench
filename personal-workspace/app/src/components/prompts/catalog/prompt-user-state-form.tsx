"use client"

import React, { useState, useTransition } from "react"
import { Check, Loader2, Lock, Star, StickyNote } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { PromptUserStateDTO } from "@/modules/prompts/data/types"
import {
  formatPromptDateTime,
  formatPromptNumber,
} from "@/components/prompts/shared/format-date"
import { savePromptNoteAction, toggleFavoriteAction } from "./actions"

const MAX_NOTE_LENGTH = 20_000

export function PromptUserStateForm({
  promptId,
  initialState,
  locale,
  dict,
}: {
  promptId: string
  initialState: PromptUserStateDTO | null
  locale: Locale
  dict: {
    personalNotes: string
    notesPlaceholder: string
    saveNotes: string
    favorite: string
    favorited: string
    unfavorited: string
  }
}) {
  const [isFavorite, setIsFavorite] = useState(initialState?.isFavorite ?? false)
  const [note, setNote] = useState(initialState?.note ?? "")
  const [savedSuccess, setSavedSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [isFavoritePending, startFavoriteTransition] = useTransition()
  const [isNotePending, startNoteTransition] = useTransition()

  const isVi = locale === "vi"

  const handleToggleFavorite = () => {
    const nextState = !isFavorite
    setIsFavorite(nextState)
    startFavoriteTransition(async () => {
      const res = await toggleFavoriteAction(promptId, nextState)
      if (!res.success) {
        setIsFavorite(!nextState) // rollback
        setErrorMessage(res.error)
      }
    })
  }

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSavedSuccess(false)

    if (note.length > MAX_NOTE_LENGTH) {
      const limitStr = formatPromptNumber(MAX_NOTE_LENGTH, isVi)
      setErrorMessage(
        isVi
          ? `Ghi chú vượt quá ${limitStr} ký tự`
          : `Note exceeds ${limitStr} characters`
      )
      return
    }

    startNoteTransition(async () => {
      const res = await savePromptNoteAction(promptId, note)
      if (res.success) {
        setSavedSuccess(true)
        setTimeout(() => setSavedSuccess(false), 3000)
      } else {
        setErrorMessage(res.error)
      }
    })
  }

  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <StickyNote className="h-4 w-4 text-primary" />
            <CardTitle className="text-base font-semibold">
              {dict.personalNotes}
            </CardTitle>
          </div>

          {/* Favorite Toggle Button */}
          <Button
            type="button"
            variant={isFavorite ? "default" : "outline"}
            size="sm"
            onClick={handleToggleFavorite}
            disabled={isFavoritePending}
            className={cn(
              "h-8 gap-1.5 transition-colors text-xs",
              isFavorite
                ? "bg-amber-500 hover:bg-amber-600 text-white border-amber-600"
                : "text-muted-foreground hover:text-foreground"
            )}
            title={isFavorite ? dict.favorited : dict.favorite}
          >
            {isFavoritePending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Star
                className={cn("h-3.5 w-3.5", isFavorite && "fill-white text-white")}
              />
            )}
            <span>{isFavorite ? dict.favorited : dict.favorite}</span>
          </Button>
        </div>

        <CardDescription className="flex items-center gap-1.5 text-xs text-muted-foreground pt-1">
          <Lock className="h-3 w-3 shrink-0" />
          <span>
            {isVi
              ? "Ghi chú và trạng thái yêu thích là dữ liệu riêng tư chỉ tài khoản bạn nhìn thấy."
              : "Notes and favorite status are strictly private to your account."}
          </span>
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSaveNote} className="space-y-3">
          <div className="space-y-1">
            <textarea
              id="prompt-user-note"
              aria-label={dict.personalNotes}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={dict.notesPlaceholder}
              rows={4}
              maxLength={MAX_NOTE_LENGTH}
              className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 resize-y font-sans"
            />
            <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
              <span>
                {initialState?.noteUpdatedAt && (
                  <>
                    {isVi ? "Cập nhật lần cuối: " : "Last updated: "}
                    {formatPromptDateTime(initialState.noteUpdatedAt, isVi)}
                  </>
                )}
              </span>
              <span
                className={cn(
                  note.length > MAX_NOTE_LENGTH * 0.9 && "text-amber-500 font-semibold"
                )}
              >
                {formatPromptNumber(note.length, isVi)} / {formatPromptNumber(MAX_NOTE_LENGTH, isVi)}
              </span>
            </div>
          </div>

          {errorMessage && (
            <p className="text-xs text-destructive font-medium">{errorMessage}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            {savedSuccess && (
              <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400 font-medium mr-2">
                <Check className="h-3.5 w-3.5" />
                {isVi ? "Đã lưu ghi chú!" : "Note saved!"}
              </span>
            )}
            <Button
              type="submit"
              size="sm"
              disabled={isNotePending}
              className="min-w-[90px]"
            >
              {isNotePending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                  {isVi ? "Đang lưu..." : "Saving..."}
                </>
              ) : (
                dict.saveNotes
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
