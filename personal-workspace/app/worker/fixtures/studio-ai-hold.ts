import { startStudioAiWorker } from "../studio-ai"

// Child-process fixture: remain inside a claimed handler until killed by the test.
await startStudioAiWorker({ queueSchema: process.env.TEST_STUDIO_AI_SCHEMA, beforeProcessHook: () => new Promise<void>(() => {}) })
