import { config } from "dotenv"

config({ path: ".env", quiet: true })

// Never fall back to the application's real database during a test run.
process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  "postgresql://test:test@127.0.0.1:1/personal_workspace_test"
process.env.BETTER_AUTH_URL ??= "http://localhost:3010"
