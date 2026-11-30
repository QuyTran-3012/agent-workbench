# TypeScript Syntax Rules

- **Applicability:** All `.ts`, `.tsx`, `.mts`, and `.cts` files in `app/`.
- **Owner:** `developer`
- **Source:** `app/eslint.config.mjs`, `app/tsconfig.json`, `app/src/modules/ai-office/policy.ts`, Engineering Studio lessons 19, 39.

## Formatting vs Convention

- **MUST** follow `app/.prettierrc` for formatting. Do not add semicolon or quote overrides that conflict with project Prettier config.

## Rules

1. **`type` vs `interface` — SHOULD**
   Follow the existing module pattern: use `interface` for object shapes/DTOs/props (`PolicyLayer`, `PolicySnapshot`) and `type` for unions, intersections, and aliases (`type RuleFile = "global" | "coding"`).
   - Bad: Mixing `type` and `interface` arbitrarily for identical DTO shapes in the same file
   - Good: `export interface PolicyLayer { ... }` and `export type RuleLayer = "core" | "workflow"`

2. **`unknown` Instead of `any` at Boundaries — MUST**
   Never use `any` for external inputs, JSON payloads, or catch variables. Accept `unknown` and narrow before access.
   - Bad: `function parsePayload(raw: any) { return raw.id }`
   - Good: `function parsePayload(raw: unknown): Payload { ... }`

3. **Narrowing and Type Guards — MUST**
   Use explicit runtime checks (`typeof`, `Array.isArray`, `in`, or user-defined `is` predicates) to narrow `unknown` and union types.
   - Bad: `const obj = input as { layers: unknown[] }; return obj.layers.length`
   - Good: `if (!input || typeof input !== "object") return null; const obj = input as Record<string, unknown>` after guarding, or validate with a schema parser.

4. **Explicit Nullability — MUST**
   Model absent values explicitly with `| null` or `| undefined` and handle both branches before dereferencing. Avoid non-null assertions (`!`) unless an invariant was just proved on the preceding line.
   - Bad: `const user = await findUser(id); return user!.email`
   - Good: `const user = await findUser(id); if (!user) return null; return user.email`

5. **Discriminated Unions — SHOULD**
   Model mutually exclusive outcomes or states as discriminated unions instead of bags of optional flags.
   - Bad: `{ ok: boolean; data?: T; error?: string }`
   - Good: `{ ok: true; data: T } | { ok: false; error: string }`

6. **No Type Assertions to Bypass Runtime Validation — MUST**
   Never cast `req.json()`, `process.env`, form data, or DB JSON columns with `as T` as a substitute for runtime validation. Parse with Zod or explicit field validators at the boundary.
   - Bad: `const body = (await req.json()) as CreateTaskInput`
   - Good: `const parsed = CreateTaskSchema.safeParse(await req.json()); if (!parsed.success) return NextResponse.json(..., { status: 400 })`

7. **Type-Only Imports — SHOULD**
   Use `import type` when importing only types or interfaces so runtime bundles and `server-only` boundaries never pull in unintended modules.
   - Bad: `import { PolicySnapshot } from "./policy"` (when only used in type annotations)
   - Good: `import type { PolicySnapshot } from "./policy"`

8. **Explicit Public Contracts — SHOULD**
   Annotate parameter types and return types on exported module functions, server actions, and API handlers so contract drift fails `npm run typecheck`.
   - Bad: `export async function startTask(input)`
   - Good: `export async function startTask(input: StartTaskInput): Promise<StartTaskResult>`

## Evidence & Verification

- **Automated:** `npm run typecheck` (`tsc --noEmit`) and `npm run lint` (`@typescript-eslint` via `eslint-config-next/typescript`) catch `any` violations and type mismatches.
- **Manual Review:** Unsafe `as` assertions at boundaries, missing runtime validation, and overly broad optional-flag types are verified by code review and boundary unit tests.
