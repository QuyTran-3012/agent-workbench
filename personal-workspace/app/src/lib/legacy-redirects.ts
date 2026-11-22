export interface LegacyRedirect {
  source: string
  destination: string
  permanent: boolean
}

export const legacyRedirects: LegacyRedirect[] = [
  {
    source: "/ai-office/runtime",
    destination: "/operations/services",
    permanent: false,
  },
  {
    source: "/ai-office/jobs",
    destination: "/operations/jobs",
    permanent: false,
  },
  {
    source: "/ai-office/batches",
    destination: "/resources/crawling-data/batches",
    permanent: false,
  },
]
