import { createHash } from 'node:crypto';
import {
  STYLE_GROUP_TO_CATEGORY,
  VISUAL_LIBRARY_IMPORTER_VERSION,
  VISUAL_LIBRARY_NAMESPACE,
  type NormalizedMood,
  type NormalizedPreset,
  type NormalizedStyle,
  type NormalizedVisualLibrary,
  type RawSourceMood,
  type RawSourcePreset,
  type RawSourceStyle,
  type RawVisualLibraryInput,
  type VisualLibraryMappings,
} from './types';

/**
 * Strips Vietnamese diacritics and converts string to lowercase kebab-case.
 */
export function toKebabCase(str: string): string {
  return str
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildStyleId(sourceId: string): string {
  return `avlib-style-${sourceId.toLowerCase()}`;
}

export function buildMoodId(sourceId: string): string {
  return `avlib-mood-${sourceId.toLowerCase()}`;
}

export function buildPresetId(sourceId: string): string {
  return `avlib-preset-${sourceId.toLowerCase()}`;
}

export function buildStyleSlug(sourceId: string, name: string): string {
  return `avlib-${sourceId.toLowerCase()}-${toKebabCase(name)}`;
}

export function buildMoodSlug(sourceId: string, name: string): string {
  return `avlib-${sourceId.toLowerCase()}-${toKebabCase(name)}`;
}

export function buildPresetSlug(sourceId: string, name: string): string {
  return `avlib-${sourceId.toLowerCase()}-${toKebabCase(name)}`;
}

/**
 * Validates that an image path is a safe relative path.
 * Rejects absolute POSIX/Windows/UNC, URLs, drive-relative paths, and traversal (including backslashes).
 */
export function validateRelativeImagePath(imagePath: unknown, fieldName = 'image_path'): string {
  if (typeof imagePath !== 'string' || imagePath.trim() === '') {
    throw new Error(`Invalid ${fieldName}: must be a non-empty string`);
  }
  const trimmed = imagePath.trim();
  if (trimmed.includes('\\')) {
    throw new Error(`Invalid ${fieldName}: path cannot contain backslashes: "${trimmed}"`);
  }
  if (trimmed.includes('..')) {
    throw new Error(`Invalid ${fieldName}: path cannot contain traversal (".."): "${trimmed}"`);
  }
  if (trimmed.startsWith('//') || trimmed.startsWith('\\\\')) {
    throw new Error(`Invalid ${fieldName}: path cannot be UNC path: "${trimmed}"`);
  }
  if (trimmed.startsWith('/')) {
    throw new Error(`Invalid ${fieldName}: path cannot be absolute: "${trimmed}"`);
  }
  if (/^[a-zA-Z]:/.test(trimmed)) {
    throw new Error(`Invalid ${fieldName}: path cannot contain drive letter or drive-relative path: "${trimmed}"`);
  }
  if (trimmed.includes('://') || /^(https?|file|ftp):/i.test(trimmed)) {
    throw new Error(`Invalid ${fieldName}: path cannot be a URL: "${trimmed}"`);
  }
  return imagePath;
}

/**
 * Deterministic JSON serialization: recursively sorts object keys and preserves array order.
 */
export function canonicalJsonStringify(val: unknown): string {
  if (val === null || typeof val !== 'object') {
    return JSON.stringify(val);
  }
  if (Array.isArray(val)) {
    return '[' + val.map(canonicalJsonStringify).join(',') + ']';
  }
  const obj = val as Record<string, unknown>;
  const sortedKeys = Object.keys(obj).sort();
  const entries = sortedKeys.map(key => JSON.stringify(key) + ':' + canonicalJsonStringify(obj[key]));
  return '{' + entries.join(',') + '}';
}

export function computeSha256(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

export function computeCanonicalChecksum(val: unknown): string {
  return computeSha256(canonicalJsonStringify(val));
}

function splitList(val: string, delimiter: string | RegExp = ','): string[] {
  return val
    .split(delimiter)
    .map(s => s.trim())
    .filter(Boolean);
}

function assertString(val: unknown, name: string, recordId: string): string {
  if (typeof val !== 'string' || val.trim() === '') {
    throw new Error(`Record ${recordId} field "${name}" must be a non-empty string`);
  }
  return val;
}

function validateStyleRecord(item: unknown, index: number): RawSourceStyle {
  if (!item || typeof item !== 'object') {
    throw new Error(`Style at index ${index} must be an object`);
  }
  const raw = item as Record<string, unknown>;
  const id = assertString(raw.id, 'id', `index ${index}`);
  if (!/^S\d{3}$/.test(id)) {
    throw new Error(`Style id "${id}" must follow pattern S001..S050`);
  }
  const name = assertString(raw.name, 'name', id);
  const group_name = assertString(raw.group_name, 'group_name', id);
  if (!Object.hasOwn(STYLE_GROUP_TO_CATEGORY, group_name)) {
    throw new Error(`Style ${id} has unknown group_name "${group_name}"`);
  }
  const description_vi = assertString(raw.description_vi, 'description_vi', id);
  const suitable_for_vi = assertString(raw.suitable_for_vi, 'suitable_for_vi', id);
  const color_palette = assertString(raw.color_palette, 'color_palette', id);
  const lighting = assertString(raw.lighting, 'lighting', id);
  const camera_motion = assertString(raw.camera_motion, 'camera_motion', id);
  const texture = assertString(raw.texture, 'texture', id);
  const style_prompt_en = assertString(raw.style_prompt_en, 'style_prompt_en', id);
  const negative_prompt_en = assertString(raw.negative_prompt_en, 'negative_prompt_en', id);
  const aspect_ratios = assertString(raw.aspect_ratios, 'aspect_ratios', id);
  const duration_seconds = assertString(raw.duration_seconds, 'duration_seconds', id);
  const image_path = validateRelativeImagePath(raw.image_path, `style ${id} image_path`);

  return {
    ...raw,
    id,
    name,
    group_name,
    description_vi,
    suitable_for_vi,
    color_palette,
    lighting,
    camera_motion,
    texture,
    style_prompt_en,
    negative_prompt_en,
    aspect_ratios,
    duration_seconds,
    image_path,
  };
}

function validateMoodRecord(item: unknown, index: number): RawSourceMood {
  if (!item || typeof item !== 'object') {
    throw new Error(`Mood at index ${index} must be an object`);
  }
  const raw = item as Record<string, unknown>;
  const id = assertString(raw.id, 'id', `index ${index}`);
  if (!/^M\d{3}$/.test(id)) {
    throw new Error(`Mood id "${id}" must follow pattern M001..M040`);
  }
  const name = assertString(raw.name, 'name', id);
  const group_name = assertString(raw.group_name, 'group_name', id);
  const description_vi = assertString(raw.description_vi, 'description_vi', id);
  const keywords_en = assertString(raw.keywords_en, 'keywords_en', id);
  const pacing = assertString(raw.pacing, 'pacing', id);
  const music_direction = assertString(raw.music_direction, 'music_direction', id);
  const suitable_for_vi = assertString(raw.suitable_for_vi, 'suitable_for_vi', id);
  const mood_prompt_en = assertString(raw.mood_prompt_en, 'mood_prompt_en', id);
  const image_path = validateRelativeImagePath(raw.image_path, `mood ${id} image_path`);

  return {
    ...raw,
    id,
    name,
    group_name,
    description_vi,
    keywords_en,
    pacing,
    music_direction,
    suitable_for_vi,
    mood_prompt_en,
    image_path,
  };
}

function validatePresetRecord(item: unknown, index: number): RawSourcePreset {
  if (!item || typeof item !== 'object') {
    throw new Error(`Preset at index ${index} must be an object`);
  }
  const raw = item as Record<string, unknown>;
  const id = assertString(raw.id, 'id', `index ${index}`);
  if (!/^P\d{3}$/.test(id)) {
    throw new Error(`Preset id "${id}" must follow pattern P001..P015`);
  }
  const name = assertString(raw.name, 'name', id);
  const style_id = assertString(raw.style_id, 'style_id', id);
  const mood_id = assertString(raw.mood_id, 'mood_id', id);
  const style_name = assertString(raw.style_name, 'style_name', id);
  const mood_name = assertString(raw.mood_name, 'mood_name', id);
  const description_vi = assertString(raw.description_vi, 'description_vi', id);
  const suitable_for_vi = assertString(raw.suitable_for_vi, 'suitable_for_vi', id);
  const color_palette = assertString(raw.color_palette, 'color_palette', id);
  const lighting = assertString(raw.lighting, 'lighting', id);
  const camera_motion = assertString(raw.camera_motion, 'camera_motion', id);
  const texture = assertString(raw.texture, 'texture', id);
  const pacing = assertString(raw.pacing, 'pacing', id);
  const music_direction = assertString(raw.music_direction, 'music_direction', id);
  const prompt_en = assertString(raw.prompt_en, 'prompt_en', id);
  const negative_prompt_en = assertString(raw.negative_prompt_en, 'negative_prompt_en', id);
  const recommended_shot_seconds = assertString(raw.recommended_shot_seconds, 'recommended_shot_seconds', id);
  const recommended_video_seconds = assertString(raw.recommended_video_seconds, 'recommended_video_seconds', id);
  const aspect_ratios = assertString(raw.aspect_ratios, 'aspect_ratios', id);
  const image_path = validateRelativeImagePath(raw.image_path, `preset ${id} image_path`);

  return {
    ...raw,
    id,
    name,
    style_id,
    mood_id,
    style_name,
    mood_name,
    description_vi,
    suitable_for_vi,
    color_palette,
    lighting,
    camera_motion,
    texture,
    pacing,
    music_direction,
    prompt_en,
    negative_prompt_en,
    recommended_shot_seconds,
    recommended_video_seconds,
    aspect_ratios,
    image_path,
  };
}

/**
 * Normalizes and runtime-validates raw visual library inputs.
 * Ensures exactly 50 styles (S001..S050), 40 moods (M001..M040), and 15 presets (P001..P015).
 * Validates all FK relations, category mappings, relative image paths, and generates canonical checksums.
 */
export function normalizeVisualLibrary(input: unknown): NormalizedVisualLibrary {
  if (!input || typeof input !== 'object') {
    throw new Error('Input to normalizeVisualLibrary must be an object with styles, moods, and presets');
  }
  const rawInput = input as Partial<RawVisualLibraryInput>;

  if (!Array.isArray(rawInput.styles)) {
    throw new Error('input.styles must be an array');
  }
  if (!Array.isArray(rawInput.moods)) {
    throw new Error('input.moods must be an array');
  }
  if (!Array.isArray(rawInput.presets)) {
    throw new Error('input.presets must be an array');
  }

  if (rawInput.styles.length !== 50) {
    throw new Error(`Expected exactly 50 styles, got ${rawInput.styles.length}`);
  }
  if (rawInput.moods.length !== 40) {
    throw new Error(`Expected exactly 40 moods, got ${rawInput.moods.length}`);
  }
  if (rawInput.presets.length !== 15) {
    throw new Error(`Expected exactly 15 presets, got ${rawInput.presets.length}`);
  }

  // 1. Validate and map Styles
  const rawStyles = rawInput.styles.map((s, idx) => validateStyleRecord(s, idx));
  const styleIdSet = new Set<string>();
  const styleMap = new Map<string, RawSourceStyle>();
  for (const s of rawStyles) {
    if (styleIdSet.has(s.id)) {
      throw new Error(`Duplicate style ID detected: ${s.id}`);
    }
    styleIdSet.add(s.id);
    styleMap.set(s.id, s);
  }
  for (let i = 1; i <= 50; i++) {
    const expectedId = `S${String(i).padStart(3, '0')}`;
    if (!styleIdSet.has(expectedId)) {
      throw new Error(`Missing expected style ID: ${expectedId}`);
    }
  }

  // 2. Validate and map Moods
  const rawMoods = rawInput.moods.map((m, idx) => validateMoodRecord(m, idx));
  const moodIdSet = new Set<string>();
  const moodMap = new Map<string, RawSourceMood>();
  for (const m of rawMoods) {
    if (moodIdSet.has(m.id)) {
      throw new Error(`Duplicate mood ID detected: ${m.id}`);
    }
    moodIdSet.add(m.id);
    moodMap.set(m.id, m);
  }
  for (let i = 1; i <= 40; i++) {
    const expectedId = `M${String(i).padStart(3, '0')}`;
    if (!moodIdSet.has(expectedId)) {
      throw new Error(`Missing expected mood ID: ${expectedId}`);
    }
  }

  // 3. Validate and map Presets
  const rawPresets = rawInput.presets.map((p, idx) => validatePresetRecord(p, idx));
  const presetIdSet = new Set<string>();
  for (const p of rawPresets) {
    if (presetIdSet.has(p.id)) {
      throw new Error(`Duplicate preset ID detected: ${p.id}`);
    }
    presetIdSet.add(p.id);

    // FK validations
    const targetStyle = styleMap.get(p.style_id);
    if (!targetStyle) {
      throw new Error(`Preset ${p.id} references non-existent style_id "${p.style_id}"`);
    }
    if (targetStyle.name !== p.style_name) {
      throw new Error(
        `Preset ${p.id} style_name mismatch: preset has "${p.style_name}" but style ${p.style_id} is named "${targetStyle.name}"`
      );
    }

    const targetMood = moodMap.get(p.mood_id);
    if (!targetMood) {
      throw new Error(`Preset ${p.id} references non-existent mood_id "${p.mood_id}"`);
    }
    if (targetMood.name !== p.mood_name) {
      throw new Error(
        `Preset ${p.id} mood_name mismatch: preset has "${p.mood_name}" but mood ${p.mood_id} is named "${targetMood.name}"`
      );
    }
  }
  for (let i = 1; i <= 15; i++) {
    const expectedId = `P${String(i).padStart(3, '0')}`;
    if (!presetIdSet.has(expectedId)) {
      throw new Error(`Missing expected preset ID: ${expectedId}`);
    }
  }

  // 4. Construct normalized Styles
  const normalizedStyles: NormalizedStyle[] = rawStyles.map(s => {
    const id = buildStyleId(s.id);
    const slug = buildStyleSlug(s.id, s.name);
    const category = STYLE_GROUP_TO_CATEGORY[s.group_name];
    const suitableFor = splitList(s.suitable_for_vi);
    const aspectRatios = splitList(s.aspect_ratios, '|');
    const sourceChecksum = computeCanonicalChecksum(s);

    const contentForFingerprint = {
      name: s.name,
      category,
      detailsStyle: s.description_vi,
      suitableFor,
      lighting: s.lighting,
      masterPrompt: s.style_prompt_en,
      negativePrompt: s.negative_prompt_en,
      output: { aspectRatios },
      paletteDescription: s.color_palette,
      cameraMotion: s.camera_motion,
      texture: s.texture,
      durationSeconds: s.duration_seconds,
      sourceImagePath: s.image_path,
    };
    const importedContentChecksum = computeCanonicalChecksum(contentForFingerprint);

    return {
      id,
      slug,
      name: s.name,
      category,
      detailsStyle: s.description_vi,
      suitableFor,
      moodTags: [],
      colorPalette: [],
      lighting: s.lighting,
      masterPrompt: s.style_prompt_en,
      negativePrompt: s.negative_prompt_en,
      composition: null,
      output: { aspectRatios },
      previewImage: '',
      referenceImages: [],
      metadata: {
        sourceKey: VISUAL_LIBRARY_NAMESPACE,
        sourceId: s.id,
        importerVersion: VISUAL_LIBRARY_IMPORTER_VERSION,
        sourceChecksum,
        importedContentChecksum,
        rawSource: s,
        paletteDescription: s.color_palette,
        sourceImagePath: s.image_path,
        previewStatus: 'not-copied',
        cameraMotion: s.camera_motion,
        texture: s.texture,
        durationSeconds: s.duration_seconds,
        sourceGroupName: s.group_name,
      },
      version: 1,
      isActive: true,
    };
  });

  // 5. Construct normalized Moods
  const normalizedMoods: NormalizedMood[] = rawMoods.map(m => {
    const id = buildMoodId(m.id);
    const slug = buildMoodSlug(m.id, m.name);
    const keywordsEn = splitList(m.keywords_en);
    const suitableFor = splitList(m.suitable_for_vi);
    const sourceChecksum = computeCanonicalChecksum(m);

    const contentForFingerprint = {
      name: m.name,
      groupName: m.group_name,
      descriptionVi: m.description_vi,
      keywordsEn,
      pacing: m.pacing,
      musicDirection: m.music_direction,
      suitableFor,
      moodPromptEn: m.mood_prompt_en,
      sourceImagePath: m.image_path,
    };
    const importedContentChecksum = computeCanonicalChecksum(contentForFingerprint);

    return {
      id,
      slug,
      sourceKey: VISUAL_LIBRARY_NAMESPACE,
      sourceId: m.id,
      name: m.name,
      groupName: m.group_name,
      descriptionVi: m.description_vi,
      keywordsEn,
      pacing: m.pacing,
      musicDirection: m.music_direction,
      suitableFor,
      moodPromptEn: m.mood_prompt_en,
      sourceImagePath: m.image_path,
      metadata: {
        sourceKey: VISUAL_LIBRARY_NAMESPACE,
        sourceId: m.id,
        importerVersion: VISUAL_LIBRARY_IMPORTER_VERSION,
        sourceChecksum,
        importedContentChecksum,
        rawSource: m,
        previewStatus: 'not-copied',
      },
      version: 1,
      isActive: true,
    };
  });

  // 6. Construct normalized Presets
  const normalizedPresets: NormalizedPreset[] = rawPresets.map(p => {
    const id = buildPresetId(p.id);
    const slug = buildPresetSlug(p.id, p.name);
    const styleId = buildStyleId(p.style_id);
    const moodId = buildMoodId(p.mood_id);
    const suitableFor = splitList(p.suitable_for_vi);
    const aspectRatios = splitList(p.aspect_ratios, '|');
    const sourceChecksum = computeCanonicalChecksum(p);

    const contentForFingerprint = {
      name: p.name,
      styleId,
      moodId,
      descriptionVi: p.description_vi,
      suitableFor,
      paletteDescription: p.color_palette,
      lighting: p.lighting,
      cameraMotion: p.camera_motion,
      texture: p.texture,
      pacing: p.pacing,
      musicDirection: p.music_direction,
      promptEn: p.prompt_en,
      negativePromptEn: p.negative_prompt_en,
      recommendedShotSeconds: p.recommended_shot_seconds,
      recommendedVideoSeconds: p.recommended_video_seconds,
      aspectRatios,
      sourceImagePath: p.image_path,
    };
    const importedContentChecksum = computeCanonicalChecksum(contentForFingerprint);

    return {
      id,
      slug,
      sourceKey: VISUAL_LIBRARY_NAMESPACE,
      sourceId: p.id,
      name: p.name,
      styleId,
      moodId,
      descriptionVi: p.description_vi,
      suitableFor,
      paletteDescription: p.color_palette,
      lighting: p.lighting,
      cameraMotion: p.camera_motion,
      texture: p.texture,
      pacing: p.pacing,
      musicDirection: p.music_direction,
      promptEn: p.prompt_en,
      negativePromptEn: p.negative_prompt_en,
      recommendedShotSeconds: p.recommended_shot_seconds,
      recommendedVideoSeconds: p.recommended_video_seconds,
      aspectRatios,
      sourceImagePath: p.image_path,
      metadata: {
        sourceKey: VISUAL_LIBRARY_NAMESPACE,
        sourceId: p.id,
        importerVersion: VISUAL_LIBRARY_IMPORTER_VERSION,
        sourceChecksum,
        importedContentChecksum,
        rawSource: p,
        previewStatus: 'not-copied',
        sourceStyleId: p.style_id,
        sourceMoodId: p.mood_id,
        sourceStyleName: p.style_name,
        sourceMoodName: p.mood_name,
      },
      version: 1,
      isActive: true,
    };
  });

  // 7. Mappings
  const mappings: VisualLibraryMappings = {
    styleIdToSlug: Object.fromEntries(normalizedStyles.map(s => [s.id, s.slug])),
    moodIdToSlug: Object.fromEntries(normalizedMoods.map(m => [m.id, m.slug])),
    presetIdToSlug: Object.fromEntries(normalizedPresets.map(p => [p.id, p.slug])),
    sourceStyleIdToAppId: Object.fromEntries(rawStyles.map(s => [s.id, buildStyleId(s.id)])),
    sourceMoodIdToAppId: Object.fromEntries(rawMoods.map(m => [m.id, buildMoodId(m.id)])),
    sourcePresetIdToAppId: Object.fromEntries(rawPresets.map(p => [p.id, buildPresetId(p.id)])),
  };

  const stylesChecksum = computeCanonicalChecksum(rawStyles);
  const moodsChecksum = computeCanonicalChecksum(rawMoods);
  const presetsChecksum = computeCanonicalChecksum(rawPresets);
  const overallChecksum = computeCanonicalChecksum({
    styles: rawStyles,
    moods: rawMoods,
    presets: rawPresets,
  });

  return {
    styles: normalizedStyles,
    moods: normalizedMoods,
    presets: normalizedPresets,
    mappings,
    counts: {
      styles: normalizedStyles.length,
      moods: normalizedMoods.length,
      presets: normalizedPresets.length,
    },
    sourceChecksums: {
      styles: stylesChecksum,
      moods: moodsChecksum,
      presets: presetsChecksum,
      overall: overallChecksum,
    },
  };
}
