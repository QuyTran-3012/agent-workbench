import { describe, expect, it } from 'vitest';
import {
  buildMoodId,
  buildMoodSlug,
  buildPresetId,
  buildPresetSlug,
  buildStyleId,
  buildStyleSlug,
  canonicalJsonStringify,
  computeCanonicalChecksum,
  normalizeVisualLibrary,
  toKebabCase,
  validateRelativeImagePath,
} from './normalize';
import {
  STYLE_GROUP_TO_CATEGORY,
  VISUAL_LIBRARY_IMPORTER_VERSION,
  VISUAL_LIBRARY_NAMESPACE,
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
      if (id === 'S011') name = 'Bright Cinematic 2D'; // Same name as old DB item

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
        aspect_ratios: '9:16|16:9|1:1',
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

describe('normalizeVisualLibrary', () => {
  it('normalizes full synthetic 50/40/15 dataset with all mappings and raw sources intact', () => {
    const rawStyles = createSyntheticStyles();
    const rawMoods = createSyntheticMoods();
    const rawPresets = createSyntheticPresets(rawStyles, rawMoods);

    const result = normalizeVisualLibrary({
      styles: rawStyles,
      moods: rawMoods,
      presets: rawPresets,
    });

    expect(result.counts.styles).toBe(50);
    expect(result.counts.moods).toBe(40);
    expect(result.counts.presets).toBe(15);
    expect(result.styles).toHaveLength(50);
    expect(result.moods).toHaveLength(40);
    expect(result.presets).toHaveLength(15);

    // Verify all 8 categories exist
    const categoriesPresent = new Set(result.styles.map(s => s.category));
    expect(categoriesPresent.size).toBe(8);
    for (const cat of Object.values(STYLE_GROUP_TO_CATEGORY)) {
      expect(categoriesPresent.has(cat)).toBe(true);
    }

    // Check style IDs, slug and rawSource preservation
    const s001 = result.styles[0]!;
    expect(s001.id).toBe('avlib-style-s001');
    expect(s001.slug).toBe('avlib-s001-cinematic-realism');
    expect(s001.metadata.sourceKey).toBe(VISUAL_LIBRARY_NAMESPACE);
    expect(s001.metadata.sourceId).toBe('S001');
    expect(s001.metadata.importerVersion).toBe(VISUAL_LIBRARY_IMPORTER_VERSION);
    expect(s001.metadata.rawSource).toEqual(rawStyles[0]);
    expect(s001.metadata.previewStatus).toBe('not-copied');
    expect(s001.previewImage).toBe('');
    expect(s001.composition).toBeNull();

    // Check colorPalette is empty array and paletteDescription is text
    expect(s001.colorPalette).toEqual([]);
    expect(s001.metadata.paletteDescription).toBe('warm amber, deep teal shadows');

    // Check same name style (S011 vs S01) is not merged
    const s011 = result.styles.find(s => s.metadata.sourceId === 'S011')!;
    expect(s011.name).toBe('Bright Cinematic 2D');
    expect(s011.id).toBe('avlib-style-s011');
    expect(s011.slug).toBe('avlib-s011-bright-cinematic-2d');
    expect(s011.category).toBe('animation-2d');

    // Check mood normalization
    const m001 = result.moods[0]!;
    expect(m001.id).toBe('avlib-mood-m001');
    expect(m001.slug).toBe('avlib-m001-peaceful');
    expect(m001.metadata.rawSource).toEqual(rawMoods[0]);

    // Check preset normalization and override retention
    const p001 = result.presets[0]!;
    expect(p001.id).toBe('avlib-preset-p001');
    expect(p001.metadata.rawSource).toEqual(rawPresets[0]);
    expect(p001.paletteDescription).toBe('overridden palette description: soft blush, cream and teal');
    expect(p001.lighting).toBe('overridden diffused dawn light');
    expect(p001.cameraMotion).toBe('overridden gentle slow pan');
    expect(p001.texture).toBe('overridden soft matte bloom');
    expect(p001.styleId).toMatch(/^avlib-style-s\d{3}$/);
    expect(p001.moodId).toMatch(/^avlib-mood-m\d{3}$/);

    // Check mappings
    expect(Object.keys(result.mappings.styleIdToSlug)).toHaveLength(50);
    expect(Object.keys(result.mappings.moodIdToSlug)).toHaveLength(40);
    expect(Object.keys(result.mappings.presetIdToSlug)).toHaveLength(15);
    expect(result.mappings.sourceStyleIdToAppId['S001']).toBe('avlib-style-s001');
    expect(result.mappings.sourceMoodIdToAppId['M001']).toBe('avlib-mood-m001');
    expect(result.mappings.sourcePresetIdToAppId['P001']).toBe('avlib-preset-p001');

    // Check checksums presence
    expect(result.sourceChecksums.styles).toMatch(/^[a-f0-9]{64}$/);
    expect(result.sourceChecksums.moods).toMatch(/^[a-f0-9]{64}$/);
    expect(result.sourceChecksums.presets).toMatch(/^[a-f0-9]{64}$/);
    expect(result.sourceChecksums.overall).toMatch(/^[a-f0-9]{64}$/);
  });

  describe('canonicalJsonStringify and checksum stability', () => {
    it('produces identical string and checksum regardless of object key order', () => {
      const obj1 = { z: 1, a: 2, m: { b: 3, a: 4 } };
      const obj2 = { a: 2, m: { a: 4, b: 3 }, z: 1 };

      const str1 = canonicalJsonStringify(obj1);
      const str2 = canonicalJsonStringify(obj2);

      expect(str1).toBe(str2);
      expect(str1).toBe('{"a":2,"m":{"a":4,"b":3},"z":1}');
      expect(computeCanonicalChecksum(obj1)).toBe(computeCanonicalChecksum(obj2));
    });

    it('preserves array element order and alters checksum if array order changes', () => {
      const arr1 = [1, 2, 3];
      const arr2 = [3, 2, 1];

      expect(canonicalJsonStringify(arr1)).toBe('[1,2,3]');
      expect(canonicalJsonStringify(arr2)).toBe('[3,2,1]');
      expect(computeCanonicalChecksum(arr1)).not.toBe(computeCanonicalChecksum(arr2));
    });

    it('changes checksum when any data field is altered', () => {
      const base = { id: 'S001', name: 'Cinematic' };
      const modified = { id: 'S001', name: 'Cinematic Updated' };

      expect(computeCanonicalChecksum(base)).not.toBe(computeCanonicalChecksum(modified));
    });
  });

  describe('helper builders', () => {
    it('builds slugs and IDs with proper formatting and kebab-casing', () => {
      expect(buildStyleId('S011')).toBe('avlib-style-s011');
      expect(buildMoodId('M001')).toBe('avlib-mood-m001');
      expect(buildPresetId('P005')).toBe('avlib-preset-p005');

      expect(buildStyleSlug('S011', 'Bright Cinematic 2D')).toBe('avlib-s011-bright-cinematic-2d');
      expect(buildMoodSlug('M001', 'Peaceful')).toBe('avlib-m001-peaceful');
      expect(buildPresetSlug('P001', 'Dreamy Pastel Romance')).toBe('avlib-p001-dreamy-pastel-romance');

      expect(toKebabCase('Động Lực & Cảm Hứng!')).toBe('dong-luc-cam-hung');
    });
  });

  describe('validateRelativeImagePath', () => {
    it('accepts safe relative paths', () => {
      expect(validateRelativeImagePath('images/styles/S001_cinematic.jpg')).toBe(
        'images/styles/S001_cinematic.jpg'
      );
      expect(validateRelativeImagePath('sub/dir/img.png')).toBe('sub/dir/img.png');
    });

    it('rejects absolute POSIX paths', () => {
      expect(() => validateRelativeImagePath('/images/styles/S001.jpg')).toThrow(/cannot be absolute/);
    });

    it('rejects backslashes and Windows path separators', () => {
      expect(() => validateRelativeImagePath('images\\styles\\S001.jpg')).toThrow(/cannot contain backslashes/);
    });

    it('rejects traversal attempts', () => {
      expect(() => validateRelativeImagePath('images/../../etc/passwd')).toThrow(/traversal/);
      expect(() => validateRelativeImagePath('../S001.jpg')).toThrow(/traversal/);
    });

    it('rejects Windows drive letters and drive-relative paths', () => {
      expect(() => validateRelativeImagePath('C:/images/S001.jpg')).toThrow(/drive letter/);
      expect(() => validateRelativeImagePath('D:images/S001.jpg')).toThrow(/drive letter/);
    });

    it('rejects UNC paths', () => {
      expect(() => validateRelativeImagePath('//server/share/S001.jpg')).toThrow(/UNC/);
    });

    it('rejects URLs', () => {
      expect(() => validateRelativeImagePath('http://example.com/S001.jpg')).toThrow(/URL/);
      expect(() => validateRelativeImagePath('https://example.com/S001.jpg')).toThrow(/URL/);
      expect(() => validateRelativeImagePath('file:///C:/S001.jpg')).toThrow(/URL/);
    });

    it('rejects empty or whitespace paths', () => {
      expect(() => validateRelativeImagePath('')).toThrow(/non-empty string/);
      expect(() => validateRelativeImagePath('   ')).toThrow(/non-empty string/);
      expect(() => validateRelativeImagePath(null)).toThrow(/non-empty string/);
    });
  });

  describe('validation failure modes', () => {
    it('preserves extra source fields, exact path text and their checksum contribution', () => {
      const styles = createSyntheticStyles();
      const moods = createSyntheticMoods();
      const presets = createSyntheticPresets(styles, moods);
      const original = normalizeVisualLibrary({ styles, moods, presets });
      const extended = {
        styles: styles.map((s, i) => i === 0 ? { ...s, image_path: ` ${s.image_path} `, extra: { note: 'style' } } : s),
        moods: moods.map((m, i) => i === 0 ? { ...m, extra: { note: 'mood' } } : m),
        presets: presets.map((p, i) => i === 0 ? { ...p, extra: { note: 'preset' } } : p),
      };
      const result = normalizeVisualLibrary(extended);
      expect(result.styles[0]!.metadata.rawSource).toEqual(extended.styles[0]);
      expect(result.moods[0]!.metadata.rawSource).toEqual(extended.moods[0]);
      expect(result.presets[0]!.metadata.rawSource).toEqual(extended.presets[0]);
      expect(result.styles[0]!.metadata.sourceChecksum).not.toBe(original.styles[0]!.metadata.sourceChecksum);
      expect(result.moods[0]!.metadata.sourceChecksum).not.toBe(original.moods[0]!.metadata.sourceChecksum);
      expect(result.presets[0]!.metadata.sourceChecksum).not.toBe(original.presets[0]!.metadata.sourceChecksum);
    });

    it.each(['constructor', 'toString', '__proto__'])('rejects inherited object key as group_name: %s', (group) => {
      const styles = createSyntheticStyles();
      styles[0]!.group_name = group;
      const moods = createSyntheticMoods();
      const presets = createSyntheticPresets(styles, moods);
      expect(() => normalizeVisualLibrary({ styles, moods, presets })).toThrow(/unknown group_name/);
    });

    it('fails if input is missing or not an object', () => {
      expect(() => normalizeVisualLibrary(null)).toThrow(/must be an object/);
      expect(() => normalizeVisualLibrary('string')).toThrow(/must be an object/);
    });

    it('fails if styles count is not 50', () => {
      const styles = createSyntheticStyles().slice(0, 49);
      const moods = createSyntheticMoods();
      const presets = createSyntheticPresets(createSyntheticStyles(), moods);

      expect(() => normalizeVisualLibrary({ styles, moods, presets })).toThrow(
        /Expected exactly 50 styles, got 49/
      );
    });

    it('fails if moods count is not 40', () => {
      const styles = createSyntheticStyles();
      const moods = createSyntheticMoods().slice(0, 39);
      const presets = createSyntheticPresets(styles, createSyntheticMoods());

      expect(() => normalizeVisualLibrary({ styles, moods, presets })).toThrow(
        /Expected exactly 40 moods, got 39/
      );
    });

    it('fails if presets count is not 15', () => {
      const styles = createSyntheticStyles();
      const moods = createSyntheticMoods();
      const presets = createSyntheticPresets(styles, moods).slice(0, 14);

      expect(() => normalizeVisualLibrary({ styles, moods, presets })).toThrow(
        /Expected exactly 15 presets, got 14/
      );
    });

    it('fails if an expected style ID is missing or duplicated', () => {
      const styles = createSyntheticStyles();
      styles[49] = { ...styles[0]! }; // Duplicate S001 instead of S050
      const moods = createSyntheticMoods();
      const presets = createSyntheticPresets(styles, moods);

      expect(() => normalizeVisualLibrary({ styles, moods, presets })).toThrow(
        /Duplicate style ID detected: S001/
      );
    });

    it('fails if a style has an unknown group_name', () => {
      const styles = createSyntheticStyles();
      styles[0]!.group_name = 'NonExistent Category';
      const moods = createSyntheticMoods();
      const presets = createSyntheticPresets(styles, moods);

      expect(() => normalizeVisualLibrary({ styles, moods, presets })).toThrow(
        /unknown group_name "NonExistent Category"/
      );
    });

    it('fails if a preset references a non-existent style_id', () => {
      const styles = createSyntheticStyles();
      const moods = createSyntheticMoods();
      const presets = createSyntheticPresets(styles, moods);
      presets[0]!.style_id = 'S999';

      expect(() => normalizeVisualLibrary({ styles, moods, presets })).toThrow(
        /Preset P001 references non-existent style_id "S999"/
      );
    });

    it('fails if a preset has mismatched style_name', () => {
      const styles = createSyntheticStyles();
      const moods = createSyntheticMoods();
      const presets = createSyntheticPresets(styles, moods);
      presets[0]!.style_name = 'Completely Wrong Style Name';

      expect(() => normalizeVisualLibrary({ styles, moods, presets })).toThrow(
        /style_name mismatch/
      );
    });

    it('fails if a preset references a non-existent mood_id', () => {
      const styles = createSyntheticStyles();
      const moods = createSyntheticMoods();
      const presets = createSyntheticPresets(styles, moods);
      presets[0]!.mood_id = 'M999';

      expect(() => normalizeVisualLibrary({ styles, moods, presets })).toThrow(
        /Preset P001 references non-existent mood_id "M999"/
      );
    });

    it('fails if a preset has mismatched mood_name', () => {
      const styles = createSyntheticStyles();
      const moods = createSyntheticMoods();
      const presets = createSyntheticPresets(styles, moods);
      presets[0]!.mood_name = 'Completely Wrong Mood Name';

      expect(() => normalizeVisualLibrary({ styles, moods, presets })).toThrow(
        /mood_name mismatch/
      );
    });

    it('fails if any style has an insecure image_path', () => {
      const styles = createSyntheticStyles();
      styles[0]!.image_path = 'images/styles/../../passwd';
      const moods = createSyntheticMoods();
      const presets = createSyntheticPresets(styles, moods);

      expect(() => normalizeVisualLibrary({ styles, moods, presets })).toThrow(
        /path cannot contain traversal/
      );
    });
  });
});
