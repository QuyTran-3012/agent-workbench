import { startStudioAiWorker } from "../studio-ai"

await startStudioAiWorker({ queueSchema: process.env.TEST_STUDIO_AI_SCHEMA })
