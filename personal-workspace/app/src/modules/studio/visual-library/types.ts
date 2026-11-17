/**
 * Contracts and data structures for Studio Visual Library (Style, Mood, Combination Preset).
 * Pure TypeScript definitions independent of Prisma runtime.
 */

export const VISUAL_LIBRARY_NAMESPACE = 'ai-video-styles-moods-presets-db';
export const VISUAL_LIBRARY_IMPORTER_VERSION = 1;

export const STYLE_GROUP_TO_CATEGORY: Record<string, string> = {
  'Cinematic & Film': 'cinematic-film',
  '2D Animation & Illustration': 'animation-2d',
  'Nature & Landscape': 'nature-landscape',
  'Surrealism & Artistic': 'surreal-artistic',
  '3D Animation & Fantasy': 'animation-3d',
  'Modern Digital & Futuristic': 'digital-futuristic',
  'Retro & Nostalgic': 'retro-nostalgic',
  'Dark & Experimental': 'dark-experimental',
};

export interface RawSourceStyle {
  id: string;
  name: string;
  group_name: string;
  description_vi: string;
  suitable_for_vi: string;
  color_palette: string;
  lighting: string;
  camera_motion: string;
  texture: string;
  style_prompt_en: string;
  negative_prompt_en: string;
  aspect_ratios: string;
  duration_seconds: string;
  image_path: string;
}

export interface RawSourceMood {
  id: string;
  name: string;
  group_name: string;
  description_vi: string;
  keywords_en: string;
  pacing: string;
  music_direction: string;
  suitable_for_vi: string;
  mood_prompt_en: string;
  image_path: string;
}

export interface RawSourcePreset {
  id: string;
  name: string;
  style_id: string;
  mood_id: string;
  style_name: string;
  mood_name: string;
  description_vi: string;
  suitable_for_vi: string;
  color_palette: string;
  lighting: string;
  camera_motion: string;
  texture: string;
  pacing: string;
  music_direction: string;
  prompt_en: string;
  negative_prompt_en: string;
  recommended_shot_seconds: string;
  recommended_video_seconds: string;
  aspect_ratios: string;
  image_path: string;
}

export interface NormalizedStyleMetadata {
  sourceKey: string;
  sourceId: string;
  importerVersion: number;
  sourceChecksum: string;
  importedContentChecksum: string;
  rawSource: RawSourceStyle;
  paletteDescription: string;
  sourceImagePath: string;
  previewStatus: 'not-copied';
  cameraMotion: string;
  texture: string;
  durationSeconds: string;
  sourceGroupName: string;
}

export interface NormalizedStyle {
  id: string;
  slug: string;
  name: string;
  category: string;
  detailsStyle: string;
  suitableFor: string[];
  moodTags: string[];
  colorPalette: string[];
  lighting: string;
  masterPrompt: string;
  negativePrompt: string;
  composition: null;
  output: {
    aspectRatios: string[];
  };
  previewImage: string;
  referenceImages: string[];
  metadata: NormalizedStyleMetadata;
  version: number;
  isActive: boolean;
}

export interface NormalizedMoodMetadata {
  sourceKey: string;
  sourceId: string;
  importerVersion: number;
  sourceChecksum: string;
  importedContentChecksum: string;
  rawSource: RawSourceMood;
  previewStatus: 'not-copied';
}

export interface NormalizedMood {
  id: string;
  slug: string;
  sourceKey: string;
  sourceId: string;
  name: string;
  groupName: string;
  descriptionVi: string;
  keywordsEn: string[];
  pacing: string;
  musicDirection: string;
  suitableFor: string[];
  moodPromptEn: string;
  sourceImagePath: string;
  metadata: NormalizedMoodMetadata;
  version: number;
  isActive: boolean;
}

export interface NormalizedPresetMetadata {
  sourceKey: string;
  sourceId: string;
  importerVersion: number;
  sourceChecksum: string;
  importedContentChecksum: string;
  rawSource: RawSourcePreset;
  previewStatus: 'not-copied';
  sourceStyleId: string;
  sourceMoodId: string;
  sourceStyleName: string;
  sourceMoodName: string;
}

export interface NormalizedPreset {
  id: string;
  slug: string;
  sourceKey: string;
  sourceId: string;
  name: string;
  styleId: string;
  moodId: string;
  descriptionVi: string;
  suitableFor: string[];
  paletteDescription: string;
  lighting: string;
  cameraMotion: string;
  texture: string;
  pacing: string;
  musicDirection: string;
  promptEn: string;
  negativePromptEn: string;
  recommendedShotSeconds: string;
  recommendedVideoSeconds: string;
  aspectRatios: string[];
  sourceImagePath: string;
  metadata: NormalizedPresetMetadata;
  version: number;
  isActive: boolean;
}

export interface VisualLibraryMappings {
  styleIdToSlug: Record<string, string>;
  moodIdToSlug: Record<string, string>;
  presetIdToSlug: Record<string, string>;
  sourceStyleIdToAppId: Record<string, string>;
  sourceMoodIdToAppId: Record<string, string>;
  sourcePresetIdToAppId: Record<string, string>;
}

export interface VisualLibraryCounts {
  styles: number;
  moods: number;
  presets: number;
}

export interface VisualLibrarySourceChecksums {
  styles: string;
  moods: string;
  presets: string;
  overall: string;
}

export interface NormalizedVisualLibrary {
  styles: NormalizedStyle[];
  moods: NormalizedMood[];
  presets: NormalizedPreset[];
  mappings: VisualLibraryMappings;
  counts: VisualLibraryCounts;
  sourceChecksums: VisualLibrarySourceChecksums;
}

export interface RawVisualLibraryInput {
  styles: unknown;
  moods: unknown;
  presets: unknown;
}
