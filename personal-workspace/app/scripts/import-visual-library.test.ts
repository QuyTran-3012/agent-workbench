import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type {
  Prisma,
  StudioStylePreset,
  StudioVisualCombinationPreset,
  StudioVisualMood,
} from '@/generated/prisma/client';
import {
  checkReportWritable,
  parseCliArgs,
  readSourceFiles,
  runVisualLibraryCli,
  stripBom,
  writeReportFile,
  type VisualLibraryReportManifest,
} from './import-visual-library';
import { type VisualLibraryDb } from '@/modules/studio/visual-library/importer';
import { toKebabCase } from '@/modules/studio/visual-library/normalize';
import { type RawSourceMood, type RawSourcePreset, type RawSourceStyle } from '@/modules/studio/visual-library/types';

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
      const name = `Style ${currentNum}`;
      styles.push({
        id,
        name,
        group_name: group,
        description_vi: `Mô tả ${name}`,
        suitable_for_vi: 'phim, ảnh',
        color_palette: 'amber, teal',
        lighting: 'cinematic',
        camera_motion: 'slow pan',
        texture: 'grain',
        style_prompt_en: `${name} master prompt`,
        negative_prompt_en: 'lowres, blurry',
        aspect_ratios: '16:9|9:16',
        duration_seconds: '10-60',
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
    const name = `Mood ${i}`;
    moods.push({
      id,
      name,
      group_name: 'Positive',
      description_vi: `Tâm trạng ${name}`,
      keywords_en: 'calm, serene',
      pacing: 'medium',
      music_direction: 'piano',
      suitable_for_vi: 'thư giãn',
      mood_prompt_en: `${name} mood prompt`,
      image_path: `images/moods/${id}_${toKebabCase(name)}.jpg`,
    });
  }
  return moods;
}

function createSyntheticPresets(styles: RawSourceStyle[], moods: RawSourceMood[]): RawSourcePreset[] {
  const presets: RawSourcePreset[] = [];
  for (let i = 1; i <= Math.min(15, styles.length); i++) {
    const id = `P${String(i).padStart(3, '0')}`;
    const targetStyle = styles[(i - 1) % styles.length]!;
    const targetMood = moods[(i - 1) % moods.length]!;
    const name = `${targetStyle.name} ${targetMood.name}`;
    presets.push({
      id,
      name,
      style_id: targetStyle.id,
      mood_id: targetMood.id,
      style_name: targetStyle.name,
      mood_name: targetMood.name,
      description_vi: `Tổ hợp ${name}`,
      suitable_for_vi: 'tổng hợp',
      color_palette: 'warm palette',
      lighting: 'soft lighting',
      camera_motion: 'static',
      texture: 'smooth',
      pacing: 'steady',
      music_direction: 'orchestral',
      prompt_en: `${name} combined prompt`,
      negative_prompt_en: 'distortion',
      recommended_shot_seconds: '5',
      recommended_video_seconds: '60',
      aspect_ratios: '16:9',
      image_path: `images/presets/${id}_${toKebabCase(name)}.jpg`,
    });
  }
  return presets;
}

class MockDb implements VisualLibraryDb {
  public styles: StudioStylePreset[] = [];
  public moods: StudioVisualMood[] = [];
  public presets: StudioVisualCombinationPreset[] = [];

  public addLegacyStyles(): void {
    for (let i = 1; i <= 18; i++) {
      const id = `S${String(i).padStart(2, '0')}`;
      this.styles.push({
        id,
        slug: `legacy-style-${id}`,
        name: `Legacy Style ${id}`,
        category: 'illustration',
        detailsStyle: `Details ${id}`,
        suitableFor: [],
        moodTags: [],
        colorPalette: [],
        lighting: 'warm',
        masterPrompt: `Prompt ${id}`,
        negativePrompt: null,
        composition: null,
        output: {},
        previewImage: `/style-presets/${id}.jpg`,
        referenceImages: [],
        metadata: {},
        version: 1,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as StudioStylePreset);
    }
  }

  public studioStylePreset = {
    findMany: vi.fn(async (args?: { where?: { id?: { in?: string[] } } }) => {
      if (args?.where?.id?.in) {
        const inSet = new Set(args.where.id.in);
        return this.styles.filter(s => inSet.has(s.id));
      }
      return [...this.styles];
    }),
    findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
      return this.styles.find(s => s.id === where.id) ?? null;
    }),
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
    update: vi.fn(async ({ where, data }: { where: { id: string }; data: Prisma.StudioStylePresetUpdateInput }) => {
      const idx = this.styles.findIndex(s => s.id === where.id);
      if (idx === -1) throw new Error(`Not found: ${where.id}`);
      const updated = {
        ...this.styles[idx],
        ...data,
        updatedAt: new Date(),
      } as StudioStylePreset;
      this.styles[idx] = updated;
      return updated;
    }),
  };

  public studioVisualMood = {
    findMany: vi.fn(async () => [...this.moods]),
    findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
      return this.moods.find(m => m.id === where.id) ?? null;
    }),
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
    update: vi.fn(async ({ where, data }: { where: { id: string }; data: Prisma.StudioVisualMoodUpdateInput }) => {
      const idx = this.moods.findIndex(m => m.id === where.id);
      if (idx === -1) throw new Error(`Not found: ${where.id}`);
      const updated = {
        ...this.moods[idx],
        ...data,
        updatedAt: new Date(),
      } as StudioVisualMood;
      this.moods[idx] = updated;
      return updated;
    }),
  };

  public studioVisualCombinationPreset = {
    findMany: vi.fn(async () => [...this.presets]),
    findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
      return this.presets.find(p => p.id === where.id) ?? null;
    }),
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
    update: vi.fn(async ({ where, data }: { where: { id: string }; data: Prisma.StudioVisualCombinationPresetUpdateInput }) => {
      const idx = this.presets.findIndex(p => p.id === where.id);
      if (idx === -1) throw new Error(`Not found: ${where.id}`);
      const updated = {
        ...this.presets[idx],
        ...data,
        updatedAt: new Date(),
      } as StudioVisualCombinationPreset;
      this.presets[idx] = updated;
      return updated;
    }),
  };

  public $transaction = vi.fn(async (fn: (tx: VisualLibraryDb) => Promise<unknown>) => {
    return await fn(this);
  });
}

describe('import-visual-library CLI tests', () => {
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vislib-cli-test-'));

    const styles = createSyntheticStyles();
    const moods = createSyntheticMoods();
    const presets = createSyntheticPresets(styles, moods);

    // Write three JSON files, including UTF-8 BOM on styles.json
    await fs.writeFile(path.join(tmpDir, 'styles.json'), '\uFEFF' + JSON.stringify(styles), 'utf8');
    await fs.writeFile(path.join(tmpDir, 'moods.json'), JSON.stringify(moods), 'utf8');
    await fs.writeFile(path.join(tmpDir, 'presets.json'), JSON.stringify(presets), 'utf8');

    // Also write dummy extra files that should NOT be touched
    await fs.writeFile(path.join(tmpDir, 'catalog_overview.png'), 'fake image binary', 'utf8');
    await fs.writeFile(path.join(tmpDir, 'README.md'), '# Documentation', 'utf8');
    await fs.writeFile(path.join(tmpDir, 'schema_postgresql.sql'), 'CREATE TABLE styles();', 'utf8');
  });

  afterAll(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  describe('parseCliArgs', () => {
    it('throws error when --source is missing', () => {
      expect(() => parseCliArgs([])).toThrow(/Missing required option: --source/);
    });

    it('defaults to dry-run mode when neither --dry-run nor --apply is passed', () => {
      const opts = parseCliArgs(['--source', tmpDir]);
      expect(opts.sourceDir).toBe(tmpDir);
      expect(opts.mode).toBe('dry-run');
      expect(opts.reportPath).toBeUndefined();
    });

    it('parses --apply mode correctly', () => {
      const opts = parseCliArgs(['--source', tmpDir, '--apply']);
      expect(opts.mode).toBe('apply');
    });

    it('throws error when both --dry-run and --apply are given', () => {
      expect(() => parseCliArgs(['--source', tmpDir, '--dry-run', '--apply'])).toThrow(
        /mutually exclusive/
      );
      expect(() => parseCliArgs(['--source', tmpDir, '--apply', '--dry-run'])).toThrow(
        /mutually exclusive/
      );
    });

    it('throws error if --report is not an absolute path', () => {
      expect(() => parseCliArgs(['--source', tmpDir, '--report', 'relative/path.json'])).toThrow(
        /Report path must be an absolute path/
      );
    });

    it('accepts absolute path for --report', () => {
      const absPath = path.resolve(tmpDir, 'report.json');
      const opts = parseCliArgs(['--source', tmpDir, '--report', absPath]);
      expect(opts.reportPath).toBe(absPath);
    });
  });

  describe('readSourceFiles & stripBom', () => {
    it('strips UTF-8 BOM correctly', () => {
      expect(stripBom('\uFEFFhello')).toBe('hello');
      expect(stripBom('hello')).toBe('hello');
    });

    it('reads exactly the three JSON files and ignores non-JSON files', async () => {
      const data = await readSourceFiles(tmpDir);
      expect(Array.isArray(data.styles)).toBe(true);
      expect(Array.isArray(data.moods)).toBe(true);
      expect(Array.isArray(data.presets)).toBe(true);
      expect((data.styles as unknown[]).length).toBe(50);
      expect((data.moods as unknown[]).length).toBe(40);
      expect((data.presets as unknown[]).length).toBe(15);
    });
  });

  describe('report writing and exclusive creation', () => {
    it('fails preflight check if report file already exists', async () => {
      const reportFile = path.join(tmpDir, 'existing-report.json');
      await fs.writeFile(reportFile, '{}', 'utf8');

      await expect(checkReportWritable(reportFile)).rejects.toThrow(/already exists.*Refusing to overwrite/);
    });

    it('fails preflight check if directory does not exist', async () => {
      const invalidPath = path.join(tmpDir, 'nonexistent-folder', 'report.json');
      await expect(checkReportWritable(invalidPath)).rejects.toThrow(/directory does not exist/);
    });

    it('writes report file exclusively and fails on duplicate write', async () => {
      const reportFile = path.join(tmpDir, 'new-report.json');
      const manifest: VisualLibraryReportManifest = {
        manifestVersion: 1,
        timestamp: new Date().toISOString(),
        mode: 'dry-run',
        source: {
          sourceKey: 'test',
          sourceChecksums: { styles: '', moods: '', presets: '', overall: '' },
        },
        summary: {
          totalEntities: 0,
          styles: { total: 0, creates: 0, unchanged: 0, conflicts: 0 },
          moods: { total: 0, creates: 0, unchanged: 0, conflicts: 0 },
          presets: { total: 0, creates: 0, unchanged: 0, conflicts: 0 },
          overall: { creates: 0, unchanged: 0, conflicts: 0 },
        },
        nameCollisions: [],
        entities: { styles: [], moods: [], presets: [] },
      };

      await writeReportFile(reportFile, manifest);
      const content = JSON.parse(await fs.readFile(reportFile, 'utf8'));
      expect(content.manifestVersion).toBe(1);

      // Second write fails with exclusive creation error
      await expect(writeReportFile(reportFile, manifest)).rejects.toThrow();
    });

    it('manifest does not contain secrets or env credentials', async () => {
      const mockDb = new MockDb();
      const reportFile = path.join(tmpDir, 'clean-manifest.json');

      const { manifest } = await runVisualLibraryCli(
        ['--source', tmpDir, '--report', reportFile],
        mockDb
      );

      const serialized = JSON.stringify(manifest);
      expect(serialized).not.toContain('DATABASE_URL');
      expect(serialized).not.toContain('password');
      expect(serialized).not.toContain('postgres://');
      expect(manifest.summary.totalEntities).toBe(105);
    });
  });

  describe('runVisualLibraryCli execution', () => {
    it('executes dry-run by default without modifying DB', async () => {
      const mockDb = new MockDb();
      const { manifest, applied } = await runVisualLibraryCli(['--source', tmpDir], mockDb);

      expect(manifest.mode).toBe('dry-run');
      expect(applied).toBeUndefined();
      expect(manifest.summary.overall.creates).toBe(105);
      expect(mockDb.styles).toHaveLength(0);
      expect(mockDb.moods).toHaveLength(0);
      expect(mockDb.presets).toHaveLength(0);
    });

    it('executes apply when --apply flag is provided', async () => {
      const mockDb = new MockDb();
      const { manifest, applied } = await runVisualLibraryCli(
        ['--source', tmpDir, '--apply'],
        mockDb
      );

      expect(manifest.mode).toBe('apply');
      expect(applied).toBeDefined();
      expect(applied?.totalCreated).toBe(105);
      expect(mockDb.styles).toHaveLength(50);
      expect(mockDb.moods).toHaveLength(40);
      expect(mockDb.presets).toHaveLength(15);
    });
  });

  describe('Image Synchronization with --copy-images', () => {
    let imgSourceDir: string;
    let imgDestDir: string;

    beforeAll(async () => {
      imgSourceDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vislib-img-src-'));
      imgDestDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vislib-img-dest-'));

      const styles = createSyntheticStyles();
      const moods = createSyntheticMoods();
      const presets = createSyntheticPresets(styles, moods);

      await fs.writeFile(path.join(imgSourceDir, 'styles.json'), JSON.stringify(styles), 'utf8');
      await fs.writeFile(path.join(imgSourceDir, 'moods.json'), JSON.stringify(moods), 'utf8');
      await fs.writeFile(path.join(imgSourceDir, 'presets.json'), JSON.stringify(presets), 'utf8');

      // Create dummy image files for styles, moods, presets
      for (const s of styles) {
        const full = path.join(imgSourceDir, s.image_path);
        await fs.mkdir(path.dirname(full), { recursive: true });
        await fs.writeFile(full, `fake style image ${s.id}`);
      }
      for (const m of moods) {
        const full = path.join(imgSourceDir, m.image_path);
        await fs.mkdir(path.dirname(full), { recursive: true });
        await fs.writeFile(full, `fake mood image ${m.id}`);
      }
      for (const p of presets) {
        const full = path.join(imgSourceDir, p.image_path);
        await fs.mkdir(path.dirname(full), { recursive: true });
        await fs.writeFile(full, `fake preset image ${p.id}`);
      }
    });

    afterAll(async () => {
      await fs.rm(imgSourceDir, { recursive: true, force: true }).catch(() => {});
      await fs.rm(imgDestDir, { recursive: true, force: true }).catch(() => {});
    });

    it('parses --copy-images and --images-dest CLI options', () => {
      const opts = parseCliArgs([
        '--source',
        imgSourceDir,
        '--copy-images',
        '--images-dest',
        imgDestDir,
      ]);
      expect(opts.copyImages).toBe(true);
      expect(opts.imagesDestDir).toBe(imgDestDir);
    });

    it('plans image sync detecting all 105 images without copying in dry-run', async () => {
      const mockDb = new MockDb();
      mockDb.addLegacyStyles();

      const { manifest, imageSync } = await runVisualLibraryCli(
        [
          '--source',
          imgSourceDir,
          '--copy-images',
          '--images-dest',
          imgDestDir,
          '--dry-run',
        ],
        mockDb
      );

      expect(manifest.mode).toBe('dry-run');
      expect(manifest.imageSync).toBeDefined();
      expect(manifest.imageSync?.totalAvailable).toBe(105);
      expect(manifest.imageSync?.totalMissing).toBe(0);
      expect(manifest.imageSync?.copiedFiles).toBe(0);
      expect(imageSync).toBeUndefined();

      // Ensure dest dir has no copied files in dry-run
      const destFiles = await fs.readdir(imgDestDir);
      expect(destFiles).toHaveLength(0);
    });

    it('copies images and updates DB records in apply mode while preserving legacy styles', async () => {
      const mockDb = new MockDb();
      mockDb.addLegacyStyles();

      // First apply records
      await runVisualLibraryCli(['--source', imgSourceDir, '--apply'], mockDb);
      expect(mockDb.styles).toHaveLength(68); // 18 legacy + 50 new

      // Check initial previewStatus on imported styles
      const s1 = mockDb.styles.find(s => s.id === 'avlib-style-s001')!;
      expect(s1.previewImage).toBe('');
      expect((s1.metadata as { previewStatus?: string }).previewStatus).toBe('not-copied');

      // Now apply with --copy-images
      const { imageSync } = await runVisualLibraryCli(
        [
          '--source',
          imgSourceDir,
          '--copy-images',
          '--images-dest',
          imgDestDir,
          '--apply',
        ],
        mockDb
      );

      expect(imageSync).toBeDefined();
      expect(imageSync?.copiedFiles).toBe(105);
      expect(imageSync?.stylesUpdated).toBe(50);
      expect(imageSync?.moodsUpdated).toBe(40);
      expect(imageSync?.presetsUpdated).toBe(15);

      // Verify files created in dest dir
      const destFiles = await fs.readdir(imgDestDir);
      expect(destFiles).toHaveLength(105);
      expect(destFiles).toContain('avlib-style-s001.jpg');
      expect(destFiles).toContain('avlib-mood-m001.jpg');
      expect(destFiles).toContain('avlib-preset-p001.jpg');

      // Verify DB updates
      const updatedS1 = mockDb.styles.find(s => s.id === 'avlib-style-s001')!;
      expect(updatedS1.previewImage).toBe('/style-presets/avlib-style-s001.jpg');
      expect((updatedS1.metadata as { previewStatus?: string }).previewStatus).toBe('copied');

      const updatedM1 = mockDb.moods.find(m => m.id === 'avlib-mood-m001')!;
      expect((updatedM1.metadata as { previewImage?: string }).previewImage).toBe('/style-presets/avlib-mood-m001.jpg');
      expect((updatedM1.metadata as { previewStatus?: string }).previewStatus).toBe('copied');

      const updatedP1 = mockDb.presets.find(p => p.id === 'avlib-preset-p001')!;
      expect((updatedP1.metadata as { previewImage?: string }).previewImage).toBe('/style-presets/avlib-preset-p001.jpg');
      expect((updatedP1.metadata as { previewStatus?: string }).previewStatus).toBe('copied');

      // Verify all 18 legacy styles remained untouched
      for (let i = 1; i <= 18; i++) {
        const id = `S${String(i).padStart(2, '0')}`;
        const legacy = mockDb.styles.find(s => s.id === id)!;
        expect(legacy.previewImage).toBe(`/style-presets/${id}.jpg`);
      }
    });

    it('re-running the import after image sync reports 0 conflicts (105 unchanged)', async () => {
      const mockDb = new MockDb();
      mockDb.addLegacyStyles();
      await runVisualLibraryCli(['--source', imgSourceDir, '--apply'], mockDb);
      await runVisualLibraryCli(
        ['--source', imgSourceDir, '--copy-images', '--images-dest', imgDestDir, '--apply'],
        mockDb
      );

      const { manifest } = await runVisualLibraryCli(['--source', imgSourceDir], mockDb);
      expect(manifest.summary.overall.conflicts).toBe(0);
      expect(manifest.summary.overall.unchanged).toBe(105);
    });

    it('keeps previewStatus as not-copied when image file is missing', async () => {
      const partialSrcDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vislib-partial-src-'));
      const partialDestDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vislib-partial-dest-'));

      const styles = createSyntheticStyles();
      const moods = createSyntheticMoods();
      const presets = createSyntheticPresets(styles, moods);

      await fs.writeFile(path.join(partialSrcDir, 'styles.json'), JSON.stringify(styles), 'utf8');
      await fs.writeFile(path.join(partialSrcDir, 'moods.json'), JSON.stringify(moods), 'utf8');
      await fs.writeFile(path.join(partialSrcDir, 'presets.json'), JSON.stringify(presets), 'utf8');

      // Create image for s001, but NOT s002!
      const s001Img = path.join(partialSrcDir, styles[0]!.image_path);
      await fs.mkdir(path.dirname(s001Img), { recursive: true });
      await fs.writeFile(s001Img, 'fake image 1');

      const mockDb = new MockDb();
      await runVisualLibraryCli(['--source', partialSrcDir, '--apply'], mockDb);

      const { imageSync } = await runVisualLibraryCli(
        [
          '--source',
          partialSrcDir,
          '--copy-images',
          '--images-dest',
          partialDestDir,
          '--apply',
        ],
        mockDb
      );

      expect(imageSync?.copiedFiles).toBe(1);
      expect(imageSync?.stylesUpdated).toBe(1);

      // s001 was copied -> previewStatus is copied
      const s1 = mockDb.styles.find(s => s.id === 'avlib-style-s001')!;
      expect(s1.previewImage).toBe('/style-presets/avlib-style-s001.jpg');
      expect((s1.metadata as { previewStatus?: string }).previewStatus).toBe('copied');

      // s002 was missing -> previewStatus remains not-copied
      const s2 = mockDb.styles.find(s => s.id === 'avlib-style-s002')!;
      expect(s2.previewImage).toBe('');
      expect((s2.metadata as { previewStatus?: string }).previewStatus).toBe('not-copied');

      await fs.rm(partialSrcDir, { recursive: true, force: true }).catch(() => {});
      await fs.rm(partialDestDir, { recursive: true, force: true }).catch(() => {});
    });
  });
});
