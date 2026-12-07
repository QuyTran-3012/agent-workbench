# React & Next.js Syntax Rules

- **Applicability:** All `.tsx`, `.jsx`, `app/src/app/**`, and `app/src/components/**` files.
- **Owner:** `developer`
- **Source:** `personal-workspace/.claude/skills/vercel-react-best-practices/SKILL.md`, `personal-workspace/memory.md`, Engineering Studio lessons 7, 9, 18.

## Rules

1. **Function Components & Naming — MUST**
   Write function components only. Use `PascalCase` for components, `use*` for custom hooks, and `handle*` (internal) / `on*` (prop) for event handlers. Never define a component inside another component.
   - Bad: `function Parent() { function Child() { return <div /> }; return <Child /> }`
   - Good: `function Child() { return <div /> }` at module scope, rendered by `Parent`.

2. **Server vs Client Component Boundaries — MUST**
   Keep pages and data-fetching components as Server Components by default; add `"use client"` only for interactive leaves. Never import server-only modules (`pg`, `node:fs`, `node:dns`, `@/server/db`) into `"use client"` files, and never call `"use client"` exports from a Server Component. Pass only minimal, JSON-serializable props across the boundary.
   - Bad: `"use client"` file importing `@/modules/api-keys/testing` (which imports `node:dns/promises`)
   - Good: Split pure metadata (`registry.ts`) from server logic (`testing.ts`) and pass serialized DTOs to the Client Component.

3. **Hooks Order and Rules — MUST**
   Call React Hooks (`useState`, `useEffect`, `useRef`, `useTransition`) unconditionally at the top level of components or custom hooks. React Hooks are synchronization/state primitives, not class lifecycle hooks.
   - Bad: `if (open) { useEffect(...) }`
   - Good: Call `useEffect` at top level and guard inside: `useEffect(() => { if (!open) return; ... }, [open])`.

4. **Derived State & Functional Updates — MUST**
   Compute derived values during render instead of syncing them with `useEffect` + `setState`. Use functional updates `setState((prev) => ...)` when the next state depends on the previous state.
   - Bad: `useEffect(() => { setFullName(first + " " + last) }, [first, last])`
   - Good: `const fullName = `${first} ${last}``

5. **Effects, Cleanup, and Async Races — MUST**
   Move user-triggered logic into event handlers, not `useEffect`. When an effect must perform async work or subscribe to events, use primitive dependencies and cancel stale requests (`AbortController` or an `ignore` boolean) in the cleanup function so out-of-order responses cannot overwrite newer state.
   - Bad: `useEffect(() => { fetch(url).then(r => r.json()).then(setData) }, [url])`
   - Good: `useEffect(() => { const ac = new AbortController(); fetch(url, { signal: ac.signal }).then(...).catch((e) => { if (!ac.signal.aborted) setError(e) }); return () => ac.abort() }, [url])`

6. **Stable Keys & Conditional Rendering — MUST**
   Use stable unique IDs for `key` in lists (never array index for dynamic/filtered/reordered lists). Use ternary (`cond ? <A /> : null`) instead of `count && <A />` to avoid rendering `0`.
   - Bad: `{items.map((item, i) => <Row key={i} item={item} />)}` or `{items.length && <List />}`
   - Good: `{items.map((item) => <Row key={item.id} item={item} />)}` and `{items.length > 0 ? <List /> : null}`

7. **Fetching, Suspense, and Restraint — SHOULD**
   Parallelize independent server fetches (`Promise.all`), use `<Suspense>` / `error.tsx` boundaries for streaming and failure recovery, and prefer `useTransition` for pending UI. Do not add external state libraries or speculative `useMemo`/`useCallback` without profiling evidence.
   - Bad: Adding Zustand/Redux or wrapping every primitive expression in `useMemo`
   - Good: Server props + local `useState`/`useTransition`, adding `useMemo` only when profiling shows repeated expensive work.

## Evidence & Verification

- **Automated:** `npm run lint` (`react-hooks/rules-of-hooks`, `react-hooks/exhaustive-deps`) and `npm run build` (Turbopack catches server module imports in client bundles).
- **Manual Review:** Async race cleanup, derived-state-in-effect, serialized RSC props, and unnecessary memoization/state libraries are verified by code review and component/Playwright tests.
