export type TrackId = "system-design" | "design-system"

export type ContentType =
  | "theory"
  | "practice"
  | "real-world-problem"
  | "deliverable"
  | "interview-question"
  | "capstone"
  | "deep-dive"
  | "reference"

export type LessonStatus = "not_started" | "in_progress" | "completed"

export type TermDefinition = {
  id: string
  term: string
  vietnameseTitle: string
  category: "system-design" | "design-system" | "shared"
  meaning: string
  tradeOffs?: string
  codeSnippet?: {
    language: string
    code: string
    caption?: string
  }
}

export type LessonChecklistItem = {
  id: string
  label: string
  type: "theory" | "practice" | "problem" | "deliverable"
}

export type DiagramStep = {
  step: number
  label: string
  detail: string
  badge?: string
  subtext?: string
}

export type VisualDiagram = {
  title: string
  subtitle?: string
  type: "flow" | "architecture" | "layers"
  steps: DiagramStep[]
}

export type LessonCodeExample = {
  id: string
  title: string
  language: string
  code: string
  caption?: string
  explanation?: string
}

export type RoadmapLesson = {
  id: string
  trackId: TrackId
  sectionId: string
  sectionTitle: string
  week?: string
  title: string
  type: ContentType
  estimatedDuration: string
  prerequisites?: string[]
  sourceReference: {
    file: string
    heading: string
  }
  objectives: string[]
  theoryOverview: string
  diagram?: VisualDiagram
  codeExamples?: LessonCodeExample[]
  theoryChecklist?: LessonChecklistItem[]
  practiceChecklist?: LessonChecklistItem[]
  problemsChecklist?: LessonChecklistItem[]
  deliverable?: {
    title: string
    description: string
  }
  personalWorkspaceExample?: {
    title: string
    content: string
    codeSnippet?: {
      language: string
      code: string
      filename?: string
    }
  }
  keyTakeaways: string[]
  commonPitfallsOrTradeoffs: string[]
  exercisesOrSelfCheck: string[]
  relatedDocs?: {
    title: string
    url?: string
    note?: string
  }[]
  relatedTerms?: string[] // IDs into terms dictionary
}

export type RoadmapSection = {
  id: string
  trackId: TrackId
  number: number | string
  title: string
  week?: string
  description?: string
  lessons: RoadmapLesson[]
}

export type RoadmapTrack = {
  id: TrackId
  title: string
  subtitle: string
  description: string
  duration: string
  level: string
  sourceFile: string
  sections: RoadmapSection[]
}
