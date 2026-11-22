import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft } from "lucide-react"

import { MarkdownView } from "@/components/engineering-studio/markdown-view"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { loadCourse, readContentFile } from "@/modules/engineering-studio/catalog"

interface PageProps {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const course = await loadCourse()
  const resource = course.resources.find((r) => r.id === id)

  if (!resource) {
    return { title: "Resource Not Found" }
  }

  return {
    title: `${resource.title} - Resource - Engineering Studio`,
  }
}

export default async function ResourceDetailPage({ params }: PageProps) {
  const { id } = await params
  const course = await loadCourse()
  const resource = course.resources.find((r) => r.id === id)

  if (!resource) {
    notFound()
  }

  let content: string
  try {
    content = await readContentFile(resource.file)
  } catch {
    notFound()
  }

  const locale = await getLocale()
  const t = dictionaries[locale].engineeringStudio

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <nav
            aria-label="Breadcrumb"
            className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground"
          >
            <Link
              href="/engineering-studio/resources"
              className="flex items-center gap-1 transition-colors hover:text-foreground"
            >
              <ChevronLeft className="size-3.5" />
              <span>{t.backToResources}</span>
            </Link>
          </nav>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
              {resource.title}
            </h1>
          </div>
        </div>

        <article className="rounded-xl border border-border bg-card p-6 text-card-foreground shadow-xs">
          <MarkdownView content={content} locale={locale} />
        </article>
      </div>
    </div>
  )
}
