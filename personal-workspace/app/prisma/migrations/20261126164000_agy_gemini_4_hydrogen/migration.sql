-- Switch agy agent profiles from Gemini 3.8 Flash to Gemini 4 Hydrogen
UPDATE "ai_office_agent_profiles"
SET "model" = 'gemini-4-hydrogen-low'
WHERE "cli" = 'agy' AND "model" = 'gemini-3.8-flash-low';

UPDATE "ai_office_agent_profiles"
SET "model" = 'gemini-4-hydrogen-medium'
WHERE "cli" = 'agy' AND "model" = 'gemini-3.8-flash-medium';

UPDATE "ai_office_agent_profiles"
SET "model" = 'gemini-4-hydrogen-high'
WHERE "cli" = 'agy' AND "model" = 'gemini-3.8-flash-high';
