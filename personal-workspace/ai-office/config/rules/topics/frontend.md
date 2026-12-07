# Frontend

- For data views, handle initial loading, empty data, failure and refresh with existing data.
- When inputs change during a fetch, cancel obsolete requests or ignore their results.
- For a slow screen, measure the affected load or interaction and check request waterfalls, payload size and render cost.
- Use useMemo when profiling shows repeat calculation or child render cost and dependencies usually stay stable.
