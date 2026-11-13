import { reviewHttp } from "@/modules/tasks/http"

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return reviewHttp(request, (await params).id)
}
