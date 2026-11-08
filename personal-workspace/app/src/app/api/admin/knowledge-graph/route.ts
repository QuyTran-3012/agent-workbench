import { isAdmin } from "@/modules/access/is-admin"
import { readKnowledgeGraph } from "@/server/knowledge-graph"
import { getSessionUser } from "@/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
}

export async function GET() {
  if (!isAdmin(await getSessionUser())) {
    return new Response(null, { status: 404, headers: privateHeaders })
  }
  const html = await readKnowledgeGraph()
  if (html === null) {
    return new Response(null, { status: 404, headers: privateHeaders })
  }
  return new Response(html, {
    headers: {
      ...privateHeaders,
      "Content-Type": "text/html; charset=utf-8",
      // The generated viewer can run scripts, but cannot access the parent app,
      // its cookies, forms, or APIs. vis-network is loaded by Graphify from unpkg.
      "Content-Security-Policy": [
        "default-src 'none'",
        "script-src 'unsafe-inline' https://unpkg.com",
        "style-src 'unsafe-inline'",
        "img-src data: blob:",
        "font-src data:",
        "connect-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
        "frame-ancestors 'self'",
        "sandbox allow-scripts allow-downloads",
      ].join("; "),
    },
  })
}
