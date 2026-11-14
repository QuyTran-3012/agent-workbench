import {
  DEFAULT_KNOWLEDGE_GRAPH_VIEW,
  isKnowledgeGraphViewId,
  type KnowledgeGraphViewId,
} from "@/lib/knowledge-graph-views"
import { isAdmin } from "@/modules/access/is-admin"
import {
  hasKnowledgeGraph,
  readKnowledgeGraph,
} from "@/server/knowledge-graph"
import { getSessionUser } from "@/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
}

function parseViewParam(
  url: URL | null
): { ok: true; viewId: KnowledgeGraphViewId } | { ok: false } {
  if (!url) return { ok: true, viewId: DEFAULT_KNOWLEDGE_GRAPH_VIEW }
  const raw = url.searchParams.get("view")
  if (!raw) return { ok: true, viewId: DEFAULT_KNOWLEDGE_GRAPH_VIEW }
  if (isKnowledgeGraphViewId(raw)) {
    return { ok: true, viewId: raw }
  }
  return { ok: false }
}

function sanitizeTheme(raw: string | null): "light" | "dark" | "system" | null {
  if (raw === "light" || raw === "dark" || raw === "system") {
    return raw
  }
  return null
}

export async function HEAD(): Promise<Response>
export async function HEAD(request: Request): Promise<Response>
export async function HEAD(request?: Request): Promise<Response> {
  if (!isAdmin(await getSessionUser())) {
    return new Response(null, { status: 404, headers: privateHeaders })
  }

  let url: URL | null = null
  if (request) {
    try {
      url = new URL(request.url)
    } catch {
      return new Response(null, { status: 404, headers: privateHeaders })
    }
  }

  const parsed = parseViewParam(url)
  if (!parsed.ok) {
    return new Response(null, { status: 404, headers: privateHeaders })
  }

  const exists = await hasKnowledgeGraph(parsed.viewId)
  if (!exists) {
    return new Response(null, { status: 404, headers: privateHeaders })
  }

  return new Response(null, {
    status: 200,
    headers: {
      ...privateHeaders,
      "Content-Type": "text/html; charset=utf-8",
    },
  })
}

export async function GET(): Promise<Response>
export async function GET(request: Request): Promise<Response>
export async function GET(request?: Request): Promise<Response> {
  if (!isAdmin(await getSessionUser())) {
    return new Response(null, { status: 404, headers: privateHeaders })
  }

  let url: URL | null = null
  if (request) {
    try {
      url = new URL(request.url)
    } catch {
      return new Response(null, { status: 404, headers: privateHeaders })
    }
  }

  const parsed = parseViewParam(url)
  if (!parsed.ok) {
    return new Response(null, { status: 404, headers: privateHeaders })
  }

  const viewId = parsed.viewId
  const rawHtml = await readKnowledgeGraph(viewId)
  if (rawHtml === null) {
    return new Response(null, { status: 404, headers: privateHeaders })
  }

  let html = rawHtml

  // Graphify query parameter hooks (?theme=light|dark|system)
  if (html.includes("try { pref = localStorage.getItem('graphify-theme'); }")) {
    html = html.replace(
      "try { pref = localStorage.getItem('graphify-theme'); }",
      "try { pref = new URLSearchParams(window.location.search).get('theme') || localStorage.getItem('graphify-theme'); }"
    )
  }

  if (html.includes("try { p = localStorage.getItem(THEME_KEY); }")) {
    html = html.replace(
      "try { p = localStorage.getItem(THEME_KEY); }",
      "try { p = new URLSearchParams(window.location.search).get('theme') || localStorage.getItem(THEME_KEY); }"
    )
  }

  // Response bridge for theme synchronization (Graphify & Archify)
  // Verifies event.source === window.parent and validates allowlisted themes.
  const syncScript = `<script id="parent-theme-sync">
(function() {
  window.addEventListener('message', function(event) {
    if (event.source !== window.parent) return;
    if (!event.data || event.data.type !== 'THEME_CHANGE') return;
    var nextTheme = event.data.theme;
    if (nextTheme !== 'light' && nextTheme !== 'dark' && nextTheme !== 'system') return;

    var effectiveTheme = nextTheme;
    if (effectiveTheme === 'system') {
      try {
        effectiveTheme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
      } catch (e) {
        effectiveTheme = 'dark';
      }
    }

    // Graphify
    try { localStorage.setItem('graphify-theme', nextTheme); } catch (e) {}
    var graphBtn = document.querySelector('button[data-theme-choice="' + nextTheme + '"]');
    if (graphBtn) {
      graphBtn.click();
    } else if (typeof applyTheme === 'function') {
      applyTheme(nextTheme);
    }

    // Archify
    try { localStorage.setItem('archify-theme', effectiveTheme); } catch (e) {}
    document.documentElement.setAttribute('data-theme', effectiveTheme);
    var archBtn = document.getElementById('btn-theme');
    var archLabel = document.getElementById('theme-label');
    if (archBtn) {
      archBtn.setAttribute('aria-pressed', effectiveTheme === 'light' ? 'true' : 'false');
    }
    if (archLabel && typeof viewerText === 'function') {
      archLabel.textContent = viewerText(effectiveTheme === 'dark' ? 'viewer.theme.dark' : 'viewer.theme.light');
    }
  });
})();
</script>`

  if (html.includes("</body>")) {
    html = html.replace("</body>", `${syncScript}\n</body>`)
  } else {
    html += syncScript
  }

  // Ensure initial data-theme on <html> when explicit theme query param is present
  const themeParam = sanitizeTheme(url?.searchParams.get("theme") ?? null)
  if (themeParam === "light" || themeParam === "dark") {
    html = html.replace(/<html\b([^>]*)>/i, (match, attrs) => {
      if (/data-theme="[^"]*"/.test(attrs)) {
        return `<html${attrs.replace(/data-theme="[^"]*"/, `data-theme="${themeParam}"`)}>`
      }
      return `<html${attrs} data-theme="${themeParam}">`
    })
  }

  return new Response(html, {
    headers: {
      ...privateHeaders,
      "Content-Type": "text/html; charset=utf-8",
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
