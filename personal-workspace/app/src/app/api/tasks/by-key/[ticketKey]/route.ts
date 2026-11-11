import { keyHttp } from "@/modules/tasks/http"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ ticketKey: string }> }
) {
  return keyHttp((await params).ticketKey)
}
