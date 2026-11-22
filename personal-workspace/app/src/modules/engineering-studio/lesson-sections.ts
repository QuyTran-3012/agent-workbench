import { type TabId, type TabRules, TAB_IDS } from "./catalog";

export type LessonSection = {
  heading: string;
  markdown: string;
  tab: TabId;
};

export function splitSections(markdown: string): {
  title: string | null;
  intro: string;
  sections: Array<{ heading: string; markdown: string }>;
} {
  const lines = markdown.split(/\r?\n/);
  let title: string | null = null;
  let foundTitle = false;
  const preTitleLines: string[] = [];
  const introLines: string[] = [];
  const sections: Array<{ heading: string; lines: string[] }> = [];
  let currentSection: { heading: string; lines: string[] } | null = null;

  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;

  for (const line of lines) {
    if (inFence) {
      const closeMatch = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
      if (
        closeMatch &&
        closeMatch[1][0] === fenceChar &&
        closeMatch[1].length >= fenceLen
      ) {
        inFence = false;
      }
      if (currentSection) {
        currentSection.lines.push(line);
      } else if (foundTitle) {
        introLines.push(line);
      } else {
        preTitleLines.push(line);
      }
      continue;
    }

    const openMatch = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (openMatch) {
      inFence = true;
      fenceChar = openMatch[1][0];
      fenceLen = openMatch[1].length;
      if (currentSection) {
        currentSection.lines.push(line);
      } else if (foundTitle) {
        introLines.push(line);
      } else {
        preTitleLines.push(line);
      }
      continue;
    }

    // Heading 2: section split
    const h2Match = line.match(/^##\s+(.*)$/);
    if (h2Match) {
      currentSection = { heading: h2Match[1].trim(), lines: [] };
      sections.push(currentSection);
      continue;
    }

    // Heading 1: course/lesson title (only first occurrence)
    const h1Match = line.match(/^#\s+(.*)$/);
    if (h1Match && !foundTitle) {
      title = h1Match[1].trim();
      foundTitle = true;
      continue;
    }

    // Regular line (or subsequent H1 like "# PHỤ LỤC D")
    if (currentSection) {
      currentSection.lines.push(line);
    } else if (foundTitle) {
      introLines.push(line);
    } else {
      preTitleLines.push(line);
    }
  }

  const intro = (foundTitle ? introLines : preTitleLines).join("\n").trim();
  return {
    title,
    intro,
    sections: sections.map((s) => ({
      heading: s.heading,
      markdown: s.lines.join("\n").trim(),
    })),
  };
}

export function assignTabs(
  sections: Array<{ heading: string; markdown: string }>,
  format: "numbered" | "named",
  rules: TabRules
): LessonSection[] {
  return sections.map((section) => {
    let tab: TabId = "content";

    if (format === "numbered") {
      const match = section.heading.trim().match(/^(\d+)\./);
      if (match && rules.numbered) {
        const num = parseInt(match[1], 10);
        for (const tabId of TAB_IDS) {
          if (tabId === "content") continue;
          const nums = rules.numbered[tabId];
          if (nums && nums.includes(num)) {
            tab = tabId;
            break;
          }
        }
      }
    } else if (format === "named") {
      if (rules.named) {
        for (const rule of rules.named) {
          try {
            const regex = new RegExp(rule.pattern, "iu");
            if (regex.test(section.heading)) {
              tab = rule.tab;
              break;
            }
          } catch {
            // ignore invalid pattern syntax if encountered
          }
        }
      }
    }

    return {
      heading: section.heading,
      markdown: section.markdown,
      tab,
    };
  });
}

export function groupByTab(
  sections: LessonSection[]
): Record<TabId, LessonSection[]> {
  const result: Record<TabId, LessonSection[]> = {
    content: [],
    code: [],
    practice: [],
    quiz: [],
    references: [],
  };
  for (const section of sections) {
    result[section.tab].push(section);
  }
  return result;
}

export function estimateMinutes(markdown: string): number {
  const trimmed = markdown.trim();
  if (!trimmed) {
    return 1;
  }
  const words = trimmed.split(/\s+/).length;
  return Math.max(1, Math.ceil(words / 200));
}
