"use server"

import { revalidatePath } from "next/cache"

import { prisma } from "@/server/db"
import { getStudioUser } from "./access"
import { deleteAssetFileAndRecord, saveImageAsset } from "./assets"
import { type LibraryKind, slugifyLibraryName } from "./library"

export type LibraryActionResult =
  | { ok: true }
  | {
      ok: false
      code:
        | "FORBIDDEN"
        | "NOT_FOUND"
        | "INVALID"
        | "IN_USE"
        | "INVALID_IMAGE"
        | "TOO_LARGE"
    }

export async function saveLibraryItem(
  formData: FormData
): Promise<LibraryActionResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  const idRaw = formData.get("id")
  const id = typeof idRaw === "string" && idRaw.trim() !== "" ? idRaw.trim() : null

  const kindRaw = formData.get("kind")
  if (kindRaw !== "character" && kindRaw !== "setting") {
    return { ok: false, code: "INVALID" }
  }
  const kind: LibraryKind = kindRaw

  const nameRaw = formData.get("name")
  const name = typeof nameRaw === "string" ? nameRaw.trim() : ""
  if (name.length < 1 || name.length > 120) {
    return { ok: false, code: "INVALID" }
  }

  const descRaw = formData.get("description")
  const description = typeof descRaw === "string" ? descRaw.trim() : ""
  if (description.length < 1 || description.length > 2000) {
    return { ok: false, code: "INVALID" }
  }

  const imageEntry = formData.get("image")
  const hasImageFile = imageEntry instanceof File && imageEntry.size > 0
  const removeImageRaw = formData.get("removeImage")
  const removeImage = removeImageRaw === "true" || removeImageRaw === "1"

  if (id) {
    const existing = await prisma.studioLibraryItem.findFirst({
      where: { id, userId: user.id },
    })
    if (!existing) {
      return { ok: false, code: "NOT_FOUND" }
    }

    let imageAssetId = existing.imageAssetId
    let oldAssetToDelete: string | null = null

    if (hasImageFile) {
      const buffer = new Uint8Array(await imageEntry.arrayBuffer())
      const saved = await saveImageAsset(user.id, buffer)
      if (!saved.ok) {
        return { ok: false, code: saved.code }
      }
      imageAssetId = saved.assetId
      if (existing.imageAssetId) {
        oldAssetToDelete = existing.imageAssetId
      }
    } else if (removeImage) {
      imageAssetId = null
      if (existing.imageAssetId) {
        oldAssetToDelete = existing.imageAssetId
      }
    }

    await prisma.studioLibraryItem.update({
      where: { id: existing.id },
      data: {
        name,
        description,
        imageAssetId,
      },
    })

    if (oldAssetToDelete) {
      await deleteAssetFileAndRecord(user.id, oldAssetToDelete)
    }

    revalidatePath("/youtube/library")
    return { ok: true }
  }

  // Create new item
  const baseSlug = slugifyLibraryName(name)
  const existingItems = await prisma.studioLibraryItem.findMany({
    where: {
      userId: user.id,
      kind,
      slug: { startsWith: baseSlug },
    },
    select: { slug: true },
  })

  const usedSlugs = new Set(existingItems.map((item) => item.slug))
  let finalSlug = baseSlug
  if (usedSlugs.has(finalSlug)) {
    let counter = 2
    while (usedSlugs.has(`${baseSlug}-${counter}`)) {
      counter++
    }
    finalSlug = `${baseSlug}-${counter}`
  }

  let imageAssetId: string | null = null
  if (hasImageFile) {
    const buffer = new Uint8Array(await imageEntry.arrayBuffer())
    const saved = await saveImageAsset(user.id, buffer)
    if (!saved.ok) {
      return { ok: false, code: saved.code }
    }
    imageAssetId = saved.assetId
  }

  await prisma.studioLibraryItem.create({
    data: {
      userId: user.id,
      kind,
      slug: finalSlug,
      name,
      description,
      imageAssetId,
    },
  })

  revalidatePath("/youtube/library")
  return { ok: true }
}

export async function deleteLibraryItem(
  id: string
): Promise<LibraryActionResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  if (!id || typeof id !== "string" || id.trim() === "") {
    return { ok: false, code: "INVALID" }
  }

  const cleanId = id.trim()
  const item = await prisma.studioLibraryItem.findFirst({
    where: { id: cleanId, userId: user.id },
  })
  if (!item) {
    return { ok: false, code: "NOT_FOUND" }
  }

  const inUseCount = await prisma.studioScene.count({
    where: {
      video: { userId: user.id },
      OR: [{ characterIds: { has: cleanId } }, { settingId: cleanId }],
    },
  })

  if (inUseCount > 0) {
    return { ok: false, code: "IN_USE" }
  }

  await prisma.studioLibraryItem.delete({
    where: { id: item.id },
  })

  if (item.imageAssetId) {
    await deleteAssetFileAndRecord(user.id, item.imageAssetId)
  }

  revalidatePath("/youtube/library")
  return { ok: true }
}
