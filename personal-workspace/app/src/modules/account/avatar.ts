// Client resizes to 256px, so a valid avatar stays well under this size.
export const AVATAR_MAX_LENGTH = 300_000
export const AVATAR_SIZE = 256

const DATA_URL = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/

/** null clears the avatar; otherwise only small inline raster images are accepted. */
export function isValidAvatar(value: unknown): value is string | null {
  if (value === null) return true
  return (
    typeof value === "string" &&
    value.length <= AVATAR_MAX_LENGTH &&
    DATA_URL.test(value)
  )
}
