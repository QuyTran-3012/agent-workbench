import { getTasksUser } from "@/modules/tasks/access"

export async function GET() {
  const user = await getTasksUser()
  if (!user) {
    return Response.json(
      { ok: false, code: "FORBIDDEN" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    )
  }

  return Response.json(
    {
      ok: true,
      data: {
        role: "session",
        permissions: ["planner", "reviewer", "executor"],
        agent: null,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  )
}
