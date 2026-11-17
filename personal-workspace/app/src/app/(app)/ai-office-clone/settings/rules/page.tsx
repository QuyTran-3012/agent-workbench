import "server-only"

import path from "node:path"
import { notFound } from "next/navigation"

import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { listRuleFiles } from "@/modules/ai-office-clone/policy"
import { resolveConfigPath } from "@/modules/ai-office-clone/skills"
import { requireUser } from "@/server/session"

export default async function AiOfficeCloneRulesPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const t = dictionaries[await getLocale()].aiOfficeClone.rules
  const files = await listRuleFiles(path.dirname(resolveConfigPath("rules/global.md")))

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 overflow-auto p-4 md:p-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.title}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t.description}</p>
      </header>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="py-1">{t.colFile}</th>
            <th>{t.colRoles}</th>
            <th>sha256</th>
          </tr>
        </thead>
        <tbody>
          {files.map((f) => (
            <tr key={f.file} className="border-t">
              <td className="py-1">{f.file}</td>
              <td>{f.roles[0] === "*" ? t.global : f.roles.join(", ")}</td>
              <td>
                <code>{f.sha256.slice(0, 12)}</code>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
