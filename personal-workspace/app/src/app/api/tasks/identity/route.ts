import { getTasksUser } from "@/modules/tasks/access"

export async function GET() {
  const user = await getTasksUser()
  return Response.json(
    user
      ? {
          ok: true,
          data: {
            role: user.taskToken?.role ?? "session",
            agent: user.taskToken?.agent ?? null,
          },
        }
      : { ok: false, code: "FORBIDDEN" },
    { status: user ? 200 : 403, headers: { "Cache-Control": "no-store" } }
  )
}
