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
});
