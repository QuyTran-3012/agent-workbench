import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, BookOpen } from "lucide-react"

import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { loadCourse } from "@/modules/engineering-studio/catalog"

export const metadata: Metadata = {
  title: "Resources - Engineering Studio",
}

export default async function ResourcesPage() {
  const [course, locale] = await Promise.all([loadCourse(), getLocale()])
  const t = dictionaries[locale].engineeringStudio

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <nav
            aria-label="Breadcrumb"
            className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground"
          >
            <Link
              href="/engineering-studio"
              className="transition-colors hover:text-foreground"
            >
              Engineering Studio
            </Link>
            <span>/</span>
            <span className="font-medium text-foreground">{t.resource}</span>
          </nav>
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <BookOpen className="size-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
                {t.resourcesTitle}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t.resourcesDescription}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {course.resources.map((resource) => (
            <Link
              key={resource.id}
              href={`/engineering-studio/resources/${resource.id}`}
              className="group flex flex-col justify-between rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xs transition-all hover:border-primary/50 hover:shadow-md"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-muted-foreground">
                    {resource.id}
                  </span>
                  <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" />
                </div>
                <h2 className="font-semibold text-foreground transition-colors group-hover:text-primary">
                  {resource.title}
                </h2>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
