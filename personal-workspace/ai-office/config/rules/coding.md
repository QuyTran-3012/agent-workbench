# coding rules

- Smallest change that fully solves the task; follow existing patterns.
- Import files directly, no barrel index files.
- Formatting is defined by `app/.prettierrc` (LF, no semicolons, double quotes, 2-space indent, es5 trailing commas, printWidth 80, Tailwind plugin); do not invent conflicting style rules.
- ESLint (`app/eslint.config.mjs`) enforces Next core-web-vitals and TypeScript lint rules; conventions in `syntax/javascript.md`, `syntax/typescript.md`, and `syntax/react-nextjs.md` that ESLint does not cover are enforced by code review.
- Add or update tests for new logic.
- For retryable writes, preserve one business outcome per request, including when the first response is lost after commit.
- Keep authorization and lifecycle checks at the server boundary, including on retries.
- Read only the topic files relevant to the change (see topics/README.md).
