"use server"

import { revalidatePath } from "next/cache"
import { issueApiToken, revokeApiToken } from "./api-tokens"

export async function createTasksTokenAction(input: unknown) {
  const result = await issueApiToken(input)
  if (result.ok) revalidatePath("/settings/api-tokens")
  return result
}

export async function revokeTasksTokenAction(id: string) {
  const result = await revokeApiToken(id)
  if (result.ok) revalidatePath("/settings/api-tokens")
  return result
}
