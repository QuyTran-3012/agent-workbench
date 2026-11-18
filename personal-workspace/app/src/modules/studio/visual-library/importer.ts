/**
 * Studio Visual Library Importer
 *
 * Implements planVisualLibraryImport and applyVisualLibraryImport using T1 contracts.
 * - Dry-run is read-only, detects create / unchanged / conflict, mapping IDs and name collisions.
 * - Apply rechecks inside a Serializable Prisma transaction for all 105 records (styles -> moods -> presets).
 * - Exact field-by-field and canonical JSON comparison against DB records, ignoring createdAt/updatedAt.
 * - Rollback on any error, no partial success, no overwriting or blind upserting.
 */

import {
  Prisma,
  type StudioStylePreset,
  type StudioVisualCombinationPreset,
  type StudioVisualMood,
} from '@/generated/prisma/client';
import { canonicalJsonStringify } from './normalize';
import {
  VISUAL_LIBRARY_NAMESPACE,
  type NormalizedMood,
  type NormalizedPreset,
  type NormalizedStyle,
  type NormalizedVisualLibrary,
  type VisualLibraryMappings,
  type VisualLibrarySourceChecksums,
} from './types';

export type ImportAction = 'create' | 'unchanged' | 'conflict';

export interface PlannedEntityItem {
  id: string;
  sourceId: string;
  name: string;
  action: ImportAction;
  reason?: string;
  diffFields?: string[];
}

export interface NameCollision {
  entityType: 'style' | 'mood' | 'preset';
  sourceId: string;
  name: string;
  existingId: string;
  existingSlug: string;
}

export interface EntityPlanSummary {
  total: number;
  createCount: number;
  unchangedCount: number;
  conflictCount: number;
  items: PlannedEntityItem[];
}

export interface VisualLibraryImportPlan {
  styles: EntityPlanSummary;
  moods: EntityPlanSummary;
  presets: EntityPlanSummary;
  totalCounts: {
    styles: number;
    moods: number;
    presets: number;
    total: number;
    creates: number;
    unchanged: number;
    conflicts: number;
  };
  nameCollisions: NameCollision[];
  mappings: VisualLibraryMappings;
  sourceChecksums: VisualLibrarySourceChecksums;
  canApply: boolean;
}

export interface VisualLibraryImportResult {
  success: boolean;
  appliedAt: string;
  stylesCreated: number;
  stylesUnchanged: number;
  moodsCreated: number;
  moodsUnchanged: number;
  presetsCreated: number;
  presetsUnchanged: number;
  totalCreated: number;
  totalUnchanged: number;
  plan: VisualLibraryImportPlan;
}

export class VisualLibraryImportError extends Error {
  public readonly plan?: VisualLibraryImportPlan;
  public readonly conflicts?: PlannedEntityItem[];

  constructor(message: string, plan?: VisualLibraryImportPlan, conflicts?: PlannedEntityItem[]) {
    super(message);
    this.name = 'VisualLibraryImportError';
    this.plan = plan;
    this.conflicts = conflicts;
  }
}

/**
 * Minimal DB client interface required for visual library import operations.
 * Compatible with PrismaClient and Prisma.TransactionClient.
 */
export type VisualLibraryDb = {
  studioStylePreset: {
    findMany: () => Promise<StudioStylePreset[]>;
    create?: (args: { data: Prisma.StudioStylePresetCreateInput }) => Promise<StudioStylePreset>;
  };
  studioVisualMood: {
    findMany: () => Promise<StudioVisualMood[]>;
    create?: (args: { data: Prisma.StudioVisualMoodCreateInput }) => Promise<StudioVisualMood>;
  };
  studioVisualCombinationPreset: {
    findMany: () => Promise<StudioVisualCombinationPreset[]>;
    create?: (args: { data: Prisma.StudioVisualCombinationPresetCreateInput }) => Promise<StudioVisualCombinationPreset>;
  };
  $transaction?: (
    fn: (tx: VisualLibraryDb) => Promise<unknown>,
    options?: { isolationLevel?: Prisma.TransactionIsolationLevel; timeout?: number; maxWait?: number }
  ) => Promise<unknown>;
};

export function deepEqualValues(actual: unknown, expected: unknown): boolean {
  if (actual === expected) return true;
  if (actual === null || expected === null || actual === undefined || expected === undefined) {
    return actual === expected;
  }
  if (typeof actual !== typeof expected) return false;
  if (typeof actual === 'object') {
    return canonicalJsonStringify(actual) === canonicalJsonStringify(expected);
  }
  return false;
}

/**
 * Image sync (import-visual-library --copy-images) legitimately rewrites these fields after import,
 * so they must not count as a content mismatch on the next run.
 */
function withoutPreviewMeta(meta: unknown): unknown {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return meta;
  const rest = { ...(meta as Record<string, unknown>) };
  delete rest.previewImage;
  delete rest.previewStatus;
  return rest;
}

function previewMetaEqual(existing: unknown, expected: unknown): boolean {
  return deepEqualValues(withoutPreviewMeta(existing), withoutPreviewMeta(expected));
}

export function compareStyleRecord(existing: StudioStylePreset, expected: NormalizedStyle): string[] {
  const diffs: string[] = [];
  if (existing.name !== expected.name) diffs.push('name');
  if (existing.category !== expected.category) diffs.push('category');
  if (existing.detailsStyle !== expected.detailsStyle) diffs.push('detailsStyle');
  if (!deepEqualValues(existing.suitableFor, expected.suitableFor)) diffs.push('suitableFor');
  if (!deepEqualValues(existing.moodTags, expected.moodTags)) diffs.push('moodTags');
  if (!deepEqualValues(existing.colorPalette, expected.colorPalette)) diffs.push('colorPalette');
  if (existing.lighting !== expected.lighting) diffs.push('lighting');
  if (existing.masterPrompt !== expected.masterPrompt) diffs.push('masterPrompt');
  if (existing.negativePrompt !== expected.negativePrompt) diffs.push('negativePrompt');
  if (existing.composition !== expected.composition) diffs.push('composition');
  if (!deepEqualValues(existing.output, expected.output)) diffs.push('output');
  if (
    existing.previewImage !== expected.previewImage &&
    existing.previewImage !== `/style-presets/${existing.id}.jpg`
  ) {
    diffs.push('previewImage');
  }
  if (!deepEqualValues(existing.referenceImages, expected.referenceImages)) diffs.push('referenceImages');
  if (existing.version !== expected.version) diffs.push('version');
  if (existing.isActive !== expected.isActive) diffs.push('isActive');
  if (!previewMetaEqual(existing.metadata, expected.metadata)) diffs.push('metadata');
  return diffs;
}

export function compareMoodRecord(existing: StudioVisualMood, expected: NormalizedMood): string[] {
  const diffs: string[] = [];
  if (existing.name !== expected.name) diffs.push('name');
  if (existing.groupName !== expected.groupName) diffs.push('groupName');
  if (existing.descriptionVi !== expected.descriptionVi) diffs.push('descriptionVi');
  if (!deepEqualValues(existing.keywordsEn, expected.keywordsEn)) diffs.push('keywordsEn');
  if (existing.pacing !== expected.pacing) diffs.push('pacing');
  if (existing.musicDirection !== expected.musicDirection) diffs.push('musicDirection');
  if (!deepEqualValues(existing.suitableFor, expected.suitableFor)) diffs.push('suitableFor');
  if (existing.moodPromptEn !== expected.moodPromptEn) diffs.push('moodPromptEn');
  if (existing.sourceImagePath !== expected.sourceImagePath) diffs.push('sourceImagePath');
  if (existing.version !== expected.version) diffs.push('version');
  if (existing.isActive !== expected.isActive) diffs.push('isActive');
  if (!previewMetaEqual(existing.metadata, expected.metadata)) diffs.push('metadata');
  return diffs;
}

export function comparePresetRecord(existing: StudioVisualCombinationPreset, expected: NormalizedPreset): string[] {
  const diffs: string[] = [];
  if (existing.name !== expected.name) diffs.push('name');
  if (existing.styleId !== expected.styleId) diffs.push('styleId');
  if (existing.moodId !== expected.moodId) diffs.push('moodId');
  if (existing.descriptionVi !== expected.descriptionVi) diffs.push('descriptionVi');
  if (!deepEqualValues(existing.suitableFor, expected.suitableFor)) diffs.push('suitableFor');
  if (existing.paletteDescription !== expected.paletteDescription) diffs.push('paletteDescription');
  if (existing.lighting !== expected.lighting) diffs.push('lighting');
  if (existing.cameraMotion !== expected.cameraMotion) diffs.push('cameraMotion');
  if (existing.texture !== expected.texture) diffs.push('texture');
  if (existing.pacing !== expected.pacing) diffs.push('pacing');
  if (existing.musicDirection !== expected.musicDirection) diffs.push('musicDirection');
  if (existing.promptEn !== expected.promptEn) diffs.push('promptEn');
  if (existing.negativePromptEn !== expected.negativePromptEn) diffs.push('negativePromptEn');
  if (existing.recommendedShotSeconds !== expected.recommendedShotSeconds) diffs.push('recommendedShotSeconds');
  if (existing.recommendedVideoSeconds !== expected.recommendedVideoSeconds) diffs.push('recommendedVideoSeconds');
  if (!deepEqualValues(existing.aspectRatios, expected.aspectRatios)) diffs.push('aspectRatios');
  if (existing.sourceImagePath !== expected.sourceImagePath) diffs.push('sourceImagePath');
  if (existing.version !== expected.version) diffs.push('version');
  if (existing.isActive !== expected.isActive) diffs.push('isActive');
  if (!previewMetaEqual(existing.metadata, expected.metadata)) diffs.push('metadata');
  return diffs;
}

/**
 * Plans the visual library import by comparing normalized data with current DB state.
 * Read-only operation.
 */
export async function planVisualLibraryImport(
  db: VisualLibraryDb,
  library: NormalizedVisualLibrary
): Promise<VisualLibraryImportPlan> {
  const [existingStyles, existingMoods, existingPresets] = await Promise.all([
    db.studioStylePreset.findMany(),
    db.studioVisualMood.findMany(),
    db.studioVisualCombinationPreset.findMany(),
  ]);

  const nameCollisions: NameCollision[] = [];

  // Index existing Styles
  const styleById = new Map<string, StudioStylePreset>();
  const styleBySlug = new Map<string, StudioStylePreset>();
  const styleBySource = new Map<string, StudioStylePreset>();
  const styleByName = new Map<string, StudioStylePreset[]>();
  for (const s of existingStyles) {
    styleById.set(s.id, s);
    styleBySlug.set(s.slug, s);
    const meta = s.metadata as Record<string, unknown> | null;
    const srcKey = meta?.sourceKey as string | undefined;
    const srcId = meta?.sourceId as string | undefined;
    if (srcKey && srcId) {
      styleBySource.set(`${srcKey}:${srcId}`, s);
    }
    const nameList = styleByName.get(s.name) ?? [];
    nameList.push(s);
    styleByName.set(s.name, nameList);
  }

  // Index existing Moods
  const moodById = new Map<string, StudioVisualMood>();
  const moodBySlug = new Map<string, StudioVisualMood>();
  const moodBySource = new Map<string, StudioVisualMood>();
  const moodByName = new Map<string, StudioVisualMood[]>();
  for (const m of existingMoods) {
    moodById.set(m.id, m);
    moodBySlug.set(m.slug, m);
    if (m.sourceKey && m.sourceId) {
      moodBySource.set(`${m.sourceKey}:${m.sourceId}`, m);
    }
    const nameList = moodByName.get(m.name) ?? [];
    nameList.push(m);
    moodByName.set(m.name, nameList);
  }

  // Index existing Presets
  const presetById = new Map<string, StudioVisualCombinationPreset>();
  const presetBySlug = new Map<string, StudioVisualCombinationPreset>();
  const presetBySource = new Map<string, StudioVisualCombinationPreset>();
  const presetByName = new Map<string, StudioVisualCombinationPreset[]>();
  for (const p of existingPresets) {
    presetById.set(p.id, p);
    presetBySlug.set(p.slug, p);
    if (p.sourceKey && p.sourceId) {
      presetBySource.set(`${p.sourceKey}:${p.sourceId}`, p);
    }
    const nameList = presetByName.get(p.name) ?? [];
    nameList.push(p);
    presetByName.set(p.name, nameList);
  }

  // 1. Plan Styles
  const plannedStyles: PlannedEntityItem[] = [];
  for (const s of library.styles) {
    const srcKey = `${VISUAL_LIBRARY_NAMESPACE}:${s.metadata.sourceId}`;
    const byId = styleById.get(s.id);
    const bySlug = styleBySlug.get(s.slug);
    const bySrc = styleBySource.get(srcKey);

    const matchedRecords = new Set<StudioStylePreset>([byId, bySlug, bySrc].filter((r): r is StudioStylePreset => Boolean(r)));

    if (matchedRecords.size === 0) {
      const sameNameList = styleByName.get(s.name) ?? [];
      for (const existing of sameNameList) {
        nameCollisions.push({
          entityType: 'style',
          sourceId: s.metadata.sourceId,
          name: s.name,
          existingId: existing.id,
          existingSlug: existing.slug,
        });
      }
      plannedStyles.push({
        id: s.id,
        sourceId: s.metadata.sourceId,
        name: s.name,
        action: 'create',
      });
    } else if (matchedRecords.size > 1) {
      plannedStyles.push({
        id: s.id,
        sourceId: s.metadata.sourceId,
        name: s.name,
        action: 'conflict',
        reason: 'Multiple conflicting existing style records matched by id, slug, or source identity',
      });
    } else {
      const existing = Array.from(matchedRecords)[0]!;
      const idMatches = existing.id === s.id;
      const slugMatches = existing.slug === s.slug;
      const meta = existing.metadata as Record<string, unknown> | null;
      const existingSourceKey = meta?.sourceKey as string | undefined;
      const existingSourceId = meta?.sourceId as string | undefined;
      const sourceKeyMatches = existingSourceKey === VISUAL_LIBRARY_NAMESPACE;
      const sourceIdMatches = existingSourceId === s.metadata.sourceId;

      if (!idMatches || !slugMatches || !sourceKeyMatches || !sourceIdMatches) {
        plannedStyles.push({
          id: s.id,
          sourceId: s.metadata.sourceId,
          name: s.name,
          action: 'conflict',
          reason: `Identity collision: existing record has id="${existing.id}", slug="${existing.slug}", sourceId="${existingSourceId}"; expected id="${s.id}", slug="${s.slug}", sourceId="${s.metadata.sourceId}"`,
        });
      } else {
        const diffs = compareStyleRecord(existing, s);
        if (diffs.length === 0) {
          plannedStyles.push({
            id: s.id,
            sourceId: s.metadata.sourceId,
            name: s.name,
            action: 'unchanged',
          });
        } else {
          plannedStyles.push({
            id: s.id,
            sourceId: s.metadata.sourceId,
            name: s.name,
            action: 'conflict',
            reason: `Content mismatch on fields: [${diffs.join(', ')}]`,
            diffFields: diffs,
          });
        }
      }
    }
  }

  // 2. Plan Moods
  const plannedMoods: PlannedEntityItem[] = [];
  for (const m of library.moods) {
    const srcKey = `${VISUAL_LIBRARY_NAMESPACE}:${m.sourceId}`;
    const byId = moodById.get(m.id);
    const bySlug = moodBySlug.get(m.slug);
    const bySrc = moodBySource.get(srcKey);

    const matchedRecords = new Set<StudioVisualMood>([byId, bySlug, bySrc].filter((r): r is StudioVisualMood => Boolean(r)));

    if (matchedRecords.size === 0) {
      const sameNameList = moodByName.get(m.name) ?? [];
      for (const existing of sameNameList) {
        nameCollisions.push({
          entityType: 'mood',
          sourceId: m.sourceId,
          name: m.name,
          existingId: existing.id,
          existingSlug: existing.slug,
        });
      }
      plannedMoods.push({
        id: m.id,
        sourceId: m.sourceId,
        name: m.name,
        action: 'create',
      });
    } else if (matchedRecords.size > 1) {
      plannedMoods.push({
        id: m.id,
        sourceId: m.sourceId,
        name: m.name,
        action: 'conflict',
        reason: 'Multiple conflicting existing mood records matched by id, slug, or source identity',
      });
    } else {
      const existing = Array.from(matchedRecords)[0]!;
      const idMatches = existing.id === m.id;
      const slugMatches = existing.slug === m.slug;
      const sourceKeyMatches = existing.sourceKey === VISUAL_LIBRARY_NAMESPACE;
      const sourceIdMatches = existing.sourceId === m.sourceId;

      if (!idMatches || !slugMatches || !sourceKeyMatches || !sourceIdMatches) {
        plannedMoods.push({
          id: m.id,
          sourceId: m.sourceId,
          name: m.name,
          action: 'conflict',
          reason: `Identity collision: existing record has id="${existing.id}", slug="${existing.slug}", sourceId="${existing.sourceId}"; expected id="${m.id}", slug="${m.slug}", sourceId="${m.sourceId}"`,
        });
      } else {
        const diffs = compareMoodRecord(existing, m);
        if (diffs.length === 0) {
          plannedMoods.push({
            id: m.id,
            sourceId: m.sourceId,
            name: m.name,
            action: 'unchanged',
          });
        } else {
          plannedMoods.push({
            id: m.id,
            sourceId: m.sourceId,
            name: m.name,
            action: 'conflict',
            reason: `Content mismatch on fields: [${diffs.join(', ')}]`,
            diffFields: diffs,
          });
        }
      }
    }
  }

  // 3. Plan Presets
  const plannedPresets: PlannedEntityItem[] = [];
  for (const p of library.presets) {
    const srcKey = `${VISUAL_LIBRARY_NAMESPACE}:${p.sourceId}`;
    const byId = presetById.get(p.id);
    const bySlug = presetBySlug.get(p.slug);
    const bySrc = presetBySource.get(srcKey);

    const matchedRecords = new Set<StudioVisualCombinationPreset>([byId, bySlug, bySrc].filter((r): r is StudioVisualCombinationPreset => Boolean(r)));

    if (matchedRecords.size === 0) {
      const sameNameList = presetByName.get(p.name) ?? [];
      for (const existing of sameNameList) {
        nameCollisions.push({
          entityType: 'preset',
          sourceId: p.sourceId,
          name: p.name,
          existingId: existing.id,
          existingSlug: existing.slug,
        });
      }
      plannedPresets.push({
        id: p.id,
        sourceId: p.sourceId,
        name: p.name,
        action: 'create',
      });
    } else if (matchedRecords.size > 1) {
      plannedPresets.push({
        id: p.id,
        sourceId: p.sourceId,
        name: p.name,
        action: 'conflict',
        reason: 'Multiple conflicting existing combination preset records matched by id, slug, or source identity',
      });
    } else {
      const existing = Array.from(matchedRecords)[0]!;
      const idMatches = existing.id === p.id;
      const slugMatches = existing.slug === p.slug;
      const sourceKeyMatches = existing.sourceKey === VISUAL_LIBRARY_NAMESPACE;
      const sourceIdMatches = existing.sourceId === p.sourceId;

      if (!idMatches || !slugMatches || !sourceKeyMatches || !sourceIdMatches) {
        plannedPresets.push({
          id: p.id,
          sourceId: p.sourceId,
          name: p.name,
          action: 'conflict',
          reason: `Identity collision: existing record has id="${existing.id}", slug="${existing.slug}", sourceId="${existing.sourceId}"; expected id="${p.id}", slug="${p.slug}", sourceId="${p.sourceId}"`,
        });
      } else {
        const diffs = comparePresetRecord(existing, p);
        if (diffs.length === 0) {
          plannedPresets.push({
            id: p.id,
            sourceId: p.sourceId,
            name: p.name,
            action: 'unchanged',
          });
        } else {
          plannedPresets.push({
            id: p.id,
            sourceId: p.sourceId,
            name: p.name,
            action: 'conflict',
            reason: `Content mismatch on fields: [${diffs.join(', ')}]`,
            diffFields: diffs,
          });
        }
      }
    }
  }

  const summarize = (items: PlannedEntityItem[]): EntityPlanSummary => ({
    total: items.length,
    createCount: items.filter(i => i.action === 'create').length,
    unchangedCount: items.filter(i => i.action === 'unchanged').length,
    conflictCount: items.filter(i => i.action === 'conflict').length,
    items,
  });

  const stylesSummary = summarize(plannedStyles);
  const moodsSummary = summarize(plannedMoods);
  const presetsSummary = summarize(plannedPresets);

  const totalConflicts = stylesSummary.conflictCount + moodsSummary.conflictCount + presetsSummary.conflictCount;
  const totalCreates = stylesSummary.createCount + moodsSummary.createCount + presetsSummary.createCount;
  const totalUnchanged = stylesSummary.unchangedCount + moodsSummary.unchangedCount + presetsSummary.unchangedCount;

  return {
    styles: stylesSummary,
    moods: moodsSummary,
    presets: presetsSummary,
    totalCounts: {
      styles: stylesSummary.total,
      moods: moodsSummary.total,
      presets: presetsSummary.total,
      total: stylesSummary.total + moodsSummary.total + presetsSummary.total,
      creates: totalCreates,
      unchanged: totalUnchanged,
      conflicts: totalConflicts,
    },
    nameCollisions,
    mappings: library.mappings,
    sourceChecksums: library.sourceChecksums,
    canApply: totalConflicts === 0,
  };
}

/**
 * Applies the visual library import in a Serializable Prisma transaction.
 * Creates styles -> moods -> presets in order.
 * Rechecks plan inside transaction; rolls back on any conflict or error.
 */
export async function applyVisualLibraryImport(
  db: VisualLibraryDb,
  library: NormalizedVisualLibrary
): Promise<VisualLibraryImportResult> {
  const executeInTx = async (tx: VisualLibraryDb): Promise<VisualLibraryImportResult> => {
    // 1. Recheck within transaction
    const plan = await planVisualLibraryImport(tx, library);
    if (!plan.canApply || plan.totalCounts.conflicts > 0) {
      const conflictItems = [
        ...plan.styles.items.filter(i => i.action === 'conflict'),
        ...plan.moods.items.filter(i => i.action === 'conflict'),
        ...plan.presets.items.filter(i => i.action === 'conflict'),
      ];
      throw new VisualLibraryImportError(
        `Cannot apply visual library import: ${plan.totalCounts.conflicts} conflict(s) detected (${conflictItems.map(c => `${c.id}: ${c.reason}`).join('; ')})`,
        plan,
        conflictItems
      );
    }

    const appliedAt = new Date().toISOString();

    // 2. Insert Styles
    let stylesCreated = 0;
    for (const style of library.styles) {
      const planItem = plan.styles.items.find(i => i.id === style.id);
      if (planItem?.action === 'create') {
        if (!tx.studioStylePreset.create) {
          throw new Error('studioStylePreset.create is not supported by provided db client');
        }
        await tx.studioStylePreset.create({
          data: {
            id: style.id,
            slug: style.slug,
            name: style.name,
            category: style.category,
            detailsStyle: style.detailsStyle,
            suitableFor: style.suitableFor,
            moodTags: style.moodTags,
            colorPalette: style.colorPalette,
            lighting: style.lighting,
            masterPrompt: style.masterPrompt,
            negativePrompt: style.negativePrompt,
            composition: style.composition,
            output: style.output,
            previewImage: style.previewImage,
            referenceImages: style.referenceImages,
            metadata: style.metadata as unknown as Prisma.InputJsonValue,
            version: style.version,
            isActive: style.isActive,
          },
        });
        stylesCreated++;
      }
    }

    // 3. Insert Moods
    let moodsCreated = 0;
    for (const mood of library.moods) {
      const planItem = plan.moods.items.find(i => i.id === mood.id);
      if (planItem?.action === 'create') {
        if (!tx.studioVisualMood.create) {
          throw new Error('studioVisualMood.create is not supported by provided db client');
        }
        await tx.studioVisualMood.create({
          data: {
            id: mood.id,
            slug: mood.slug,
            sourceKey: mood.sourceKey,
            sourceId: mood.sourceId,
            name: mood.name,
            groupName: mood.groupName,
            descriptionVi: mood.descriptionVi,
            keywordsEn: mood.keywordsEn,
            pacing: mood.pacing,
            musicDirection: mood.musicDirection,
            suitableFor: mood.suitableFor,
            moodPromptEn: mood.moodPromptEn,
            sourceImagePath: mood.sourceImagePath,
            metadata: mood.metadata as unknown as Prisma.InputJsonValue,
            version: mood.version,
            isActive: mood.isActive,
          },
        });
        moodsCreated++;
      }
    }

    // 4. Insert Presets
    let presetsCreated = 0;
    for (const preset of library.presets) {
      const planItem = plan.presets.items.find(i => i.id === preset.id);
      if (planItem?.action === 'create') {
        if (!tx.studioVisualCombinationPreset.create) {
          throw new Error('studioVisualCombinationPreset.create is not supported by provided db client');
        }
        await tx.studioVisualCombinationPreset.create({
          data: {
            id: preset.id,
            slug: preset.slug,
            sourceKey: preset.sourceKey,
            sourceId: preset.sourceId,
            name: preset.name,
            style: { connect: { id: preset.styleId } },
            mood: { connect: { id: preset.moodId } },
            descriptionVi: preset.descriptionVi,
            suitableFor: preset.suitableFor,
            paletteDescription: preset.paletteDescription,
            lighting: preset.lighting,
            cameraMotion: preset.cameraMotion,
            texture: preset.texture,
            pacing: preset.pacing,
            musicDirection: preset.musicDirection,
            promptEn: preset.promptEn,
            negativePromptEn: preset.negativePromptEn,
            recommendedShotSeconds: preset.recommendedShotSeconds,
            recommendedVideoSeconds: preset.recommendedVideoSeconds,
            aspectRatios: preset.aspectRatios,
            sourceImagePath: preset.sourceImagePath,
            metadata: preset.metadata as unknown as Prisma.InputJsonValue,
            version: preset.version,
            isActive: preset.isActive,
          },
        });
        presetsCreated++;
      }
    }

    return {
      success: true,
      appliedAt,
      stylesCreated,
      stylesUnchanged: plan.styles.unchangedCount,
      moodsCreated,
      moodsUnchanged: plan.moods.unchangedCount,
      presetsCreated,
      presetsUnchanged: plan.presets.unchangedCount,
      totalCreated: stylesCreated + moodsCreated + presetsCreated,
      totalUnchanged: plan.totalCounts.unchanged,
      plan,
    };
  };

  if (typeof db.$transaction !== 'function') {
    throw new Error('applyVisualLibraryImport requires a db client with $transaction; refusing non-atomic import');
  }
  try {
    // 105 sequential inserts at Serializable can exceed Prisma's 5s default.
    const res = await db.$transaction(executeInTx, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      timeout: 60_000,
      maxWait: 10_000,
    });
    return res as VisualLibraryImportResult;
  } catch (err: unknown) {
    if (err instanceof VisualLibraryImportError) {
      throw err;
    }
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Visual library import transaction failed and was rolled back: ${message}`, { cause: err });
  }
}
