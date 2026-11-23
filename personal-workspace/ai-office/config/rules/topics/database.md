# PostgreSQL and Prisma

- Enforce uniqueness in the database and make state transitions conditional on the expected state or version.
- Keep transactions short and perform external calls outside them.
- For hot list queries, bound result size and check query count and execution plans with representative data.
- Budget database connections across all web and worker processes before raising concurrency.
