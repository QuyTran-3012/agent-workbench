"use client";

import { useMemo } from "react";
import type { LabManifest } from "@/modules/engineering-studio/lab/manifest";
import type { LabState } from "@/modules/engineering-studio/lab/engine";
import { getChecklist } from "./lab-derive";
import { dictionaries, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CheckCircle2, Circle, ListChecks } from "lucide-react";

export interface LabChecklistProps {
  manifest: LabManifest;
  state: LabState;
  locale?: Locale;
  className?: string;
}

export function LabChecklist({
  manifest,
  state,
  locale = "vi",
  className,
}: LabChecklistProps) {
  const t = dictionaries[locale].engineeringStudio;

  const items = useMemo(
    () => getChecklist(manifest, state),
    [manifest, state]
  );

  const passedCount = items.filter((item) => item.passed).length;
  const totalCount = items.length;

  return (
    <div
      className={cn(
        "flex flex-col rounded-lg border border-border/60 bg-card/60 p-3 shadow-xs",
        className
      )}
    >
      <div className="flex items-center justify-between border-b border-border/40 pb-2 mb-2.5">
        <div className="flex items-center gap-2">
          <ListChecks className="size-4 text-cyan-400" />
          <span className="text-xs font-semibold text-foreground tracking-tight">
            {t.labChecklist}
          </span>
        </div>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[10px] font-medium font-mono",
            passedCount === totalCount && totalCount > 0
              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
              : "bg-muted text-muted-foreground"
          )}
        >
          {t.labChecklistCompleted
            .replace("{passed}", String(passedCount))
            .replace("{total}", String(totalCount))}
        </span>
      </div>

      <ul className="flex flex-col gap-2" role="list">
        {items.map((item) => {
          return (
            <li
              key={item.id}
              className={cn(
                "flex items-start gap-2.5 rounded-md p-2 text-xs transition-colors",
                item.passed
                  ? "bg-emerald-950/20 text-foreground border border-emerald-500/20"
                  : "bg-muted/30 text-muted-foreground border border-transparent"
              )}
            >
              {item.passed ? (
                <CheckCircle2 className="size-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Circle className="size-4 text-muted-foreground/50 shrink-0 mt-0.5" />
              )}
              <span
                className={cn(
                  "leading-relaxed font-sans",
                  item.passed && "text-foreground font-medium"
                )}
              >
                {item.text}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
