# API

- Set an end-to-end timeout and coordinate retries across callers so a slow dependency does not multiply traffic.
- For idempotent writes, test replay after commit and reject reuse of the same key with a different payload.
- After a realtime reconnect, replay missed events or fetch a fresh snapshot before showing state as current.
