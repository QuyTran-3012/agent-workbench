"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"

export function SettingsNav({
  accountLabel,
  tokensLabel,
  showTokens,
}: {
  accountLabel: string
  tokensLabel: string
  showTokens: boolean
}) {
  const pathname = usePathname()
  const links = [
    { href: "/settings/account", label: accountLabel },
    ...(showTokens
      ? [{ href: "/settings/api-tokens", label: tokensLabel }]
      : []),
  ]
  return (
    <div className="flex gap-2 overflow-x-auto lg:flex-col">
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={pathname === link.href ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center rounded-md px-3 text-sm font-medium transition-colors md:min-h-9 lg:w-full",
            pathname === link.href
              ? "bg-accent text-accent-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          )}
        >
          {link.label}
        </Link>
      ))}
    </div>
  )
}
