export type CourseNavTabId = "learn" | "lab" | "capstone" | "quiz" | "resources"

export interface CourseNavTabItem {
  id: CourseNavTabId
  href?: string
  disabled?: boolean
  badgeKey?: "comingSoon"
}

export interface GetCourseNavTabsOptions {
  firstLabLessonId?: string | null
}

export function getCourseNavTabs(
  options?: GetCourseNavTabsOptions
): CourseNavTabItem[] {
  const tabs: CourseNavTabItem[] = [
    {
      id: "learn",
      href: "/engineering-studio",
    },
  ]

  if (options?.firstLabLessonId) {
    tabs.push({
      id: "lab",
      href: `/engineering-studio/lessons/${options.firstLabLessonId}?tab=practice`,
    })
  }

  tabs.push(
    {
      id: "capstone",
      href: "/engineering-studio/capstones",
    },
    {
      id: "quiz",
      disabled: true,
      badgeKey: "comingSoon",
    },
    {
      id: "resources",
      href: "/engineering-studio/resources",
    }
  )

  return tabs
}

export function getActiveCourseTab(
  pathname: string,
  search?: string | URLSearchParams | Record<string, string | undefined> | null
): CourseNavTabId {
  let isPractice = false

  if (typeof search === "string") {
    if (search === "practice") {
      isPractice = true
    } else {
      const clean = search.startsWith("?") ? search.slice(1) : search
      const params = new URLSearchParams(clean)
      isPractice = params.get("tab") === "practice"
    }
  } else if (search instanceof URLSearchParams) {
    isPractice = search.get("tab") === "practice"
  } else if (search && typeof search === "object") {
    isPractice = search.tab === "practice"
  }

  if (isPractice) {
    return "lab"
  }
  if (pathname.startsWith("/engineering-studio/capstones")) {
    return "capstone"
  }
  if (pathname.startsWith("/engineering-studio/resources")) {
    return "resources"
  }
  return "learn"
}
