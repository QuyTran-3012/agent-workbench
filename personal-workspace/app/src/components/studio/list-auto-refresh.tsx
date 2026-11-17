"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

/** Tải lại dữ liệu trang mỗi 3 giây khi còn job đang chạy (để danh sách video cập nhật trạng thái). */
export function ListAutoRefresh({ active }: { active: boolean }) {
  const router = useRouter()
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => router.refresh(), 3000)
    return () => clearInterval(t)
  }, [active, router])
  return null
}
