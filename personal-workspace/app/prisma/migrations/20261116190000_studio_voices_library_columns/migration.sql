-- ElevenLabs library voices: owner id (to add the voice to the account on first use) and preview URL.
ALTER TABLE "studio_voices" ADD COLUMN "owner_id" TEXT, ADD COLUMN "preview_url" TEXT;
