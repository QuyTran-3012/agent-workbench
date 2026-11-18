import { describe, expect, it, vi } from 'vitest';
import type {
  Prisma,
  StudioStylePreset,
  StudioVisualCombinationPreset,
  StudioVisualMood,
} from '@/generated/prisma/client';
import {
  applyVisualLibraryImport,
  planVisualLibraryImport,
  VisualLibraryImportError,
  type VisualLibraryDb,
} from './importer';
import { normalizeVisualLibrary, toKebabCase } from './normalize';
import {
  type RawSourceMood,
  type RawSourcePreset,
  type RawSourceStyle,
} from './types';

function createSyntheticStyles(): RawSourceStyle[] {
  const groups: Array<{ group: string; count: number }> = [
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
      if (id === 'S001') name = 'Cinematic Realism';
      if (id === 'S003') name = 'Dreamy Pastel Cinematic';
      if (id === 'S011') name = 'Bright Cinematic 2D';

      styles.push({
        id,
        name,
        group_name: group,
        description_vi: `Mô tả cho ${name}`,
        suitable_for_vi: 'kể chuyện, điện ảnh, cảm xúc',
        color_palette: 'warm amber, deep teal shadows',
        lighting: 'naturalistic film lighting',
        camera_motion: 'slow dolly, tracking shot',
        texture: 'subtle film grain',
        style_prompt_en: `${name} aesthetic, warm lighting, cohesive composition`,
        negative_prompt_en: 'watermark, low quality, distortion',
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
  const moodNames = [
    'Peaceful', 'Hopeful', 'Joyful', 'Serene', 'Inspiring', 'Uplifting', 'Gentle', 'Warm',
    'Romantic', 'Melancholic', 'Nostalgic', 'Lonely', 'Longing', 'Somber', 'Bittersweet', 'Introspective',
    'Philosophical', 'Contemplative', 'Solitary', 'Zen', 'Reflective', 'Quiet', 'Mysterious', 'Dreamy',
    'Ethereal', 'Enigmatic', 'Surreal', 'Mystical', 'Haunting', 'Dramatic', 'Tense', 'Epic',
    'Heroic', 'Adventurous', 'Energetic', 'Dynamic', 'Futuristic', 'Cybernetic', 'Chaotic', 'Hypnotic',
  ];

  for (let i = 1; i <= 40; i++) {
    const id = `M${String(i).padStart(3, '0')}`;
    const name = moodNames[i - 1] ?? `Mood ${i}`;
    moods.push({
      id,
      name,
      group_name: i <= 10 ? 'Positive' : i <= 20 ? 'Emotional' : i <= 30 ? 'Contemplative' : 'Dramatic & Adventure',
      description_vi: `Tâm trạng ${name}`,
      keywords_en: 'calm, emotional, steady',
      pacing: 'slow, steady',
      music_direction: 'ambient acoustic piano',
      suitable_for_vi: 'suy ngẫm, chữa lành, động lực',
      mood_prompt_en: `${name} emotional tone, steady rhythm`,
      image_path: `images/moods/${id}_${toKebabCase(name)}.jpg`,
    });
  }

  return moods;
}

function createSyntheticPresets(styles: RawSourceStyle[], moods: RawSourceMood[]): RawSourcePreset[] {
  const presets: RawSourcePreset[] = [];

  for (let i = 1; i <= 15; i++) {
    const id = `P${String(i).padStart(3, '0')}`;
    const targetStyle = styles[(i * 3) % styles.length]!;
    const targetMood = moods[(i * 2) % moods.length]!;
    const name = `${targetStyle.name} ${targetMood.name}`;

    presets.push({
      id,
      name,
      style_id: targetStyle.id,
      mood_id: targetMood.id,
      style_name: targetStyle.name,
      mood_name: targetMood.name,
      description_vi: `Kết hợp ${targetStyle.name} với ${targetMood.name}`,
      suitable_for_vi: 'tình cảm, chữa lành, chiều sâu',
      color_palette: 'overridden palette description: soft blush, cream and teal',
      lighting: 'overridden diffused dawn light',
      camera_motion: 'overridden gentle slow pan',
      texture: 'overridden soft matte bloom',
      pacing: 'flowing slow tempo',
      music_direction: 'solo acoustic cello',
      prompt_en: `${name} visual aesthetic, master combined prompt`,
      negative_prompt_en: 'watermark, low quality, text',
      recommended_shot_seconds: '5-10',
      recommended_video_seconds: '30-600',
      aspect_ratios: '9:16|16:9',
      image_path: `images/presets/${id}_${toKebabCase(name)}.jpg`,
    });
  }

  return presets;
}

function getNormalizedDataset() {
  const rawStyles = createSyntheticStyles();
  const rawMoods = createSyntheticMoods();
  const rawPresets = createSyntheticPresets(rawStyles, rawMoods);
  return normalizeVisualLibrary({ styles: rawStyles, moods: rawMoods, presets: rawPresets });
}

class InMemoryMockDb implements VisualLibraryDb {
  public styles: StudioStylePreset[] = [];
  public moods: StudioVisualMood[] = [];
  public presets: StudioVisualCombinationPreset[] = [];

  public studioStylePreset = {
    findMany: vi.fn(async () => [...this.styles]),
    create: vi.fn(async ({ data }: { data: Prisma.StudioStylePresetCreateInput }) => {
      const record = {
        ...data,
        composition: data.composition ?? null,
        negativePrompt: data.negativePrompt ?? null,
        lighting: data.lighting ?? null,
        version: data.version ?? 1,
        isActive: data.isActive ?? true,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as StudioStylePreset;
      this.styles.push(record);
      return record;
    }),
  };

  public studioVisualMood = {
    findMany: vi.fn(async () => [...this.moods]),
    create: vi.fn(async ({ data }: { data: Prisma.StudioVisualMoodCreateInput }) => {
      const record = {
        ...data,
        version: data.version ?? 1,
        isActive: data.isActive ?? true,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as StudioVisualMood;
      this.moods.push(record);
      return record;
    }),
  };

  public studioVisualCombinationPreset = {
    findMany: vi.fn(async () => [...this.presets]),
    create: vi.fn(async ({ data }: { data: Prisma.StudioVisualCombinationPresetCreateInput }) => {
      const styleId = (data.style?.connect as { id: string })?.id ?? '';
      const moodId = (data.mood?.connect as { id: string })?.id ?? '';
      const record = {
        ...data,
        styleId,
        moodId,
        negativePromptEn: data.negativePromptEn ?? null,
        version: data.version ?? 1,
        isActive: data.isActive ?? true,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as StudioVisualCombinationPreset;
      this.presets.push(record);
      return record;
    }),
  };

  // Snapshot/restore emulates rollback so tests assert state, not just the error message.
  public $transaction = vi.fn(async (fn: (tx: VisualLibraryDb) => Promise<unknown>) => {
    const snapshot = [[...this.styles], [...this.moods], [...this.presets]] as const;
    try {
      return await fn(this);
    } catch (err) {
      [this.styles, this.moods, this.presets] = [[...snapshot[0]], [...snapshot[1]], [...snapshot[2]]];
      throw err;
    }
  });
}

describe('importer unit tests', () => {
  it('plans create for all 105 entities on an empty database', async () => {
    const library = getNormalizedDataset();
    const db = new InMemoryMockDb();

    const plan = await planVisualLibraryImport(db, library);

    expect(plan.canApply).toBe(true);
    expect(plan.totalCounts).toEqual({
      styles: 50,
      moods: 40,
      presets: 15,
      total: 105,
      creates: 105,
      unchanged: 0,
      conflicts: 0,
    });
    expect(plan.nameCollisions).toHaveLength(0);
    expect(plan.styles.createCount).toBe(50);
    expect(plan.moods.createCount).toBe(40);
    expect(plan.presets.createCount).toBe(15);
  });

  it('preserves existing baseline styles and detects name collision without conflict', async () => {
    const library = getNormalizedDataset();
    const db = new InMemoryMockDb();

    // 18 baseline styles in DB
    const baselineStyles: StudioStylePreset[] = Array.from({ length: 18 }, (_, idx) => {
      const num = idx + 1;
      const id = `S${String(num).padStart(2, '0')}`;
      let name = `Baseline Style ${num}`;
      if (id === 'S03') name = 'Bright Cinematic 2D'; // Same name as S011 in library!
      return {
        id,
        slug: toKebabCase(name),
        name,
        category: 'illustration',
        detailsStyle: `Mô tả ${name}`,
        suitableFor: ['phong cảnh'],
        moodTags: [],
        colorPalette: ['#ffffff'],
        lighting: 'natural',
        masterPrompt: `Prompt for ${name}`,
        negativePrompt: null,
        composition: null,
        output: {},
        previewImage: '/previews/old.png',
        referenceImages: [],
        metadata: { source: 'legacy-seed' },
        version: 1,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    });
    db.styles.push(...baselineStyles);

    const plan = await planVisualLibraryImport(db, library);

    expect(plan.canApply).toBe(true);
    expect(plan.totalCounts.creates).toBe(105);
    expect(plan.totalCounts.conflicts).toBe(0);

    // Collision with S03 "Bright Cinematic 2D" reported in nameCollisions
    const collision = plan.nameCollisions.find(c => c.name === 'Bright Cinematic 2D');
    expect(collision).toBeDefined();
    expect(collision?.entityType).toBe('style');
    expect(collision?.existingId).toBe('S03');
    expect(collision?.sourceId).toBe('S011');

    // S011 is planned as 'create'
    const s011Plan = plan.styles.items.find(i => i.sourceId === 'S011');
    expect(s011Plan?.action).toBe('create');
  });

  it('plans unchanged for all 105 entities on a second run', async () => {
    const library = getNormalizedDataset();
    const db = new InMemoryMockDb();

    // First apply
    const applyResult = await applyVisualLibraryImport(db, library);
    expect(applyResult.success).toBe(true);
    expect(applyResult.totalCreated).toBe(105);

    // Second plan run
    const secondPlan = await planVisualLibraryImport(db, library);

    expect(secondPlan.canApply).toBe(true);
    expect(secondPlan.totalCounts.total).toBe(105);
    expect(secondPlan.totalCounts.creates).toBe(0);
    expect(secondPlan.totalCounts.unchanged).toBe(105);
    expect(secondPlan.totalCounts.conflicts).toBe(0);

    // Second apply results in 0 created, 105 unchanged
    const secondApply = await applyVisualLibraryImport(db, library);
    expect(secondApply.totalCreated).toBe(0);
    expect(secondApply.totalUnchanged).toBe(105);
  });

  it('detects conflict when existing style content differs in DB', async () => {
    const library = getNormalizedDataset();
    const db = new InMemoryMockDb();

    await applyVisualLibraryImport(db, library);

    // Tamper with masterPrompt in DB
    const targetStyle = db.styles.find(s => s.id === 'avlib-style-s001')!;
    targetStyle.masterPrompt = 'TAMPERED_MASTER_PROMPT';

    const plan = await planVisualLibraryImport(db, library);

    expect(plan.canApply).toBe(false);
    expect(plan.totalCounts.conflicts).toBe(1);

    const tamperedItem = plan.styles.items.find(i => i.id === 'avlib-style-s001');
    expect(tamperedItem?.action).toBe('conflict');
    expect(tamperedItem?.diffFields).toEqual(['masterPrompt']);
  });

  it('detects conflict when existing mood isActive or version differs', async () => {
    const library = getNormalizedDataset();
    const db = new InMemoryMockDb();

    await applyVisualLibraryImport(db, library);

    const targetMood = db.moods.find(m => m.id === 'avlib-mood-m001')!;
    targetMood.isActive = false;

    const plan = await planVisualLibraryImport(db, library);

    expect(plan.canApply).toBe(false);
    expect(plan.totalCounts.conflicts).toBe(1);

    const tamperedItem = plan.moods.items.find(i => i.id === 'avlib-mood-m001');
    expect(tamperedItem?.action).toBe('conflict');
    expect(tamperedItem?.diffFields).toEqual(['isActive']);
  });

  it('detects conflict when existing preset texture or rawSource differs', async () => {
    const library = getNormalizedDataset();
    const db = new InMemoryMockDb();

    await applyVisualLibraryImport(db, library);

    const targetPreset = db.presets.find(p => p.id === 'avlib-preset-p001')!;
    targetPreset.texture = 'DIFFERENT_TEXTURE';

    const plan = await planVisualLibraryImport(db, library);

    expect(plan.canApply).toBe(false);
    expect(plan.totalCounts.conflicts).toBe(1);

    const tamperedItem = plan.presets.items.find(i => i.id === 'avlib-preset-p001');
    expect(tamperedItem?.action).toBe('conflict');
    expect(tamperedItem?.diffFields).toEqual(['texture']);
  });

  it('detects identity collision when id matches but slug differs', async () => {
    const library = getNormalizedDataset();
    const db = new InMemoryMockDb();

    await applyVisualLibraryImport(db, library);

    const targetStyle = db.styles.find(s => s.id === 'avlib-style-s001')!;
    targetStyle.slug = 'colliding-wrong-slug';

    const plan = await planVisualLibraryImport(db, library);

    expect(plan.canApply).toBe(false);
    const item = plan.styles.items.find(i => i.id === 'avlib-style-s001');
    expect(item?.action).toBe('conflict');
    expect(item?.reason).toContain('Identity collision');
  });

  it('detects identity collision when record has same id but belongs to different sourceKey', async () => {
    const library = getNormalizedDataset();
    const db = new InMemoryMockDb();

    db.styles.push({
      id: 'avlib-style-s001',
      slug: 'avlib-s001-cinematic-realism',
      name: 'Cinematic Realism',
      category: 'cinematic-film',
      detailsStyle: 'test',
      suitableFor: [],
      moodTags: [],
      colorPalette: [],
      lighting: 'natural',
      masterPrompt: 'prompt',
      negativePrompt: null,
      composition: null,
      output: {},
      previewImage: '',
      referenceImages: [],
      metadata: { sourceKey: 'foreign-source', sourceId: 'S001' },
      version: 1,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const plan = await planVisualLibraryImport(db, library);

    expect(plan.canApply).toBe(false);
    const item = plan.styles.items.find(i => i.id === 'avlib-style-s001');
    expect(item?.action).toBe('conflict');
    expect(item?.reason).toContain('Identity collision');
  });

  it('refuses to apply and throws VisualLibraryImportError when plan contains conflict', async () => {
    const library = getNormalizedDataset();
    const db = new InMemoryMockDb();

    await applyVisualLibraryImport(db, library);

    // Tamper with one record
    db.styles[0]!.name = 'Renamed Without Updating Source';

    await expect(applyVisualLibraryImport(db, library)).rejects.toThrow(VisualLibraryImportError);
  });

  it('creates styles, moods, then presets in strict dependency order', async () => {
    const library = getNormalizedDataset();
    const db = new InMemoryMockDb();

    const callOrder: string[] = [];
    db.studioStylePreset.create = vi.fn(async ({ data }) => {
      callOrder.push(`style:${data.id}`);
      db.styles.push({ ...data, createdAt: new Date(), updatedAt: new Date() } as unknown as StudioStylePreset);
      return data as unknown as StudioStylePreset;
    });
    db.studioVisualMood.create = vi.fn(async ({ data }) => {
      callOrder.push(`mood:${data.id}`);
      db.moods.push({ ...data, createdAt: new Date(), updatedAt: new Date() } as unknown as StudioVisualMood);
      return data as unknown as StudioVisualMood;
    });
    db.studioVisualCombinationPreset.create = vi.fn(async ({ data }) => {
      callOrder.push(`preset:${data.id}`);
      db.presets.push({ ...data, createdAt: new Date(), updatedAt: new Date() } as unknown as StudioVisualCombinationPreset);
      return data as unknown as StudioVisualCombinationPreset;
    });

    await applyVisualLibraryImport(db, library);

    expect(callOrder).toHaveLength(105);
    // All 50 styles first
    const first50 = callOrder.slice(0, 50);
    expect(first50.every(c => c.startsWith('style:'))).toBe(true);

    // Next 40 moods
    const next40 = callOrder.slice(50, 90);
    expect(next40.every(c => c.startsWith('mood:'))).toBe(true);

    // Last 15 presets
    const last15 = callOrder.slice(90, 105);
    expect(last15.every(c => c.startsWith('preset:'))).toBe(true);
  });

  it('aborts transaction and does not commit if error occurs during create', async () => {
    const library = getNormalizedDataset();
    const db = new InMemoryMockDb();

    // Mock failure during preset creation
    let count = 0;
    db.studioVisualCombinationPreset.create = vi.fn(async () => {
      count++;
      if (count === 3) {
        throw new Error('FK Constraint Violation Simulated');
      }
      return {} as unknown as StudioVisualCombinationPreset;
    });

    await expect(applyVisualLibraryImport(db, library)).rejects.toThrow(/rolled back/i);
    expect([db.styles.length, db.moods.length, db.presets.length]).toEqual([0, 0, 0]);
  });

  it('keeps the original error as cause so Prisma codes are not lost', async () => {
    const db = new InMemoryMockDb();
    const original = Object.assign(new Error('write conflict'), { code: 'P2034' });
    db.studioStylePreset.create = vi.fn(async () => {
      throw original;
    });
    await expect(applyVisualLibraryImport(db, getNormalizedDataset())).rejects.toMatchObject({ cause: original });
  });

  it('refuses to run without a transaction-capable client', async () => {
    const db = new InMemoryMockDb();
    (db as { $transaction?: unknown }).$transaction = undefined;
    await expect(applyVisualLibraryImport(db, getNormalizedDataset())).rejects.toThrow(/\$transaction/);
  });
});
