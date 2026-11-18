"use client"

import { useState } from "react"
import { copyText } from "@/lib/copy-text"
import { Button } from "@/components/ui/button"

export function PromptRecord({ label, prompt, locale = "vi" }: { label: string; prompt?: string | null; locale?: "vi" | "en" }) {
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const vi = locale === "vi"
  return <details className="rounded-lg border border-border p-3 text-xs">
    <summary className="cursor-pointer font-medium">{label}</summary>
    {prompt ? <>
      <pre className="my-2 max-h-64 overflow-y-auto whitespace-pre-wrap break-words font-mono">{prompt}</pre>
      <Button type="button" variant="outline" size="sm" onClick={async () => {
        try { await copyText(prompt); setCopied(true); setFailed(false) }
        catch { setFailed(true) }
      }}>{copied ? (vi ? "Đã sao chép" : "Copied") : (vi ? "Sao chép prompt" : "Copy prompt")}</Button>
      {failed && <p role="alert">{vi ? "Không sao chép được. Bạn có thể chọn và sao chép nội dung phía trên." : "Copy failed. Select and copy the text above."}</p>}
    </> : <p className="mt-2 text-muted-foreground">{vi ? "Chưa ghi nhận prompt gốc cho phiên bản này (ảnh tải lên hoặc media cũ)." : "The original prompt was not recorded for this version (upload or older media)."}</p>}
  </details>
}
