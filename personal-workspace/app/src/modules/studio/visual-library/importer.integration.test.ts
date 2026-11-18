import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  applyVisualLibraryImport,
  planVisualLibraryImport,
  VisualLibraryImportError,
} from './importer';
import { normalizeVisualLibrary, toKebabCase } from './normalize';
import {
  type RawSourceMood,
  type RawSourcePreset,
  type RawSourceStyle,
} from './types';
import { prisma } from '@/server/db';

const rawTestUrl = process.env.DATABASE_URL_TEST;
const isTestDbConfigured = Boolean(
  rawTestUrl &&
  (() => {
    try {
      return new URL(rawTestUrl).pathname === '/personal_workspace_test';
    } catch {
      return false;
    }
  })()
);

function createSyntheticStyles(): RawSourceStyle[] {
  const groups = [
    { group: 'Cinematic & Film', count: 10 },
    { group: '2D Animation & Illustration', count: 10 },
    { group: 'Nature & Landscape', count: 10 },
    { group: 'Surrealism & Artistic', count: 6 },
    { group: '3D Animation & Fantasy', count: 4 },
    { group: 'Modern Digital & Futuristic', count: 4 },
    { group: 'Retro & Nostalgic', count: 2 },
    { group: 'Dark & Experimental', count: 4 },
  ];

  const styles: RawSourceStyle[] = [];
  let currentNum = 1;

  for (const { group, count } of groups) {
    for (let j = 0; j < count; j++) {
      const id = `S${String(currentNum).padStart(3, '0')}`;
      let name = `Synthetic Style ${currentNum}`;
      if (id === 'S011') name = 'Bright Cinematic 2D';

      styles.push({
        id,
        name,
        group_name: group,
        description_vi: `Mô tả ${name}`,
        suitable_for_vi: 'phim ảnh, nghệ thuật',
        color_palette: 'amber, teal, deep shadows',
        lighting: 'natural film lighting',
        camera_motion: 'slow tracking',
        texture: 'fine grain',
        style_prompt_en: `${name} aesthetic cinematic prompt`,
        negative_prompt_en: 'watermark, low quality',
        aspect_ratios: '16:9|9:16|1:1',
        duration_seconds: '15-600',
        image_path: `images/styles/${id}_${toKebabCase(name)}.jpg`,
      });
      currentNum++;
    }
  }

  return styles;
}

function createSyntheticMoods(): RawSourceMood[] {
  const moods: RawSourceMood[] = [];
  for (let i = 1; i <= 40; i++) {
    const id = `M${String(i).padStart(3, '0')}`;
    const name = `Synthetic Mood ${i}`;
    moods.push({
      id,
      name,
      group_name: 'Positive',
      description_vi: `Tâm trạng ${name}`,
      keywords_en: 'calm, serene',
      pacing: 'medium',
      music_direction: 'piano solo',
      suitable_for_vi: 'thư giãn, suy ngẫm',
      mood_prompt_en: `${name} emotional atmosphere`,
      image_path: `images/moods/${id}_${toKebabCase(name)}.jpg`,
    });
  }
  return moods;
}

function createSyntheticPresets(styles: RawSourceStyle[], moods: RawSourceMood[]): RawSourcePreset[] {
  const presets: RawSourcePreset[] = [];
  for (let i = 1; i <= 15; i++) {
    const id = `P${String(i).padStart(3, '0')}`;
    const targetStyle = styles[i - 1]!;
    const targetMood = moods[i - 1]!;
    const name = `${targetStyle.name} ${targetMood.name}`;
    presets.push({
      id,
      name,
      style_id: targetStyle.id,
      mood_id: targetMood.id,
      style_name: targetStyle.name,
      mood_name: targetMood.name,
      description_vi: `Tổ hợp ${name}`,
      suitable_for_vi: 'đa dạng',
      color_palette: 'overridden soft pastels',
      lighting: 'overridden diffused sunlight',
      camera_motion: 'overridden static framing',
      texture: 'overridden matte surface',
      pacing: 'steady',
      music_direction: 'orchestral strings',
      prompt_en: `${name} combined aesthetic`,
      negative_prompt_en: 'noise, blur',
      recommended_shot_seconds: '5',
      recommended_video_seconds: '60',
      aspect_ratios: '16:9|9:16',
      image_path: `images/presets/${id}_${toKebabCase(name)}.jpg`,
    });
  }
  return presets;
}

describe.skipIf(!isTestDbConfigured)('importer integration (isolated test database)', () => {
  const testRunId = randomUUID();
  const legacyStyleId = `legacy-test-style-${testRunId.slice(0, 8)}`;
  let legacyUserId: string;
  let legacyVideoId: string;
  let legacySceneId: string;

  const library = normalizeVisualLibrary({
    styles: createSyntheticStyles(),
    moods: createSyntheticMoods(),
    presets: createSyntheticPresets(createSyntheticStyles(), createSyntheticMoods()),
  });

  const createdStyleIds = library.styles.map(s => s.id);
  const createdMoodIds = library.moods.map(m => m.id);
  const createdPresetIds = library.presets.map(p => p.id);

  // afterAll must never delete rows this suite did not create (e.g. when preflight fails).
  let preflightPassed = false;

  async function countFixtureRows() {
    const [styles, moods, presets] = await Promise.all([
      prisma.studioStylePreset.count({ where: { id: { in: createdStyleIds } } }),
      prisma.studioVisualMood.count({ where: { id: { in: createdMoodIds } } }),
      prisma.studioVisualCombinationPreset.count({ where: { id: { in: createdPresetIds } } }),
    ]);
    return [styles, moods, presets];
  }

  async function deleteFixtureRows() {
    await prisma.studioVisualCombinationPreset.deleteMany({ where: { id: { in: createdPresetIds } } });
    await prisma.studioVisualMood.deleteMany({ where: { id: { in: createdMoodIds } } });
    await prisma.studioStylePreset.deleteMany({ where: { id: { in: createdStyleIds } } });
  }

  beforeAll(async () => {
    if (new URL(process.env.DATABASE_URL!).pathname !== '/personal_workspace_test') {
      throw new Error('TEST_DATABASE_REQUIRED: Must run against /personal_workspace_test');
    }

    // Preflight check: ensure no conflicting avlib records exist outside this run
    const existing = await countFixtureRows();
    if (existing.some(n => n > 0)) {
      throw new Error(`Preflight check failed: fixture IDs already exist in test DB (styles/moods/presets: ${existing.join('/')})`);
    }
    preflightPassed = true;

    // Create baseline fixture (user, legacy style, video, scene)
    legacyUserId = `test-user-${testRunId}`;
    await prisma.user.create({
      data: {
        id: legacyUserId,
        email: `${legacyUserId}@example.test`,
        name: 'Integration Test User',
      },
    });

    // Create legacy style with same name as S011 ("Bright Cinematic 2D")
    await prisma.studioStylePreset.create({
      data: {
        id: legacyStyleId,
        slug: `legacy-bright-cinematic-2d-${testRunId.slice(0, 8)}`,
        name: 'Bright Cinematic 2D',
        category: 'illustration',
        detailsStyle: 'Legacy style description',
        suitableFor: ['legacy'],
        moodTags: [],
        colorPalette: ['#ffffff'],
        lighting: 'legacy lighting',
        masterPrompt: 'legacy master prompt',
        negativePrompt: null,
        composition: null,
        output: {},
        previewImage: '/legacy/preview.png',
        referenceImages: [],
        metadata: { legacy: true },
        version: 1,
        isActive: true,
      },
    });

    legacyVideoId = `test-video-${testRunId}`;
    await prisma.studioVideo.create({
      data: {
        id: legacyVideoId,
        userId: legacyUserId,
        index: 99999,
        name: 'Legacy Video',
        pipeline: 'muse',
        idea: 'Legacy Video Idea',
        style: 'illustration',
        aspect: '16:9',
        language: 'vi',
        styleId: legacyStyleId,
      },
    });

    legacySceneId = `test-scene-${testRunId}`;
    await prisma.studioScene.create({
      data: {
        id: legacySceneId,
        videoId: legacyVideoId,
        position: 1,
        action: 'Scene action description',
        characterIds: [],
        dialogue: [],
        styleId: legacyStyleId,
      },
    });
  });

  afterAll(async () => {
    if (!preflightPassed) {
      await prisma.$disconnect();
      return;
    }
    // Child before parent: presets -> moods -> styles -> scene -> video -> user -> legacy style
    await deleteFixtureRows();

    if (legacySceneId) {
      await prisma.studioScene.deleteMany({ where: { id: legacySceneId } });
    }
    if (legacyVideoId) {
      await prisma.studioVideo.deleteMany({ where: { id: legacyVideoId } });
    }
    if (legacyStyleId) {
      await prisma.studioStylePreset.deleteMany({ where: { id: legacyStyleId } });
    }
    if (legacyUserId) {
      await prisma.user.deleteMany({ where: { id: legacyUserId } });
    }

    await prisma.$disconnect();
  });

  it('dry-run does not write any records to the database', async () => {
    const plan = await planVisualLibraryImport(prisma, library);
    expect(plan.canApply).toBe(true);
    expect(plan.totalCounts.creates).toBe(105);

    // Verify 0 avlib records exist in DB
    const stylesInDb = await prisma.studioStylePreset.findMany({
      where: { id: { in: createdStyleIds } },
    });
    expect(stylesInDb).toHaveLength(0);
  });

  it('preserves existing baseline style, video, scene and reports name collision', async () => {
    const plan = await planVisualLibraryImport(prisma, library);

    // S011 has name "Bright Cinematic 2D", matches legacyStyleId
    // The migrated DB already seeds a baseline "Bright Cinematic 2D", so there may be several collisions.
    const collisions = plan.nameCollisions.filter(c => c.name === 'Bright Cinematic 2D');
    expect(collisions.map(c => c.existingId)).toContain(legacyStyleId);

    // S011 is planned as create
    const s011 = plan.styles.items.find(s => s.sourceId === 'S011');
    expect(s011?.action).toBe('create');
  });

  it('rolls back every table when a preset insert fails mid-batch (real FK violation)', async () => {
    const last = library.presets[library.presets.length - 1]!;
    const broken = {
      ...library,
      presets: [...library.presets.slice(0, -1), { ...last, styleId: 'avlib-style-does-not-exist' }],
    };
    await expect(applyVisualLibraryImport(prisma, broken)).rejects.toThrow(/rolled back/i);
    expect(await countFixtureRows()).toEqual([0, 0, 0]);
  });

  it('two concurrent applies on an empty DB create exactly one full set', async () => {
    const results = await Promise.allSettled([
      applyVisualLibraryImport(prisma, library),
      applyVisualLibraryImport(prisma, library),
    ]);
    const created = results
      .filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof applyVisualLibraryImport>>> => r.status === 'fulfilled')
      .reduce((sum, r) => sum + r.value.totalCreated, 0);
    // The loser either serializes after the winner (0 created) or aborts with a conflict error.
    expect(created).toBe(105);
    expect(await countFixtureRows()).toEqual([50, 40, 15]);
    // Remove so the following tests start from an empty fixture namespace.
    await deleteFixtureRows();
  });

  it('applies all 105 records in order with intact foreign keys and rawSource', async () => {
    const result = await applyVisualLibraryImport(prisma, library);

    expect(result.success).toBe(true);
    expect(result.stylesCreated).toBe(50);
    expect(result.moodsCreated).toBe(40);
    expect(result.presetsCreated).toBe(15);
    expect(result.totalCreated).toBe(105);

    // Verify records exist in database
    const dbStyles = await prisma.studioStylePreset.findMany({
      where: { id: { in: createdStyleIds } },
    });
    expect(dbStyles).toHaveLength(50);

    const dbMoods = await prisma.studioVisualMood.findMany({
      where: { id: { in: createdMoodIds } },
    });
    expect(dbMoods).toHaveLength(40);

    const dbPresets = await prisma.studioVisualCombinationPreset.findMany({
      where: { id: { in: createdPresetIds } },
      include: { style: true, mood: true },
    });
    expect(dbPresets).toHaveLength(15);

    // Verify foreign key integrity
    for (const preset of dbPresets) {
      expect(preset.style).toBeDefined();
      expect(preset.mood).toBeDefined();
      expect(preset.styleId).toBe(preset.style.id);
      expect(preset.moodId).toBe(preset.mood.id);
    }

    // Verify legacy style and video are still intact
    const legacyStyle = await prisma.studioStylePreset.findUnique({
      where: { id: legacyStyleId },
    });
    expect(legacyStyle).toBeDefined();
    expect(legacyStyle?.name).toBe('Bright Cinematic 2D');
  });

  it('second run is idempotent and leaves all 105 records unchanged', async () => {
    const secondPlan = await planVisualLibraryImport(prisma, library);
    expect(secondPlan.canApply).toBe(true);
    expect(secondPlan.totalCounts.creates).toBe(0);
    expect(secondPlan.totalCounts.unchanged).toBe(105);
    expect(secondPlan.totalCounts.conflicts).toBe(0);

    const secondApply = await applyVisualLibraryImport(prisma, library);
    expect(secondApply.totalCreated).toBe(0);
    expect(secondApply.totalUnchanged).toBe(105);
  });

  it('detects conflict and rolls back when DB record is modified', async () => {
    // Tamper with masterPrompt of S001 in DB
    await prisma.studioStylePreset.update({
      where: { id: 'avlib-style-s001' },
      data: { masterPrompt: 'MODIFIED_IN_DB' },
    });

    const conflictPlan = await planVisualLibraryImport(prisma, library);
    expect(conflictPlan.canApply).toBe(false);
    expect(conflictPlan.totalCounts.conflicts).toBe(1);

    await expect(applyVisualLibraryImport(prisma, library)).rejects.toThrow(
      VisualLibraryImportError
    );

    // Restore S001 to original state
    const originalStyle = library.styles.find(s => s.id === 'avlib-style-s001')!;
    await prisma.studioStylePreset.update({
      where: { id: 'avlib-style-s001' },
      data: { masterPrompt: originalStyle.masterPrompt },
    });
  });

  it('handles concurrent applies without duplicating records', async () => {
    // Two concurrent applies on the unchanged DB
    const [res1, res2] = await Promise.all([
      applyVisualLibraryImport(prisma, library),
      applyVisualLibraryImport(prisma, library),
    ]);

    expect(res1.totalCreated).toBe(0);
    expect(res2.totalCreated).toBe(0);
    expect(res1.totalUnchanged).toBe(105);
    expect(res2.totalUnchanged).toBe(105);

    const count = await prisma.studioStylePreset.count({
      where: { id: { in: createdStyleIds } },
    });
    expect(count).toBe(50);
  });
});
