import { Clapperboard, GraduationCap, Sparkles } from "lucide-react"
import { redirect } from "next/navigation"

import { LanguageSwitch } from "@/components/language-switch"
import { ThemeToggle } from "@/components/theme-toggle"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { getSessionUser } from "@/server/session"

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  if (await getSessionUser()) redirect("/")
  const locale = await getLocale()
  const t = dictionaries[locale]

  const pillars = [
    {
      icon: GraduationCap,
      title: t.auth.pillars.aiEngineerTitle,
      detail: t.auth.pillars.aiEngineerDetail,
    },
    {
      icon: Clapperboard,
      title: t.auth.pillars.youtubeTitle,
      detail: t.auth.pillars.youtubeDetail,
    },
    {
      icon: Sparkles,
      title: t.auth.pillars.aiStudioTitle,
      detail: t.auth.pillars.aiStudioDetail,
    },
  ]

  return (
    <div className="system-grid-bg relative min-h-svh overflow-hidden text-foreground">
      {/* Precision ambient lighting across system grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-32 size-[500px] rounded-full bg-primary/10 blur-[130px] dark:bg-teal-500/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/3 size-[550px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500/5 blur-[140px] dark:bg-indigo-500/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -right-32 size-[500px] rounded-full bg-sky-500/10 blur-[130px] dark:bg-cyan-500/10"
      />

      {/* Grid container with distinct 6:4 ratio */}
      <div className="relative z-10 grid min-h-svh lg:grid-cols-10">
        {/* Left 60% System Architecture Stage (6/10 on desktop) */}
        <aside className="relative hidden flex-col justify-between border-r border-border bg-card/60 p-10 backdrop-blur-xs lg:col-span-6 lg:flex xl:p-14 dark:border-slate-800/80 dark:bg-[#060911]/70">
          {/* Brand & System Status */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 font-mono text-sm font-bold text-primary shadow-md shadow-primary/15 dark:border-teal-500/40 dark:bg-teal-500/15 dark:text-teal-300 dark:shadow-teal-500/20">
                PW
              </div>
              <div>
                <span className="text-base font-semibold tracking-tight text-foreground dark:text-white">
                  Personal Workspace
                </span>
                <span className="ml-2.5 font-mono text-xs text-muted-foreground dark:text-slate-400">
                  v1.0.0
                </span>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-500 dark:bg-emerald-400" />
              SYSTEM ACTIVE
            </span>
          </div>

          {/* Central Showcase Deck */}
          <div className="my-auto max-w-xl py-8">
            <h2 className="text-3xl font-semibold tracking-tight text-balance text-foreground xl:text-4xl xl:leading-[1.2] dark:text-white">
              {t.auth.showcaseHeading}
            </h2>
            <p className="mt-3.5 text-base leading-relaxed text-muted-foreground dark:text-slate-400">
              {t.auth.showcaseDescription}
            </p>

            <dl className="mt-8 grid gap-3.5">
              {pillars.map(({ icon: Icon, title, detail }, index) => (
                <div
                  key={title}
                  className="system-card-hover group flex items-start gap-4 rounded-xl border border-border bg-card/90 p-4.5 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-[#0D1322]/90 dark:shadow-lg dark:shadow-black/40"
                >
                  <div
                    className={`flex size-11 shrink-0 items-center justify-center rounded-xl border ${
                      index === 0
                        ? "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:border-teal-500/40 dark:text-teal-400"
                        : index === 1
                          ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:border-indigo-500/40 dark:text-indigo-400"
                          : "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:border-cyan-500/40 dark:text-cyan-400"
                    }`}
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-5 transition-transform duration-200 group-hover:scale-110"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-sm font-semibold text-foreground dark:text-slate-100">
                        {title}
                      </dt>
                      <span className="font-mono text-[11px] text-muted-foreground dark:text-slate-500">
                        0{index + 1} · SYS
                      </span>
                    </div>
                    <dd className="mt-1 text-sm leading-relaxed text-muted-foreground dark:text-slate-400">
                      {detail}
                    </dd>
                  </div>
                </div>
              ))}
            </dl>
          </div>

          {/* Footer Metadata */}
          <div className="flex items-center justify-between font-mono text-xs text-muted-foreground dark:text-slate-500">
            <span>PORT: 3010 · DB: POSTGRESQL-17</span>
            <span>SECURE SESSION</span>
          </div>
        </aside>

        {/* Right 40% Elevated Authentication Console (4/10 on desktop) */}
        <div className="relative flex flex-col bg-background/80 lg:col-span-4 dark:bg-[#0B0F19]/90">
          <header className="relative z-10 flex items-center justify-between gap-4 p-4 sm:px-6 lg:justify-end">
            <div className="flex items-center gap-2.5 lg:hidden">
              <div className="flex size-8 items-center justify-center rounded-lg border border-primary/30 bg-primary text-xs font-bold text-primary-foreground dark:border-teal-500/40 dark:bg-teal-500/20 dark:text-teal-300">
                PW
              </div>
              <span className="text-sm font-semibold text-foreground dark:text-white">
                Personal Workspace
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <LanguageSwitch locale={locale} />
              <ThemeToggle locale={locale} />
            </div>
          </header>

          <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 sm:px-8 sm:py-12">
            <div className="system-card-glow w-full max-w-md rounded-2xl border border-border bg-card p-7 sm:p-9 dark:border-slate-700/80 dark:bg-[#0F1626]">
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  )
}
