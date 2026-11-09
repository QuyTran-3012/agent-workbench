import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  getEnabledModules: vi.fn(),
  revalidatePath: vi.fn(),
  findManyLibraryItem: vi.fn(),
  findFirstLibraryItem: vi.fn(),
  createLibraryItem: vi.fn(),
  updateLibraryItem: vi.fn(),
  deleteLibraryItem: vi.fn(),
  findManyScene: vi.fn(),
  countScene: vi.fn(),
  saveImageAsset: vi.fn(),
  deleteAssetFileAndRecord: vi.fn(),
}))

vi.mock("@/server/session", () => ({
  getSessionUser: mocks.getSessionUser,
}))

vi.mock("@/modules/access/user-modules", () => ({
  getEnabledModules: mocks.getEnabledModules,
}))

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}))

vi.mock("@/server/db", () => ({
  prisma: {
    studioLibraryItem: {
      findMany: mocks.findManyLibraryItem,
      findFirst: mocks.findFirstLibraryItem,
      create: mocks.createLibraryItem,
      update: mocks.updateLibraryItem,
      delete: mocks.deleteLibraryItem,
    },
    studioScene: {
      findMany: mocks.findManyScene,
      count: mocks.countScene,
    },
  },
}))

vi.mock("./assets", () => ({
  IMAGE_MAX_BYTES: 5 * 1024 * 1024,
  sniffImage: vi.fn(),
  saveImageAsset: mocks.saveImageAsset,
  deleteAssetFileAndRecord: mocks.deleteAssetFileAndRecord,
}))

import { listLibrary, slugifyLibraryName } from "./library"
import { deleteLibraryItem, saveLibraryItem } from "./library-actions"

describe("Task 4: Library & Library Actions", () => {
  const mockUser = {
    id: "user-1",
    name: "Test User",
    email: "user@example.com",
    role: "user",
    banned: false,
    image: null,
  }

  beforeEach(() => {
    vi.resetAllMocks()
    mocks.getSessionUser.mockResolvedValue(mockUser)
    mocks.getEnabledModules.mockResolvedValue(["youtube"])
  })

  describe("slugifyLibraryName", () => {
    it("converts 'Mèo Đen Béo' to 'meo-den-beo'", () => {
      expect(slugifyLibraryName("Mèo Đen Béo")).toBe("meo-den-beo")
    })

    it("handles complex Vietnamese characters with accents", () => {
      expect(slugifyLibraryName("Nguyễn Văn Đạt")).toBe("nguyen-van-dat")
      expect(slugifyLibraryName("Đường Phố Ban Đêm")).toBe("duong-pho-ban-dem")
    })

    it("handles whitespace and non-alphanumeric characters", () => {
      expect(slugifyLibraryName("  Super Hero (V1) & Co.  ")).toBe(
        "super-hero-v1-co"
      )
    })

    it("falls back to 'item' when empty after stripping", () => {
      expect(slugifyLibraryName("???")).toBe("item")
      expect(slugifyLibraryName("")).toBe("item")
    })
  })

  describe("listLibrary", () => {
    it("returns library items with computed usedBy count across distinct video IDs", async () => {
      mocks.findManyLibraryItem.mockResolvedValue([
        {
          id: "char-1",
          kind: "character",
          slug: "meo-den-beo",
          name: "Mèo Đen Béo",
          description: "Mô tả mèo",
          imageAssetId: "asset-1",
          createdAt: new Date("2026-01-01"),
        },
        {
          id: "char-2",
          kind: "character",
          slug: "chuot-nho",
          name: "Chuột Nhỏ",
          description: "Mô tả chuột",
          imageAssetId: null,
          createdAt: new Date("2026-01-02"),
        },
      ])

      // char-1 is in scene of video-1 and scene of video-2 -> usedBy = 2
      // char-2 is in 2 scenes of video-1 -> usedBy = 1
      mocks.findManyScene.mockResolvedValue([
        { videoId: "video-1", characterIds: ["char-1", "char-2"], settingId: null },
        { videoId: "video-1", characterIds: ["char-2"], settingId: null },
        { videoId: "video-2", characterIds: ["char-1"], settingId: null },
      ])

      const list = await listLibrary("user-1", "character")

      expect(list).toHaveLength(2)
      expect(list[0]).toEqual({
        id: "char-1",
        kind: "character",
        slug: "meo-den-beo",
        name: "Mèo Đen Béo",
        description: "Mô tả mèo",
        imageAssetId: "asset-1",
        usedBy: 2,
      })
      expect(list[1]).toEqual({
        id: "char-2",
        kind: "character",
        slug: "chuot-nho",
        name: "Chuột Nhỏ",
        description: "Mô tả chuột",
        imageAssetId: null,
        usedBy: 1,
      })
    })
  })

  describe("saveLibraryItem", () => {
    it("returns FORBIDDEN if user is not authenticated or lacks youtube module", async () => {
      mocks.getSessionUser.mockResolvedValue(null)

      const formData = new FormData()
      formData.set("kind", "character")
      formData.set("name", "Test")
      formData.set("description", "Desc")

      const result = await saveLibraryItem(formData)
      expect(result).toEqual({ ok: false, code: "FORBIDDEN" })
    })

    it("validates fields and returns INVALID on bad input", async () => {
      // Missing name
      const fd1 = new FormData()
      fd1.set("kind", "character")
      fd1.set("name", "   ")
      fd1.set("description", "Desc")
      expect(await saveLibraryItem(fd1)).toEqual({ ok: false, code: "INVALID" })

      // Invalid kind
      const fd2 = new FormData()
      fd2.set("kind", "unknown")
      fd2.set("name", "Name")
      fd2.set("description", "Desc")
      expect(await saveLibraryItem(fd2)).toEqual({ ok: false, code: "INVALID" })

      // Name too long (> 120)
      const fd3 = new FormData()
      fd3.set("kind", "character")
      fd3.set("name", "a".repeat(121))
      fd3.set("description", "Desc")
      expect(await saveLibraryItem(fd3)).toEqual({ ok: false, code: "INVALID" })

      // Description too long (> 2000)
      const fd4 = new FormData()
      fd4.set("kind", "character")
      fd4.set("name", "Name")
      fd4.set("description", "a".repeat(2001))
      expect(await saveLibraryItem(fd4)).toEqual({ ok: false, code: "INVALID" })
    })

    it("returns NOT_FOUND when updating item belonging to another user", async () => {
      mocks.findFirstLibraryItem.mockResolvedValue(null)

      const fd = new FormData()
      fd.set("id", "item-999")
      fd.set("kind", "character")
      fd.set("name", "Updated Name")
      fd.set("description", "Updated Desc")

      const result = await saveLibraryItem(fd)
      expect(result).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(mocks.saveImageAsset).not.toHaveBeenCalled()
    })

    it("creates a new item and auto-resolves slug collision with suffix", async () => {
      mocks.findManyLibraryItem.mockResolvedValue([
        { slug: "meo-den-beo" },
        { slug: "meo-den-beo-2" },
      ])
      mocks.createLibraryItem.mockResolvedValue({ id: "new-item-id" })

      const fd = new FormData()
      fd.set("kind", "character")
      fd.set("name", "Mèo Đen Béo")
      fd.set("description", "Mô tả chú mèo")

      const result = await saveLibraryItem(fd)
      expect(result).toEqual({ ok: true })

      expect(mocks.createLibraryItem).toHaveBeenCalledWith({
        data: {
          userId: "user-1",
          kind: "character",
          slug: "meo-den-beo-3",
          name: "Mèo Đen Béo",
          description: "Mô tả chú mèo",
          imageAssetId: null,
        },
      })
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/youtube/library")
    })

    it("saves image when creating item with valid image file", async () => {
      mocks.findManyLibraryItem.mockResolvedValue([])
      mocks.saveImageAsset.mockResolvedValue({ ok: true, assetId: "asset-100" })
      mocks.createLibraryItem.mockResolvedValue({ id: "new-item-id" })

      const imageFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "pic.png", {
        type: "image/png",
      })

      const fd = new FormData()
      fd.set("kind", "setting")
      fd.set("name", "Căn Phòng Ấm Áp")
      fd.set("description", "Một căn phòng có lò sưởi")
      fd.set("image", imageFile)

      const result = await saveLibraryItem(fd)
      expect(result).toEqual({ ok: true })
      expect(mocks.saveImageAsset).toHaveBeenCalled()
      expect(mocks.createLibraryItem).toHaveBeenCalledWith({
        data: expect.objectContaining({
          imageAssetId: "asset-100",
        }),
      })
    })

    it("returns error code if image upload fails during creation", async () => {
      mocks.findManyLibraryItem.mockResolvedValue([])
      mocks.saveImageAsset.mockResolvedValue({ ok: false, code: "TOO_LARGE" })

      const bigFile = new File(["dummy"], "big.png", { type: "image/png" })
      const fd = new FormData()
      fd.set("kind", "character")
      fd.set("name", "Super Big")
      fd.set("description", "Desc")
      fd.set("image", bigFile)

      const result = await saveLibraryItem(fd)
      expect(result).toEqual({ ok: false, code: "TOO_LARGE" })
      expect(mocks.createLibraryItem).not.toHaveBeenCalled()
    })

    it("updates existing item, keeping slug unchanged and replacing image", async () => {
      mocks.findFirstLibraryItem.mockResolvedValue({
        id: "item-1",
        userId: "user-1",
        kind: "character",
        slug: "original-slug",
        name: "Old Name",
        description: "Old Desc",
        imageAssetId: "old-asset-id",
      })
      mocks.saveImageAsset.mockResolvedValue({ ok: true, assetId: "new-asset-id" })
      mocks.updateLibraryItem.mockResolvedValue({ id: "item-1" })

      const newImage = new File(["fake png"], "new.png", { type: "image/png" })
      const fd = new FormData()
      fd.set("id", "item-1")
      fd.set("kind", "character")
      fd.set("name", "New Name")
      fd.set("description", "New Desc")
      fd.set("image", newImage)

      const result = await saveLibraryItem(fd)
      expect(result).toEqual({ ok: true })

      expect(mocks.updateLibraryItem).toHaveBeenCalledWith({
        where: { id: "item-1" },
        data: {
          name: "New Name",
          description: "New Desc",
          imageAssetId: "new-asset-id",
        },
      })
      // Old asset deleted
      expect(mocks.deleteAssetFileAndRecord).toHaveBeenCalledWith(
        "user-1",
        "old-asset-id"
      )
    })

    it("removes image when removeImage flag is set", async () => {
      mocks.findFirstLibraryItem.mockResolvedValue({
        id: "item-1",
        userId: "user-1",
        kind: "character",
        slug: "char-slug",
        name: "Name",
        description: "Desc",
        imageAssetId: "old-asset-id",
      })
      mocks.updateLibraryItem.mockResolvedValue({ id: "item-1" })

      const fd = new FormData()
      fd.set("id", "item-1")
      fd.set("kind", "character")
      fd.set("name", "Name")
      fd.set("description", "Desc")
      fd.set("removeImage", "true")

      const result = await saveLibraryItem(fd)
      expect(result).toEqual({ ok: true })

      expect(mocks.updateLibraryItem).toHaveBeenCalledWith({
        where: { id: "item-1" },
        data: {
          name: "Name",
          description: "Desc",
          imageAssetId: null,
        },
      })
      expect(mocks.deleteAssetFileAndRecord).toHaveBeenCalledWith(
        "user-1",
        "old-asset-id"
      )
    })
  })

  describe("deleteLibraryItem", () => {
    it("returns FORBIDDEN when user lacks permission", async () => {
      mocks.getSessionUser.mockResolvedValue(null)
      const result = await deleteLibraryItem("item-1")
      expect(result).toEqual({ ok: false, code: "FORBIDDEN" })
    })

    it("returns INVALID when id is empty or invalid", async () => {
      const result = await deleteLibraryItem("")
      expect(result).toEqual({ ok: false, code: "INVALID" })
    })

    it("returns NOT_FOUND when item does not exist or belongs to another user", async () => {
      mocks.findFirstLibraryItem.mockResolvedValue(null)
      const result = await deleteLibraryItem("item-not-found")
      expect(result).toEqual({ ok: false, code: "NOT_FOUND" })
    })

    it("returns IN_USE when item is used in scenes and does not delete", async () => {
      mocks.findFirstLibraryItem.mockResolvedValue({
        id: "item-1",
        userId: "user-1",
        imageAssetId: "asset-1",
      })
      mocks.countScene.mockResolvedValue(1)

      const result = await deleteLibraryItem("item-1")
      expect(result).toEqual({ ok: false, code: "IN_USE" })
      expect(mocks.deleteLibraryItem).not.toHaveBeenCalled()
      expect(mocks.deleteAssetFileAndRecord).not.toHaveBeenCalled()
    })

    it("deletes item and cleans up attached asset when usedBy is 0", async () => {
      mocks.findFirstLibraryItem.mockResolvedValue({
        id: "item-1",
        userId: "user-1",
        imageAssetId: "asset-1",
      })
      mocks.countScene.mockResolvedValue(0)
      mocks.deleteLibraryItem.mockResolvedValue({ id: "item-1" })

      const result = await deleteLibraryItem("item-1")
      expect(result).toEqual({ ok: true })

      expect(mocks.deleteLibraryItem).toHaveBeenCalledWith({
        where: { id: "item-1" },
      })
      expect(mocks.deleteAssetFileAndRecord).toHaveBeenCalledWith(
        "user-1",
        "asset-1"
      )
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/youtube/library")
    })
  })
})
