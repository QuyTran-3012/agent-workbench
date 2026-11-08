"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import { SignOutButton } from "@/components/sign-out-button"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { dictionaries, type Locale } from "@/lib/i18n"
import { navItems } from "@/lib/nav"

export function AppSidebar({
  locale,
  visibleSlugs,
}: {
  locale: Locale
  visibleSlugs: string[]
}) {
  const pathname = usePathname()
  const { setOpenMobile } = useSidebar()
  const t = dictionaries[locale]

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <span className="truncate px-2 py-1.5 font-semibold group-data-[collapsible=icon]:hidden">
          Personal Workspace
        </span>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems
                .filter((item) => visibleSlugs.includes(item.slug))
                .map((item) => {
                  const href = `/${item.slug}`
                  const title = t.nav[item.key]
                  return (
                    <SidebarMenuItem key={href}>
                      <SidebarMenuButton
                        isActive={
                          pathname === href ||
                          (item.slug !== "" && pathname.startsWith(`${href}/`))
                        }
                        tooltip={title}
                        className="max-md:h-11"
                        render={
                          <Link
                            href={href}
                            onClick={() => setOpenMobile(false)}
                          />
                        }
                      >
                        <item.icon />
                        <span>{title}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SignOutButton locale={locale} />
      </SidebarFooter>
    </Sidebar>
  )
}
