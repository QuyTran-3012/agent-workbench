export function verifyTargetDatabase(databaseUrl: string, expectedDbName: string): void {
  let parsedName = ""
  try {
    const u = new URL(databaseUrl)
    parsedName = u.pathname.replace(/^\//, "")
  } catch (err) {
    throw new Error(`INVALID_DATABASE_URL: Cannot parse connection URL: ${err}`)
  }

  if (parsedName !== expectedDbName) {
    throw new Error(
      `TARGET_DB_MISMATCH: Connection URL points to database '${parsedName}', but expected '${expectedDbName}'. Refusing to proceed.`
    )
  }
}
