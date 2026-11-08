import { Placeholder } from "@/components/placeholder"
import { requireUser } from "@/server/session"

export default async function Page() {
  await requireUser()
  return <Placeholder navKey="home" />
}
