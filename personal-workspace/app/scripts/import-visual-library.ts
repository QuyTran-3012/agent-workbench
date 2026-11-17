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
}

export function parseCliArgs(args: string[]): CliOptions {
  let sourceDir = '';
  let mode: 'dry-run' | 'apply' | undefined;
  let reportPath: string | undefined;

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
  applied?: VisualLibraryImportResult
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

export async function runVisualLibraryCli(
  args: string[],
  dbClient?: VisualLibraryDb
): Promise<{ manifest: VisualLibraryReportManifest; applied?: VisualLibraryImportResult }> {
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

  const manifest = createReportManifest(library, applied?.plan ?? plan, options.mode, applied);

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

  return { manifest, applied };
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
