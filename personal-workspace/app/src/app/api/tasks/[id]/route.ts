import { detailHttp, updateHttp } from "@/modules/tasks/http"

type Context = { params: Promise<{ id: string }> }

export async function GET(_request: Request, { params }: Context) {
  return detailHttp((await params).id)
}

export async function PATCH(request: Request, { params }: Context) {
  return updateHttp(request, (await params).id)
}
