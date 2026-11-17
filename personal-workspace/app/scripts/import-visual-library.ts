import 'dotenv/config';

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import {
  applyVisualLibraryImport,
  planVisualLibraryImport,
  type VisualLibraryDb,
  type VisualLibraryImportPlan,
  type VisualLibraryImportResult,
} from '@/modules/studio/visual-library/importer';
import type {
  StudioStylePreset,
  StudioVisualCombinationPreset,
  StudioVisualMood,
} from '@/generated/prisma/client';
import { normalizeVisualLibrary } from '@/modules/studio/visual-library/normalize';
import {
  VISUAL_LIBRARY_NAMESPACE,
  type NormalizedVisualLibrary,
  type RawVisualLibraryInput,
} from '@/modules/studio/visual-library/types';
import { prisma } from '@/server/db';

export interface CliOptions {
  sourceDir: string;
  mode: 'dry-run' | 'apply';
  reportPath?: string;
  copyImages?: boolean;
  imagesDestDir?: string;
}

export interface VisualLibraryReportManifest {
  manifestVersion: 1;
  timestamp: string;
  mode: 'dry-run' | 'apply';
  source: {
    sourceKey: string;
    sourceChecksums: NormalizedVisualLibrary['sourceChecksums'];
  };
  summary: {
    totalEntities: number;
    styles: { total: number; creates: number; unchanged: number; conflicts: number };
    moods: { total: number; creates: number; unchanged: number; conflicts: number };
    presets: { total: number; creates: number; unchanged: number; conflicts: number };
    overall: { creates: number; unchanged: number; conflicts: number };
  };
  nameCollisions: VisualLibraryImportPlan['nameCollisions'];
  entities: {
    styles: VisualLibraryImportPlan['styles']['items'];
    moods: VisualLibraryImportPlan['moods']['items'];
    presets: VisualLibraryImportPlan['presets']['items'];
  };
  applied?: {
    appliedAt: string;
    stylesCreated: number;
    stylesUnchanged: number;
    moodsCreated: number;
    moodsUnchanged: number;
    presetsCreated: number;
    presetsUnchanged: number;
    totalCreated: number;
    totalUnchanged: number;
  };
  imageSync?: {
    destDir: string;
    totalAvailable: number;
    totalMissing: number;
    copiedFiles: number;
    stylesUpdated: number;
    moodsUpdated: number;
    presetsUpdated: number;
  };
}

export function parseCliArgs(args: string[]): CliOptions {
  let sourceDir = '';
  let mode: 'dry-run' | 'apply' | undefined;
  let reportPath: string | undefined;
  let copyImages = false;
  let imagesDestDir: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === '--source') {
      const val = args[++i];
      if (!val || val.startsWith('--')) {
        throw new Error('Option --source requires a folder path');
      }
      sourceDir = val;
    } else if (arg.startsWith('--source=')) {
      sourceDir = arg.slice('--source='.length);
    } else if (arg === '--dry-run') {
      if (mode === 'apply') {
        throw new Error('Options --dry-run and --apply are mutually exclusive');
      }
      mode = 'dry-run';
    } else if (arg === '--apply') {
      if (mode === 'dry-run') {
        throw new Error('Options --dry-run and --apply are mutually exclusive');
      }
      mode = 'apply';
    } else if (arg === '--report') {
      const val = args[++i];
      if (!val || val.startsWith('--')) {
        throw new Error('Option --report requires an absolute file path');
      }
      reportPath = val;
    } else if (arg.startsWith('--report=')) {
      reportPath = arg.slice('--report='.length);
    } else if (arg === '--copy-images') {
      copyImages = true;
    } else if (arg === '--images-dest') {
      const val = args[++i];
      if (!val || val.startsWith('--')) {
        throw new Error('Option --images-dest requires a folder path');
      }
      imagesDestDir = val;
    } else if (arg.startsWith('--images-dest=')) {
      imagesDestDir = arg.slice('--images-dest='.length);
    }
  }

  if (!sourceDir) {
    throw new Error('Missing required option: --source <folder>');
  }

  if (reportPath && !path.isAbsolute(reportPath)) {
    throw new Error(`Report path must be an absolute path: "${reportPath}"`);
  }

  return {
    sourceDir,
    mode: mode ?? 'dry-run',
    reportPath,
    copyImages,
    imagesDestDir,
  };
}

export function stripBom(str: string): string {
  return str.charCodeAt(0) === 0xfeff ? str.slice(1) : str;
}

/**
 * Reads exactly three JSON files (styles.json, moods.json, presets.json) from sourceDir.
 * Handles UTF-8 BOM. Does not glob directory or read images or other files.
 */
export async function readSourceFiles(sourceDir: string): Promise<RawVisualLibraryInput> {
  const stylesPath = path.join(sourceDir, 'styles.json');
  const moodsPath = path.join(sourceDir, 'moods.json');
  const presetsPath = path.join(sourceDir, 'presets.json');

  const [stylesRaw, moodsRaw, presetsRaw] = await Promise.all([
    fs.readFile(stylesPath, 'utf8'),
    fs.readFile(moodsPath, 'utf8'),
    fs.readFile(presetsPath, 'utf8'),
  ]);

  const styles = JSON.parse(stripBom(stylesRaw));
  const moods = JSON.parse(stripBom(moodsRaw));
  const presets = JSON.parse(stripBom(presetsRaw));

  return { styles, moods, presets };
}

export function createReportManifest(
  library: NormalizedVisualLibrary,
  plan: VisualLibraryImportPlan,
  mode: 'dry-run' | 'apply',
  applied?: VisualLibraryImportResult,
  imageSync?: VisualLibraryReportManifest['imageSync']
): VisualLibraryReportManifest {
  return {
    manifestVersion: 1,
    timestamp: new Date().toISOString(),
    mode,
    source: {
      sourceKey: VISUAL_LIBRARY_NAMESPACE,
      sourceChecksums: library.sourceChecksums,
    },
    summary: {
      totalEntities: plan.totalCounts.total,
      styles: {
        total: plan.styles.total,
        creates: plan.styles.createCount,
        unchanged: plan.styles.unchangedCount,
        conflicts: plan.styles.conflictCount,
      },
      moods: {
        total: plan.moods.total,
        creates: plan.moods.createCount,
        unchanged: plan.moods.unchangedCount,
        conflicts: plan.moods.conflictCount,
      },
      presets: {
        total: plan.presets.total,
        creates: plan.presets.createCount,
        unchanged: plan.presets.unchangedCount,
        conflicts: plan.presets.conflictCount,
      },
      overall: {
        creates: plan.totalCounts.creates,
        unchanged: plan.totalCounts.unchanged,
        conflicts: plan.totalCounts.conflicts,
      },
    },
    nameCollisions: plan.nameCollisions,
    entities: {
      styles: plan.styles.items,
      moods: plan.moods.items,
      presets: plan.presets.items,
    },
    applied: applied
      ? {
          appliedAt: applied.appliedAt,
          stylesCreated: applied.stylesCreated,
          stylesUnchanged: applied.stylesUnchanged,
          moodsCreated: applied.moodsCreated,
          moodsUnchanged: applied.moodsUnchanged,
          presetsCreated: applied.presetsCreated,
          presetsUnchanged: applied.presetsUnchanged,
          totalCreated: applied.totalCreated,
          totalUnchanged: applied.totalUnchanged,
        }
      : undefined,
    imageSync,
  };
}

export async function writeReportFile(reportPath: string, manifest: VisualLibraryReportManifest): Promise<void> {
  const content = JSON.stringify(manifest, null, 2);
  // 'wx' flag ensures exclusive creation; fails if file already exists
  await fs.writeFile(reportPath, content, { flag: 'wx', encoding: 'utf8' });
}

export async function checkReportWritable(reportPath: string): Promise<void> {
  let fileExists = false;
  try {
    await fs.access(reportPath);
    fileExists = true;
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code !== 'ENOENT') {
      throw err;
    }
  }

  if (fileExists) {
    throw new Error(`Report file already exists: "${reportPath}". Refusing to overwrite.`);
  }

  const dir = path.dirname(reportPath);
  try {
    await fs.access(dir);
  } catch {
    throw new Error(`Report target directory does not exist: "${dir}"`);
  }
}

export interface ImageSyncItem {
  id: string;
  sourceId: string;
  entityType: 'style' | 'mood' | 'preset';
  sourceRelPath: string;
  sourceAbsPath: string;
  destFileName: string;
  destAbsPath: string;
  previewUrl: string;
  sourceExists: boolean;
  destExists: boolean;
}

export interface ImageSyncPlan {
  destDir: string;
  items: ImageSyncItem[];
  totalAvailable: number;
  totalMissing: number;
  stylesAvailable: number;
  moodsAvailable: number;
  presetsAvailable: number;
}

export interface ImageSyncResult {
  destDir: string;
  totalAvailable: number;
  totalMissing: number;
  copiedFiles: number;
  stylesUpdated: number;
  moodsUpdated: number;
  presetsUpdated: number;
}

export type ImageSyncDb = {
  studioStylePreset: {
    findMany: (args?: unknown) => Promise<StudioStylePreset[]>;
    findUnique: (args: { where: { id: string }; select?: unknown }) => Promise<StudioStylePreset | null>;
    update: (args: { where: { id: string }; data: unknown }) => Promise<unknown>;
  };
  studioVisualMood: {
    findMany: (args?: unknown) => Promise<StudioVisualMood[]>;
    findUnique: (args: { where: { id: string }; select?: unknown }) => Promise<StudioVisualMood | null>;
    update: (args: { where: { id: string }; data: unknown }) => Promise<unknown>;
  };
  studioVisualCombinationPreset: {
    findMany: (args?: unknown) => Promise<StudioVisualCombinationPreset[]>;
    findUnique: (args: { where: { id: string }; select?: unknown }) => Promise<StudioVisualCombinationPreset | null>;
    update: (args: { where: { id: string }; data: unknown }) => Promise<unknown>;
  };
  $transaction: (fn: (tx: ImageSyncDb) => Promise<unknown>) => Promise<unknown>;
};

export async function checkFileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function planImageSync(
  library: NormalizedVisualLibrary,
  sourceDir: string,
  destDirOverride?: string
): Promise<ImageSyncPlan> {
  const destDir = destDirOverride
    ? path.resolve(destDirOverride)
    : path.resolve(process.cwd(), 'public/style-presets');

  const items: ImageSyncItem[] = [];

  // 1. Styles
  for (const style of library.styles) {
    const sourceRelPath = style.metadata.sourceImagePath;
    const sourceAbsPath = path.resolve(sourceDir, sourceRelPath);
    const destFileName = `${style.id}.jpg`;
    const destAbsPath = path.resolve(destDir, destFileName);
    const previewUrl = `/style-presets/${destFileName}`;
    const [sourceOk, destOk] = await Promise.all([
      checkFileExists(sourceAbsPath),
      checkFileExists(destAbsPath),
    ]);

    items.push({
      id: style.id,
      sourceId: style.metadata.sourceId,
      entityType: 'style',
      sourceRelPath,
      sourceAbsPath,
      destFileName,
      destAbsPath,
      previewUrl,
      sourceExists: sourceOk,
      destExists: destOk,
    });
  }

  // 2. Moods
  for (const mood of library.moods) {
    const sourceRelPath = mood.sourceImagePath;
    const sourceAbsPath = path.resolve(sourceDir, sourceRelPath);
    const destFileName = `${mood.id}.jpg`;
    const destAbsPath = path.resolve(destDir, destFileName);
    const previewUrl = `/style-presets/${destFileName}`;
    const [sourceOk, destOk] = await Promise.all([
      checkFileExists(sourceAbsPath),
      checkFileExists(destAbsPath),
    ]);

    items.push({
      id: mood.id,
      sourceId: mood.sourceId,
      entityType: 'mood',
      sourceRelPath,
      sourceAbsPath,
      destFileName,
      destAbsPath,
      previewUrl,
      sourceExists: sourceOk,
      destExists: destOk,
    });
  }

  // 3. Presets
  for (const preset of library.presets) {
    const sourceRelPath = preset.sourceImagePath;
    const sourceAbsPath = path.resolve(sourceDir, sourceRelPath);
    const destFileName = `${preset.id}.jpg`;
    const destAbsPath = path.resolve(destDir, destFileName);
    const previewUrl = `/style-presets/${destFileName}`;
    const [sourceOk, destOk] = await Promise.all([
      checkFileExists(sourceAbsPath),
      checkFileExists(destAbsPath),
    ]);

    items.push({
      id: preset.id,
      sourceId: preset.sourceId,
      entityType: 'preset',
      sourceRelPath,
      sourceAbsPath,
      destFileName,
      destAbsPath,
      previewUrl,
      sourceExists: sourceOk,
      destExists: destOk,
    });
  }

  const stylesAvailable = items.filter(i => i.entityType === 'style' && i.sourceExists).length;
  const moodsAvailable = items.filter(i => i.entityType === 'mood' && i.sourceExists).length;
  const presetsAvailable = items.filter(i => i.entityType === 'preset' && i.sourceExists).length;
  const totalAvailable = stylesAvailable + moodsAvailable + presetsAvailable;
  const totalMissing = items.length - totalAvailable;

  return {
    destDir,
    items,
    totalAvailable,
    totalMissing,
    stylesAvailable,
    moodsAvailable,
    presetsAvailable,
  };
}

export async function applyImageSync(
  db: unknown,
  plan: ImageSyncPlan
): Promise<ImageSyncResult> {
  const syncDb = db as ImageSyncDb;
  await fs.mkdir(plan.destDir, { recursive: true });

  let copiedFiles = 0;
  for (const item of plan.items) {
    if (item.sourceExists) {
      await fs.copyFile(item.sourceAbsPath, item.destAbsPath);
      copiedFiles++;
    }
  }

  let stylesUpdated = 0;
  let moodsUpdated = 0;
  let presetsUpdated = 0;

  await syncDb.$transaction(async (tx) => {
    // Assert legacy styles (if present) remain completely untouched
    const legacyIds = Array.from({ length: 18 }, (_, i) => `S${String(i + 1).padStart(2, '0')}`);
    const legacyBefore = await tx.studioStylePreset.findMany({
      where: { id: { in: legacyIds } },
      select: { id: true, previewImage: true },
    });
    for (const lb of legacyBefore) {
      if (lb.previewImage !== `/style-presets/${lb.id}.jpg`) {
        throw new Error(`Integrity check failed: legacy style ${lb.id} preview was altered prior to image sync`);
      }
    }

    // Update Styles
    for (const item of plan.items) {
      if (item.entityType === 'style' && item.sourceExists) {
        const existing = await tx.studioStylePreset.findUnique({
          where: { id: item.id },
          select: { id: true, metadata: true },
        });
        if (existing) {
          const meta = (existing.metadata && typeof existing.metadata === 'object' && !Array.isArray(existing.metadata))
            ? (existing.metadata as Record<string, unknown>)
            : {};
          await tx.studioStylePreset.update({
            where: { id: item.id },
            data: {
              previewImage: item.previewUrl,
              metadata: {
                ...meta,
                previewImage: item.previewUrl,
                previewStatus: 'copied',
              },
            },
          });
          stylesUpdated++;
        }
      }
    }

    // Update Moods
    for (const item of plan.items) {
      if (item.entityType === 'mood' && item.sourceExists) {
        const existing = await tx.studioVisualMood.findUnique({
          where: { id: item.id },
          select: { id: true, metadata: true },
        });
        if (existing) {
          const meta = (existing.metadata && typeof existing.metadata === 'object' && !Array.isArray(existing.metadata))
            ? (existing.metadata as Record<string, unknown>)
            : {};
          await tx.studioVisualMood.update({
            where: { id: item.id },
            data: {
              metadata: {
                ...meta,
                previewImage: item.previewUrl,
                previewStatus: 'copied',
              },
            },
          });
          moodsUpdated++;
        }
      }
    }

    // Update Presets
    for (const item of plan.items) {
      if (item.entityType === 'preset' && item.sourceExists) {
        const existing = await tx.studioVisualCombinationPreset.findUnique({
          where: { id: item.id },
          select: { id: true, metadata: true },
        });
        if (existing) {
          const meta = (existing.metadata && typeof existing.metadata === 'object' && !Array.isArray(existing.metadata))
            ? (existing.metadata as Record<string, unknown>)
            : {};
          await tx.studioVisualCombinationPreset.update({
            where: { id: item.id },
            data: {
              metadata: {
                ...meta,
                previewImage: item.previewUrl,
                previewStatus: 'copied',
              },
            },
          });
          presetsUpdated++;
        }
      }
    }

    // Re-verify legacy styles
    const legacyAfter = await tx.studioStylePreset.findMany({
      where: { id: { in: legacyIds } },
      select: { id: true, previewImage: true },
    });
    if (legacyAfter.length !== legacyBefore.length) {
      throw new Error(`Integrity check failed: legacy styles count changed from ${legacyBefore.length} to ${legacyAfter.length}`);
    }
    for (const la of legacyAfter) {
      if (la.previewImage !== `/style-presets/${la.id}.jpg`) {
        throw new Error(`Integrity check failed: legacy style ${la.id} preview was altered during image sync`);
      }
    }
  });

  return {
    destDir: plan.destDir,
    totalAvailable: plan.totalAvailable,
    totalMissing: plan.totalMissing,
    copiedFiles,
    stylesUpdated,
    moodsUpdated,
    presetsUpdated,
  };
}

export async function runVisualLibraryCli(
  args: string[],
  dbClient?: VisualLibraryDb
): Promise<{ manifest: VisualLibraryReportManifest; applied?: VisualLibraryImportResult; imageSync?: ImageSyncResult }> {
  const options = parseCliArgs(args);

  if (options.reportPath) {
    await checkReportWritable(options.reportPath);
  }

  const rawInput = await readSourceFiles(options.sourceDir);
  const library = normalizeVisualLibrary(rawInput);

  const db = dbClient ?? prisma;

  const plan = await planVisualLibraryImport(db, library);

  console.log('=== Studio Visual Library Importer ===');
  console.log(`Source: ${options.sourceDir}`);
  console.log(`Mode: ${options.mode.toUpperCase()}`);
  console.log(`Total Entities: ${plan.totalCounts.total} (Styles: ${plan.styles.total}, Moods: ${plan.moods.total}, Presets: ${plan.presets.total})`);
  console.log(`Planned Actions: ${plan.totalCounts.creates} create, ${plan.totalCounts.unchanged} unchanged, ${plan.totalCounts.conflicts} conflict`);

  if (plan.nameCollisions.length > 0) {
    console.log(`Name Collisions with existing records (${plan.nameCollisions.length}):`);
    for (const c of plan.nameCollisions) {
      console.log(`  - [${c.entityType}] "${c.name}" (sourceId: ${c.sourceId}) matches existing ID ${c.existingId} (${c.existingSlug})`);
    }
  }

  if (plan.totalCounts.conflicts > 0) {
    console.error('Conflicts detected:');
    const conflicts = [
      ...plan.styles.items.filter(i => i.action === 'conflict'),
      ...plan.moods.items.filter(i => i.action === 'conflict'),
      ...plan.presets.items.filter(i => i.action === 'conflict'),
    ];
    for (const c of conflicts) {
      console.error(`  - ${c.id} (${c.name}): ${c.reason}`);
    }
  }

  let applied: VisualLibraryImportResult | undefined;

  if (options.mode === 'apply') {
    if (!plan.canApply || plan.totalCounts.conflicts > 0) {
      throw new Error(`Cannot apply: ${plan.totalCounts.conflicts} conflict(s) detected. Aborting.`);
    }

    console.log('Applying visual library import in Serializable transaction...');
    applied = await applyVisualLibraryImport(db, library);
    console.log(`Apply completed successfully: ${applied.totalCreated} created, ${applied.totalUnchanged} unchanged.`);
  }

  let imageSyncPlan: ImageSyncPlan | undefined;
  let imageSyncResult: ImageSyncResult | undefined;

  if (options.copyImages) {
    console.log('=== Image Synchronization ===');
    imageSyncPlan = await planImageSync(library, options.sourceDir, options.imagesDestDir);
    console.log(`Target Directory: ${imageSyncPlan.destDir}`);
    console.log(
      `Images Found: ${imageSyncPlan.totalAvailable} / ${imageSyncPlan.items.length} (Styles: ${imageSyncPlan.stylesAvailable}/50, Moods: ${imageSyncPlan.moodsAvailable}/40, Presets: ${imageSyncPlan.presetsAvailable}/15)`
    );
    if (imageSyncPlan.totalMissing > 0) {
      console.warn(`WARNING: ${imageSyncPlan.totalMissing} image(s) missing from source directory.`);
    }

    if (options.mode === 'apply') {
      console.log('Copying images and updating database records...');
      imageSyncResult = await applyImageSync(db, imageSyncPlan);
      console.log(
        `Image sync apply complete: ${imageSyncResult.copiedFiles} files copied, ` +
        `${imageSyncResult.stylesUpdated} styles updated, ` +
        `${imageSyncResult.moodsUpdated} moods updated, ` +
        `${imageSyncResult.presetsUpdated} presets updated.`
      );
    } else {
      console.log(
        `[DRY-RUN] Would copy ${imageSyncPlan.totalAvailable} files, ` +
        `update ${imageSyncPlan.stylesAvailable} styles, ` +
        `${imageSyncPlan.moodsAvailable} moods, ` +
        `${imageSyncPlan.presetsAvailable} presets. No changes written.`
      );
    }
  }

  const imageSyncManifest = imageSyncPlan
    ? {
        destDir: imageSyncPlan.destDir,
        totalAvailable: imageSyncPlan.totalAvailable,
        totalMissing: imageSyncPlan.totalMissing,
        copiedFiles: imageSyncResult ? imageSyncResult.copiedFiles : 0,
        stylesUpdated: imageSyncResult ? imageSyncResult.stylesUpdated : 0,
        moodsUpdated: imageSyncResult ? imageSyncResult.moodsUpdated : 0,
        presetsUpdated: imageSyncResult ? imageSyncResult.presetsUpdated : 0,
      }
    : undefined;

  const manifest = createReportManifest(library, applied?.plan ?? plan, options.mode, applied, imageSyncManifest);

  if (options.reportPath) {
    try {
      await writeReportFile(options.reportPath, manifest);
      console.log(`Report manifest written to ${options.reportPath}`);
    } catch (err: unknown) {
      if (options.mode === 'apply') {
        const message = err instanceof Error ? err.message : String(err);
        console.error(
          `WARNING: Import was successfully committed to the database, but saving the report file failed: ${message}`
        );
      } else {
        throw err;
      }
    }
  }

  return { manifest, applied, imageSync: imageSyncResult };
}

export function isDirectExecution(): boolean {
  if (!process.argv[1]) return false;
  try {
    return fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  runVisualLibraryCli(process.argv.slice(2))
    .then(() => {
      process.exit(0);
    })
    .catch(err => {
      console.error(`Fatal error: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    });
}
