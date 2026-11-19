# global rules

- Work only inside the task worktree; never touch protected branches.
- Never open, read, list, edit, copy or print any `.env*` file, and never use `printenv`/`env`/`set` to dump environment variables. If a task needs a variable's value, stop and report a blocker.
- Never read, print or store secrets or tokens.
- Before any step that reads or changes database data or schema (migrations, seeds, SQL, `prisma migrate`/`db push`, deletes), dump the database first and record the dump path in the handoff. Never run reset, drop or accept-data-loss commands. If you cannot dump, stop and report a blocker.
- Write handoff artifacts with their sha256; do not claim checks you did not run.
- Stay within the task scope; report blockers instead of guessing.
