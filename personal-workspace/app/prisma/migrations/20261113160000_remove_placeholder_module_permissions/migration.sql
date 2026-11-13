-- Remove only access flags for menus that have no implemented module yet.
DELETE FROM "user_modules"
WHERE "module" IN ('ai-engineer', 'ai-studio', 'calendar');
