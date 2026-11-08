import "dotenv/config"
import { auth } from "../src/server/auth"
import { prisma } from "../src/server/db"

try {
  if (process.env.NODE_ENV === "production") throw new Error("LOCAL_SEED_ONLY")
  const password = process.env.SEED_USER_PASSWORD
  if (!password || password.length < 8)
    throw new Error("SEED_PASSWORD_REQUIRED")
  const email = "user@example.test"
  if (
    !(await prisma.user.findUnique({ where: { email }, select: { id: true } }))
  ) {
    await auth.api.signUpEmail({ body: { email, name: "Demo User", password } })
    // Seeding creates no usable session token in the database.
    const user = await prisma.user.findUniqueOrThrow({
      where: { email },
      select: { id: true },
    })
    await prisma.session.deleteMany({ where: { userId: user.id } })
  }
  console.log("Đã chuẩn bị tài khoản user thường cho môi trường local.")
} catch {
  console.error(
    "Không thể seed. Chỉ chạy ở local với SEED_USER_PASSWORD hợp lệ."
  )
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
