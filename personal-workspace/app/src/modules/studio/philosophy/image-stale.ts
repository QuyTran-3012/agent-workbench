/** Ảnh AI tạo bằng style khác style hiện tại của cảnh (ảnh tải lên không bao giờ cũ). */
export const isImageStale = (s: { imageAssetId: string | null; imageStyleKey: string | null; styleId: string | null }, videoStyleId: string | null): boolean =>
  Boolean(s.imageAssetId) && s.imageStyleKey !== null && s.imageStyleKey !== (s.styleId ?? videoStyleId ?? "")

