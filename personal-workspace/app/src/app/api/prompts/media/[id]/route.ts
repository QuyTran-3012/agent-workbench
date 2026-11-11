import { handleMediaRequest } from "@/modules/prompts/media/serve"

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await context.params
  return handleMediaRequest(request, id, { isHead: false })
}

export async function HEAD(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await context.params
  return handleMediaRequest(request, id, { isHead: true })
}
