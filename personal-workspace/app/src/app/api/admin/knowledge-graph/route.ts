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

export async function GET(): Promise<Response>
export async function GET(request: Request): Promise<Response>
export async function GET(request?: Request): Promise<Response> {
  if (!isAdmin(await getSessionUser())) {
    return new Response(null, { status: 404, headers: privateHeaders })
  }
  const rawHtml = await readKnowledgeGraph()
  if (rawHtml === null) {
    return new Response(null, { status: 404, headers: privateHeaders })
  }

  let html = rawHtml

  // Enable URL theme query parameter (?theme=light|dark|system) on initial script execution
  if (html.includes("try { pref = localStorage.getItem('graphify-theme'); }")) {
    html = html.replace(
      "try { pref = localStorage.getItem('graphify-theme'); }",
      "try { pref = new URLSearchParams(window.location.search).get('theme') || localStorage.getItem('graphify-theme'); }"
    )
  }

  // Enable URL theme query parameter in themePref()
  if (html.includes("try { p = localStorage.getItem(THEME_KEY); }")) {
    html = html.replace(
      "try { p = localStorage.getItem(THEME_KEY); }",
      "try { p = new URLSearchParams(window.location.search).get('theme') || localStorage.getItem(THEME_KEY); }"
    )
  }

  // Add message listener for parent page real-time theme synchronization
  const syncScript = `<script id="parent-theme-sync">
(function() {
  window.addEventListener('message', function(event) {
    if (!event.data || event.data.type !== 'THEME_CHANGE') return;
    var nextTheme = event.data.theme;
    if (nextTheme !== 'light' && nextTheme !== 'dark' && nextTheme !== 'system') return;
    try { localStorage.setItem('graphify-theme', nextTheme); } catch (e) {}
    var btn = document.querySelector('button[data-theme-choice="' + nextTheme + '"]');
    if (btn) {
      btn.click();
    } else if (typeof applyTheme === 'function') {
      applyTheme(nextTheme);
    }
  });
})();
</script>`

  if (html.includes("</body>")) {
    html = html.replace("</body>", `${syncScript}\n</body>`)
  } else {
    html += syncScript
  }

  // If request URL has explicit theme, we can also ensure initial paint theme
  // by setting data-theme attribute on <html> without corrupting CSS selectors in <style>
  if (request) {
    try {
      const url = new URL(request.url)
      const themeParam = url.searchParams.get("theme")
      if (themeParam === "light" || themeParam === "dark") {
        html = html.replace(/<html\b([^>]*)>/i, (match, attrs) => {
          if (/data-theme="[^"]*"/.test(attrs)) {
            return `<html${attrs.replace(/data-theme="[^"]*"/, `data-theme="${themeParam}"`)}>`
          }
          return `<html${attrs} data-theme="${themeParam}">`
        })
      }
    } catch {
      // Ignore invalid URL
    }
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
