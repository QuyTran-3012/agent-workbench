# deployment rules

- Deploy only after explicit approval of the release.
- Production needs a separate approval; keep a rollback reference.
- Check that old and new web and worker versions can share the database and process queued payloads during rollout.
- Verify a real request and a worker job after deployment, and test restore when changing backups.
