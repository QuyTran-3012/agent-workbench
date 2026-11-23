# Workers

- Recheck lease ownership before writing a terminal result so an expired run cannot overwrite a newer run.
- Resume from a durable checkpoint and make side effects safe to replay after a crash.
- Bound retries and execution time, and handle shutdown before accepting more work.
