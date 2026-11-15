/** Chạy fn cho mọi phần tử với tối đa `limit` tác vụ cùng lúc; lỗi đầu tiên dừng việc nhận phần tử mới và được ném lại. */
export async function runPool<T>(items: T[], limit: number, fn: (item: T, index: number) => Promise<void>): Promise<void> {
  let next = 0
  let failure: { err: unknown } | null = null
  const worker = async () => {
    while (!failure && next < items.length) {
      const i = next++
      try {
        await fn(items[i], i)
      } catch (err) {
        failure ??= { err }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker))
  if (failure) throw (failure as { err: unknown }).err
}
