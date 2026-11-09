import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

export type LabItem = {
  slug: string
  name: string
  description: string
}

export function parseLabItem(fileName: string, text: string): LabItem {
  const slug = fileName.replace(/\.txt$/i, "").trim()
  const description = text.replace(/\s+/g, " ").trim()
  const commaIndex = description.indexOf(",")
  const rawName =
    commaIndex === -1 ? description : description.slice(0, commaIndex)
  const name = rawName.trim().slice(0, 120) || slug

  return { slug, name, description }
}

export function parseArgs(args: string[]): { email?: string } {
  let email: string | undefined
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === "--email" && i + 1 < args.length) {
      email = args[i + 1]
      i++
    } else if (arg.startsWith("--email=")) {
      email = arg.slice("--email=".length)
    } else if (!arg.startsWith("-") && !email) {
      email = arg
    }
  }
  return { email: email?.trim() }
}

export type ImportOptions = {
  email: string
  labDir?: string
}

export type ImportStats = {
  imported: number
  skipped: number
  imagesImported: number
}

const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"]

export async function importMuseLibrary(
  options: ImportOptions
): Promise<ImportStats> {
  const { config } = await import("dotenv")
  config({ quiet: true })

  const { prisma } = await import("../src/server/db")
  const { saveImageAsset } = await import("../src/modules/studio/assets")

  const normalizedEmail = options.email.toLowerCase().trim()
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, email: true },
  })

  if (!user) {
    throw new Error(`Không tìm thấy tài khoản với email: ${options.email}`)
  }

  const scriptDir = path.dirname(fileURLToPath(import.meta.url))
  const labRoot =
    options.labDir ??
    path.resolve(
      scriptDir,
      "../../../youtube-channel/remotion/pipeline/ai-muse"
    )

  if (!fs.existsSync(labRoot)) {
    throw new Error(`Không tìm thấy thư mục lab tại: ${labRoot}`)
  }

  const categories: Array<{
    dirName: string
    kind: "character" | "setting"
  }> = [
    { dirName: "characters", kind: "character" },
    { dirName: "scenes", kind: "setting" },
  ]

  let imported = 0
  let skipped = 0
  let imagesImported = 0

  for (const { dirName, kind } of categories) {
    const catPath = path.join(labRoot, dirName)
    if (!fs.existsSync(catPath)) {
      console.warn(`Thư mục không tồn tại: ${catPath}`)
      continue
    }

    const files = (await fs.promises.readdir(catPath)).sort()
    const txtFiles = files.filter((f) => f.toLowerCase().endsWith(".txt"))

    for (const txtFile of txtFiles) {
      const txtPath = path.join(catPath, txtFile)
      const content = await fs.promises.readFile(txtPath, "utf-8")
      const item = parseLabItem(txtFile, content)

      const existing = await prisma.studioLibraryItem.findUnique({
        where: {
          userId_kind_slug: {
            userId: user.id,
            kind,
            slug: item.slug,
          },
        },
      })

      if (existing) {
        console.log(`Đã có: ${kind}/${item.slug}`)
        skipped++
        continue
      }

      let imageAssetId: string | null = null
      for (const ext of IMAGE_EXTENSIONS) {
        const imgPath = path.join(catPath, `${item.slug}${ext}`)
        try {
          const stat = await fs.promises.stat(imgPath)
          if (stat.isFile()) {
            const bytes = await fs.promises.readFile(imgPath)
            const saved = await saveImageAsset(
              user.id,
              new Uint8Array(bytes)
            )
            if (saved.ok) {
              imageAssetId = saved.assetId
              imagesImported++
              console.log(
                `  + Đã lưu ảnh: ${item.slug}${ext} (${bytes.byteLength} bytes)`
              )
            } else {
              console.warn(
                `  ! Không thể lưu ảnh ${item.slug}${ext}: ${saved.code}`
              )
            }
            break
          }
        } catch {
          // File does not exist, check next extension
        }
      }

      await prisma.studioLibraryItem.create({
        data: {
          userId: user.id,
          kind,
          slug: item.slug,
          name: item.name,
          description: item.description,
          imageAssetId,
        },
      })
      imported++
      console.log(`Đã nhập: ${kind}/${item.slug} ("${item.name}")`)
    }
  }

  return { imported, skipped, imagesImported }
}

export async function main() {
  const { email } = parseArgs(process.argv.slice(2))
  if (!email) {
    console.error("Cách dùng: npm run studio:import-library -- --email <email>")
    process.exit(1)
  }

  try {
    const stats = await importMuseLibrary({ email })
    console.log("\n--- Tóm tắt nhập thư viện ---")
    console.log(`- Đã nhập mới: ${stats.imported}`)
    console.log(`- Đã có (bỏ qua): ${stats.skipped}`)
    console.log(`- Ảnh đã nhập: ${stats.imagesImported}`)
  } catch (error) {
    console.error("Lỗi:", error instanceof Error ? error.message : error)
    process.exit(1)
  } finally {
    try {
      const { prisma } = await import("../src/server/db")
      await prisma.$disconnect()
    } catch {
      // Ignore disconnect error if db was not connected
    }
  }
}

const isMain =
  Boolean(process.argv[1]) &&
  (fileURLToPath(import.meta.url) === path.resolve(process.argv[1]) ||
    process.argv[1].replace(/\\/g, "/").endsWith("scripts/import-muse-library.ts"))

if (isMain) {
  main()
}
