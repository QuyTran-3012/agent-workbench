import { commentHttp } from "@/modules/tasks/http"

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return commentHttp(request, (await params).id)
}
