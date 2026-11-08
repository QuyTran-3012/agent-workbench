"use client"

import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"

import { Button } from "@/components/ui/button"
import { dictionaries, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export function ThemeToggle({
  locale,
  className,
}: {
  locale: Locale
  className?: string
}) {
  const { setTheme } = useTheme()
  const label = dictionaries[locale].toggleTheme

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={cn("min-h-11 min-w-11", className)}
      aria-label={label}
      title={label}
      onClick={() =>
        setTheme(
          document.documentElement.classList.contains("dark") ? "light" : "dark"
        )
      }
    >
      {/* CSS selects the icon before hydration, avoiding a saved-theme mismatch. */}
      <Moon aria-hidden="true" className="dark:hidden" />
      <Sun aria-hidden="true" className="hidden dark:block" />
    </Button>
  )
}
