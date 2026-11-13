"use client"

import { Button } from "@/components/ui/button"
import type { RoadmapLesson, RoadmapTrack } from "../types"
import { ROADMAP_TERMS } from "../data/terms"
import { VisualDiagramComponent } from "./visual-diagram"
import { CodeExamplesView } from "./code-examples-view"
import {
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Sparkles,
  AlertOctagon,
  Lightbulb,
  FileCode2,
  CheckSquare,
  HelpCircle,
  ExternalLink,
} from "lucide-react"

type LessonDetailProps = {
  lesson: RoadmapLesson
  track: RoadmapTrack
  isCompleted: boolean
  onToggleCompleted: () => void
  onSelectLesson: (lessonId: string) => void
  prevLesson?: RoadmapLesson
  nextLesson?: RoadmapLesson
  onOpenTerm: (termId: string) => void
}

export function LessonDetail({
  lesson,
  track,
  isCompleted,
  onToggleCompleted,
  onSelectLesson,
  prevLesson,
  nextLesson,
  onOpenTerm,
}: LessonDetailProps) {
  return (
    <article className="space-y-8 p-4 md:p-6 lg:p-8 max-w-4xl mx-auto w-full">
      {/* 1. Breadcrumb navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs text-muted-foreground flex-wrap gap-y-1">
        <span className="font-semibold text-primary">{track.title}</span>
        <span>/</span>
        <span className="text-foreground/80">{lesson.sectionTitle}</span>
        {lesson.week && (
          <>
            <span>/</span>
            <span className="px-1.5 py-0.5 rounded bg-muted font-mono">{lesson.week}</span>
          </>
        )}
      </nav>

      {/* 2. Header bài học: Tên bài, Thời lượng, Nút hoàn thành */}
      <header className="space-y-4 border-b pb-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
                {lesson.type}
              </span>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                <span>Thời lượng ước tính: {lesson.estimatedDuration}</span>
              </div>
            </div>
            <h2 className="text-2xl md:text-3xl font-extrabold text-foreground tracking-tight font-heading leading-tight">
              {lesson.title}
            </h2>
          </div>

          {/* 9. Nút Đánh dấu hoàn thành */}
          <Button
            type="button"
            variant={isCompleted ? "outline" : "default"}
            size="default"
            className="min-h-11 shrink-0 font-medium cursor-pointer"
            onClick={onToggleCompleted}
          >
            {isCompleted ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-500 mr-2" />
                <span>Đã hoàn thành</span>
              </>
            ) : (
              <>
                <Circle className="h-4 w-4 mr-2" />
                <span>Đánh dấu hoàn thành</span>
              </>
            )}
          </Button>
        </div>

        {/* Nguồn Markdown tham chiếu */}
        <div className="text-xs text-muted-foreground/80 flex items-center gap-2 pt-1 font-mono">
          <BookOpen className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Nguồn tham chiếu: {lesson.sourceReference.file} &gt; {lesson.sourceReference.heading}</span>
        </div>
      </header>

      {/* Tra cứu nhanh thuật ngữ chuyên ngành liên quan */}
      {lesson.relatedTerms && lesson.relatedTerms.length > 0 && (
        <section aria-labelledby="terms-heading" className="rounded-xl border bg-muted/30 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <Sparkles className="h-4 w-4" />
            <h3 id="terms-heading">Thuật ngữ chuyên môn liên quan</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {lesson.relatedTerms.map((termId) => {
              const termDef = ROADMAP_TERMS[termId]
              if (!termDef) return null
              return (
                <button
                  key={termId}
                  type="button"
                  onClick={() => onOpenTerm(termId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border bg-background hover:bg-muted text-xs font-medium text-foreground transition-colors cursor-pointer min-h-9"
                  title="Bấm để xem giải thích chuyên sâu"
                >
                  <span className="font-semibold text-primary">{termDef.term.split("-")[0].trim()}</span>
                  <span className="text-muted-foreground text-[11px]">({termDef.vietnameseTitle.slice(0, 25)}…)</span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* Mục tiêu học tập */}
      {lesson.objectives.length > 0 && (
        <section aria-labelledby="objectives-heading" className="space-y-3">
          <div className="flex items-center gap-2 text-foreground font-semibold text-base">
            <Compass className="h-5 w-5 text-primary" />
            <h3 id="objectives-heading">Mục tiêu cốt lõi</h3>
          </div>
          <ul className="grid grid-cols-1 gap-2.5 bg-card/60 border rounded-xl p-4">
            {lesson.objectives.map((obj, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-foreground/90 leading-relaxed">
                <span className="h-1.5 w-1.5 rounded-full bg-primary mt-2 shrink-0" />
                <span>{obj}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 3. Giải thích lý thuyết ngắn gọn, dễ hiểu */}
      <section aria-labelledby="theory-heading" className="space-y-3">
        <div className="flex items-center gap-2 text-foreground font-semibold text-base">
          <FileCode2 className="h-5 w-5 text-primary" />
          <h3 id="theory-heading">Khái niệm & Bản chất kỹ thuật</h3>
        </div>
        <div className="prose prose-slate dark:prose-invert max-w-none text-sm md:text-base leading-relaxed text-foreground/90 bg-background border rounded-xl p-4 md:p-5">
          <p>{lesson.theoryOverview}</p>
        </div>
      </section>

      {/* Sơ đồ luồng kiến trúc trực quan (Visual Architecture / Flowchart) */}
      {lesson.diagram && (
        <VisualDiagramComponent diagram={lesson.diagram} />
      )}

      {/* Code ví dụ & cấu hình thực tế với Button View gọn gàng */}
      {lesson.codeExamples && lesson.codeExamples.length > 0 && (
        <CodeExamplesView examples={lesson.codeExamples} />
      )}

      {/* Checklists chi tiết từ tài liệu nguồn */}
      {(lesson.theoryChecklist || lesson.practiceChecklist || lesson.problemsChecklist) && (
        <section aria-labelledby="checklist-heading" className="space-y-4">
          <div className="flex items-center gap-2 text-foreground font-semibold text-base">
            <CheckSquare className="h-5 w-5 text-primary" />
            <h3 id="checklist-heading">Nội dung chi tiết từ lộ trình</h3>
          </div>

          <div className="space-y-3">
            {lesson.theoryChecklist && lesson.theoryChecklist.length > 0 && (
              <div className="rounded-xl border bg-card p-4 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Lý thuyết cần nắm vững</h4>
                <ul className="space-y-2">
                  {lesson.theoryChecklist.map((c) => (
                    <li key={c.id} className="flex items-start gap-2 text-xs md:text-sm text-foreground/90">
                      <span className="text-primary mt-0.5">•</span>
                      <span>{c.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {lesson.practiceChecklist && lesson.practiceChecklist.length > 0 && (
              <div className="rounded-xl border bg-card p-4 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Thực hành bắt buộc</h4>
                <ul className="space-y-2">
                  {lesson.practiceChecklist.map((c) => (
                    <li key={c.id} className="flex items-start gap-2 text-xs md:text-sm text-foreground/90">
                      <span className="text-emerald-500 mt-0.5">✓</span>
                      <span>{c.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {lesson.problemsChecklist && lesson.problemsChecklist.length > 0 && (
              <div className="rounded-xl border bg-card p-4 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Bài toán thực tế cần giải quyết</h4>
                <ul className="space-y-2">
                  {lesson.problemsChecklist.map((c) => (
                    <li key={c.id} className="flex items-start gap-2 text-xs md:text-sm text-foreground/90">
                      <span className="text-amber-500 mt-0.5">⚠</span>
                      <span>{c.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 4. Ví dụ thực tế liên hệ Personal Workspace */}
      {lesson.personalWorkspaceExample && (
        <section aria-labelledby="workspace-heading" className="rounded-xl border border-primary/30 bg-primary/5 p-4 md:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-primary font-bold text-sm">
              <Sparkles className="h-4 w-4" />
              <h3 id="workspace-heading">{lesson.personalWorkspaceExample.title}</h3>
            </div>
            {lesson.personalWorkspaceExample.codeSnippet?.filename && (
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                {lesson.personalWorkspaceExample.codeSnippet.filename}
              </span>
            )}
          </div>
          <p className="text-xs md:text-sm leading-relaxed text-foreground/90">
            {lesson.personalWorkspaceExample.content}
          </p>
          {lesson.personalWorkspaceExample.codeSnippet && (
            <div className="rounded-lg overflow-hidden border border-border/80 bg-background/80 mt-2">
              <pre className="p-3.5 text-xs font-mono text-foreground overflow-x-auto leading-relaxed">
                <code>{lesson.personalWorkspaceExample.codeSnippet.code}</code>
              </pre>
            </div>
          )}
        </section>
      )}

      {/* 5. Khối Điểm cần nhớ */}
      {lesson.keyTakeaways.length > 0 && (
        <section aria-labelledby="takeaways-heading" className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 md:p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-sm">
            <Lightbulb className="h-4 w-4" />
            <h3 id="takeaways-heading">Điểm cần nhớ (Key Takeaways)</h3>
          </div>
          <ul className="space-y-2">
            {lesson.keyTakeaways.map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-xs md:text-sm text-foreground/90">
                <span className="text-emerald-500 mt-1 font-bold">★</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 6. Khối Sai lầm / Đánh đổi thường gặp */}
      {lesson.commonPitfallsOrTradeoffs.length > 0 && (
        <section aria-labelledby="pitfalls-heading" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 md:p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-destructive font-bold text-sm">
            <AlertOctagon className="h-4 w-4" />
            <h3 id="pitfalls-heading">Sai lầm / Đánh đổi (Trade-offs) thường gặp</h3>
          </div>
          <ul className="space-y-2">
            {lesson.commonPitfallsOrTradeoffs.map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-xs md:text-sm text-foreground/90">
                <span className="text-destructive mt-1 font-bold">✕</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 7. Bài tập thực hành hoặc câu hỏi tự kiểm tra */}
      {lesson.exercisesOrSelfCheck.length > 0 && (
        <section aria-labelledby="exercises-heading" className="rounded-xl border bg-card p-4 md:p-5 space-y-3">
          <div className="flex items-center gap-2 text-foreground font-bold text-sm">
            <HelpCircle className="h-4 w-4 text-primary" />
            <h3 id="exercises-heading">Bài tập thực hành &amp; Câu hỏi tự kiểm tra</h3>
          </div>
          <div className="space-y-2">
            {lesson.exercisesOrSelfCheck.map((ex, i) => (
              <div key={i} className="p-3 rounded-lg bg-muted/40 border border-border/60 text-xs md:text-sm text-foreground leading-relaxed">
                <span className="font-semibold text-primary mr-1.5">Câu {i + 1}:</span>
                {ex}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sản phẩm bàn giao (Deliverable) nếu có */}
      {lesson.deliverable && (
        <section aria-labelledby="deliverable-heading" className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 md:p-5 space-y-2">
          <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-sm">
            <ExternalLink className="h-4 w-4" />
            <h3 id="deliverable-heading">Việc cần hoàn thành (Deliverable): {lesson.deliverable.title}</h3>
          </div>
          <p className="text-xs md:text-sm text-foreground/90">
            {lesson.deliverable.description}
          </p>
        </section>
      )}

      {/* 10. Điều hướng Bài trước & Bài tiếp */}
      <footer className="pt-6 border-t flex flex-col sm:flex-row items-center justify-between gap-4">
        {prevLesson ? (
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto justify-start min-h-11 cursor-pointer"
            onClick={() => onSelectLesson(prevLesson.id)}
          >
            <ArrowLeft className="h-4 w-4 mr-2 shrink-0" />
            <div className="text-left min-w-0">
              <div className="text-[10px] text-muted-foreground uppercase font-semibold">Bài trước</div>
              <div className="text-xs font-semibold truncate max-w-44 md:max-w-64">{prevLesson.title}</div>
            </div>
          </Button>
        ) : (
          <div />
        )}

        {nextLesson ? (
          <Button
            type="button"
            variant="default"
            className="w-full sm:w-auto justify-end min-h-11 cursor-pointer"
            onClick={() => onSelectLesson(nextLesson.id)}
          >
            <div className="text-right min-w-0">
              <div className="text-[10px] text-primary-foreground/80 uppercase font-semibold">Bài tiếp</div>
              <div className="text-xs font-semibold truncate max-w-44 md:max-w-64">{nextLesson.title}</div>
            </div>
            <ArrowRight className="h-4 w-4 ml-2 shrink-0" />
          </Button>
        ) : (
          <div />
        )}
      </footer>
    </article>
  )
}
