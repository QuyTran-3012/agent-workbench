import "dotenv/config"
import { prisma } from "../src/server/db"
import { promoteToAdmin } from "../src/modules/access/promote"

const messages = {
  OK: "Đã cấp quyền admin cho tài khoản đã đăng ký.",
  NOT_FOUND: "Không tìm thấy tài khoản. Hãy đăng ký trước.",
  ADMIN_EXISTS: "Đã có admin; không thể tạo thêm hoặc thay thế admin.",
}

try {
  const email = process.argv[2]
  if (!email) {
    console.error("Cách dùng: npm run admin:promote -- <email>")
    process.exitCode = 1
  } else {
    const result = await promoteToAdmin(prisma, email)
    console.log(messages[result])
    process.exitCode = result === "OK" ? 0 : 1
  }
} catch {
  console.error(
    "Không thể cấp quyền admin. Kiểm tra kết nối database và migration."
  )
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
