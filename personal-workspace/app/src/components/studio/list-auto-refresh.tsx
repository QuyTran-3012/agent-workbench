"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

// Shared by every poller on the page: several components poll while a job runs,
// and each refresh re-renders the whole server page, so they must not stack up.
let lastRefreshAt = 0

/** Gọi router.refresh() mỗi `ms` khi `active`; gộp các poller trên cùng trang và bỏ qua khi tab ẩn. */
export function useAutoRefresh(active: boolean, ms: number) {
  const router = useRouter()
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => {
      if (document.visibilityState === "hidden") return
      if (Date.now() - lastRefreshAt < ms - 100) return
      lastRefreshAt = Date.now()
      router.refresh()
    }, ms)
    return () => clearInterval(t)
  }, [active, ms, router])
}

/** Tải lại dữ liệu trang mỗi 3 giây khi còn job đang chạy (để danh sách video cập nhật trạng thái). */
export function ListAutoRefresh({ active }: { active: boolean }) {
  useAutoRefresh(active, 3000)
  return null
}
