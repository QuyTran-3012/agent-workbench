import { claimHttp } from "@/modules/tasks/http"

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return claimHttp(request, (await params).id)
}
