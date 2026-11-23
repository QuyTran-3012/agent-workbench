"use client"

import React, { useEffect, useId, useRef, useState } from "react"
import Link from "next/link"
import { Check, Copy, Play } from "lucide-react"
import { useTheme } from "next-themes"
import ReactMarkdown from "react-markdown"
import rehypeHighlight from "rehype-highlight"
import remarkGfm from "remark-gfm"

import { slugify } from "@/components/engineering-studio/slugify"
import { Button, buttonVariants } from "@/components/ui/button"
import { dictionaries, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"


function extractRawText(node: React.ReactNode): string {
  if (typeof node === "string") return node
  if (typeof node === "number") return String(node)
  if (!node) return ""
  if (Array.isArray(node)) return node.map(extractRawText).join("")
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode }
    return extractRawText(props.children)
  }
  return ""
}

function MermaidBlock({ chart, loadingLabel }: { chart: string; loadingLabel: string }) {
  const { resolvedTheme } = useTheme()
  const [svg, setSvg] = useState<string | null>(null)
  const [hasError, setHasError] = useState(false)
  const rawId = useId()
  const cleanId = rawId.replace(/[^a-zA-Z0-9_-]/g, "")
  const idRef = useRef(`mermaid-${cleanId || "chart"}`)

  useEffect(() => {
    let cancelled = false

    async function renderChart() {
      try {
        const m = await import("mermaid")
        const mermaid = m.default || m
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: resolvedTheme === "dark" ? "dark" : "default",
        })

        const rendered = await mermaid.render(idRef.current, chart)
        if (!cancelled) {
          setSvg(rendered.svg)
          setHasError(false)
        }
      } catch {
        if (!cancelled) {
          setHasError(true)
        }
      }
    }

    renderChart()

    return () => {
      cancelled = true
    }
  }, [chart, resolvedTheme])

  if (hasError) {
    return (
      <pre className="my-4 overflow-x-auto rounded-lg border border-border bg-muted/60 p-4 font-mono text-xs">
        <code>{chart}</code>
      </pre>
    )
  }

  if (!svg) {
    return (
      <div className="my-4 flex h-32 items-center justify-center rounded-lg border border-border bg-muted/30 text-xs text-muted-foreground">
        {loadingLabel}
      </div>
    )
  }

  return (
    <div
      className="my-4 flex justify-center overflow-x-auto rounded-lg border border-border bg-card p-4"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}

function CodeBlockContainer({
  children,
  rawCode,
  language,
  labels,
  practiceHref,
}: {
  children: React.ReactNode
  rawCode: string
  language?: string
  labels: { copy: string; copied: string; practice?: string }
  practiceHref?: string
}) {
  const [copied, setCopied] = useState(false)
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode)
      setCopied(true)
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      timeoutRef.current = setTimeout(() => {
        setCopied(false)
      }, 2000)
    } catch {
      // ignore clipboard error
    }
  }

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [])

  return (
    <div className="relative my-4 overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border/80 bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
        <span className="font-mono">{language || "code"}</span>
        <div className="flex items-center gap-1">
          {practiceHref && (
            <Link
              href={practiceHref}
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "h-6 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              )}
            >
              <Play className="h-3.5 w-3.5" />
              <span>{labels.practice ?? "Chạy thử"}</span>
            </Link>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="h-6 gap-1 px-2 text-xs"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#22C55E]" />
                <span className="text-[#22C55E]">{labels.copied}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>{labels.copy}</span>
              </>
            )}
          </Button>
        </div>
      </div>
      <div className="overflow-x-auto">{children}</div>
    </div>
  )
}

export interface MarkdownViewProps {
  content: string
  className?: string
  locale?: Locale
  practiceHref?: string
}

export function MarkdownView({
  content,
  className,
  locale = "vi",
  practiceHref,
}: MarkdownViewProps) {
  const t = dictionaries[locale].engineeringStudio
  return (
    <div className={`es-markdown space-y-4 text-sm leading-relaxed text-foreground ${className || ""}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          h1: ({ children, ...props }) => {
            const id = slugify(extractRawText(children))
            return (
              <h1
                id={id}
                className="scroll-mt-6 text-2xl font-bold tracking-tight text-foreground"
                {...props}
              >
                {children}
              </h1>
            )
          },
          h2: ({ children, ...props }) => {
            const id = slugify(extractRawText(children))
            return (
              <h2
                id={id}
                className="scroll-mt-6 text-xl font-bold tracking-tight text-foreground"
                {...props}
              >
                {children}
              </h2>
            )
          },
          h3: ({ children, ...props }) => {
            const id = slugify(extractRawText(children))
            return (
              <h3
                id={id}
                className="scroll-mt-6 text-base font-semibold text-foreground"
                {...props}
              >
                {children}
              </h3>
            )
          },
          h4: ({ children, ...props }) => {
            const id = slugify(extractRawText(children))
            return (
              <h4
                id={id}
                className="scroll-mt-6 text-sm font-semibold text-foreground"
                {...props}
              >
                {children}
              </h4>
            )
          },
          table: ({ children, ...props }) => (
            <div className="my-4 w-full overflow-x-auto">
              <table
                className="w-full border-collapse border border-border text-xs md:text-sm"
                {...props}
              >
                {children}
              </table>
            </div>
          ),
          th: ({ children, ...props }) => (
            <th
              className="border border-border bg-muted/60 px-3 py-2 text-left font-semibold text-foreground"
              {...props}
            >
              {children}
            </th>
          ),
          td: ({ children, ...props }) => (
            <td className="border border-border px-3 py-2 text-foreground" {...props}>
              {children}
            </td>
          ),
          pre: ({ children, ...props }) => {
            // Check if children is a code block
            if (React.isValidElement(children)) {
              const codeProps = children.props as {
                className?: string
                children?: React.ReactNode
              }
              const className = codeProps.className || ""
              const rawCode = extractRawText(codeProps.children)

              if (className.includes("language-mermaid")) {
                return <MermaidBlock chart={rawCode.trim()} loadingLabel={t.loadingDiagram} />
              }

              const match = /language-(\w+)/.exec(className)
              const language = match ? match[1] : undefined

              return (
                <CodeBlockContainer
                  rawCode={rawCode}
                  language={language}
                  labels={{
                    copy: t.copyCode,
                    copied: t.copiedCode,
                    practice: t.runPractice,
                  }}
                  practiceHref={practiceHref}
                >
                  <pre
                    className="overflow-x-auto p-4 text-xs font-mono"
                    {...props}
                  >
                    {children}
                  </pre>
                </CodeBlockContainer>
              )
            }

            return (
              <pre
                className="my-4 overflow-x-auto rounded-lg border border-border bg-card p-4 text-xs font-mono"
                {...props}
              >
                {children}
              </pre>
            )
          },
          code: ({ className, children, ...props }) => {
            if (className?.includes("hljs")) {
              return (
                <code className={className} {...props}>
                  {children}
                </code>
              )
            }
            return (
              <code
                className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
                {...props}
              >
                {children}
              </code>
            )
          },
          ul: ({ children, ...props }) => (
            <ul className="list-disc space-y-1 pl-5" {...props}>
              {children}
            </ul>
          ),
          ol: ({ children, ...props }) => (
            <ol className="list-decimal space-y-1 pl-5" {...props}>
              {children}
            </ol>
          ),
          blockquote: ({ children, ...props }) => (
            <blockquote
              className="my-3 border-l-4 border-primary/50 bg-muted/30 py-1.5 pl-4 pr-3 italic text-muted-foreground"
              {...props}
            >
              {children}
            </blockquote>
          ),
          a: ({ children, href, ...props }) => (
            <a
              href={href}
              className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
              target={href?.startsWith("http") ? "_blank" : undefined}
              rel={href?.startsWith("http") ? "noopener noreferrer" : undefined}
              {...props}
            >
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
