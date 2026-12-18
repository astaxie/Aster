import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

import { LegacyDesktop } from '../migration/legacyDesktop';
import { CompanionSkinId } from './constants';
import { desktopCompanionTranslations } from './copy';
import {
  computePetAtlasLayout,
  findVerticalAlphaBounds,
  normalizePetManifest,
  PET_ATLAS_CELL_HEIGHT,
  PET_ATLAS_CELL_WIDTH,
  PET_ATLAS_COLUMNS,
  PET_ATLAS_STANDING_BOTTOM_RATIO,
  PET_ATLAS_STANDING_TOP_RATIO,
  PET_ATLAS_V1_ROWS,
  PET_ATLAS_V2_ROWS,
  PetAction,
  type PetActionResolutionInput,
  PetAtlasVersion,
  PetDragDirection,
  PetHoverBeat,
  type RawPetManifest,
  resolvePetAction,
} from './petAtlas';
import { COMPANION_SKINS, CompanionSkinKind, getCompanionSkin, normalizeCompanionSkin, skinHasPetAtlas } from './skins';

const base: PetActionResolutionInput = {
  skinKind: CompanionSkinKind.Image,
  hasAtlas: true,
  mood: 'idle',
  dragDirection: PetDragDirection.None,
  landing: false,
  hovering: false,
  launcherOpen: false,
  panelOpen: false,
  reducedMotion: false,
  hoverBeat: PetHoverBeat.Waving,
};

describe('Codex pet atlas manifest', () => {
  test('parses Codex v1 and v2 manifests and resolves relative spritesheet paths', () => {
    const v2 = normalizePetManifest(
      { id: 'classic-v2', displayName: 'Classic', spriteVersionNumber: 2, spritesheetPath: 'spritesheet.webp' },
      './desktop-companion/pets/classic-v2/pet.json',
    );
    expect(v2).not.toBeNull();
    expect(v2!.version).toBe(PetAtlasVersion.V2);
    expect(v2!.rows).toBe(PET_ATLAS_V2_ROWS);
    expect(v2!.columns).toBe(PET_ATLAS_COLUMNS);
    expect(v2!.cellWidth).toBe(PET_ATLAS_CELL_WIDTH);
    expect(v2!.cellHeight).toBe(PET_ATLAS_CELL_HEIGHT);
    expect(v2!.spritesheetUrl).toBe('./desktop-companion/pets/classic-v2/spritesheet.webp');

    const v1 = normalizePetManifest(
      { id: 'classic', spriteVersionNumber: 1 },
      './desktop-companion/pets/classic/pet.json',
    );
    expect(v1!.version).toBe(PetAtlasVersion.V1);
    expect(v1!.rows).toBe(PET_ATLAS_V1_ROWS);
  });
});

describe('Codex pet action state machine', () => {
  test('stays completely still in calm idle, brand skin, reduced motion, snooze, and file-drop states', () => {
    expect(resolvePetAction(base)).toBeNull();
    expect(resolvePetAction({ ...base, skinKind: CompanionSkinKind.Brand, hovering: true })).toBeNull();
    expect(resolvePetAction({ ...base, reducedMotion: true, hovering: true })).toBeNull();
    expect(resolvePetAction({ ...base, hasAtlas: false, hovering: true })).toBeNull();
    expect(resolvePetAction({ ...base, mood: 'snooze', hovering: true })).toBeNull();
    expect(resolvePetAction({ ...base, mood: 'catch', hovering: true })).toBeNull();
    expect(resolvePetAction({ ...base, mood: 'curious', hovering: true })).toBeNull();
  });

  test('maps agent moods to failed, waiting, working, and review rows', () => {
    expect(resolvePetAction({ ...base, mood: 'error' })).toBe(PetAction.Failed);
    expect(resolvePetAction({ ...base, mood: 'attention' })).toBe(PetAction.Waiting);
    expect(resolvePetAction({ ...base, mood: 'working' })).toBe(PetAction.Working);
    expect(resolvePetAction({ ...base, mood: 'done' })).toBe(PetAction.Review);
  });

  test('plays only waving and jumping on hover/launcher and prioritizes drag and landing', () => {
    expect(resolvePetAction({ ...base, hovering: true, mood: 'working', hoverBeat: PetHoverBeat.Waving })).toBe(PetAction.Waving);
    expect(resolvePetAction({ ...base, launcherOpen: true, hoverBeat: PetHoverBeat.Jumping })).toBe(PetAction.Jumping);
    expect(resolvePetAction({ ...base, launcherOpen: true, panelOpen: true, hoverBeat: PetHoverBeat.Waving })).toBeNull();
    expect(resolvePetAction({ ...base, hovering: true, landing: true })).toBeNull();
    expect(resolvePetAction({ ...base, landing: true, dragDirection: PetDragDirection.Right })).toBe(PetAction.RunningRight);
    expect(resolvePetAction({ ...base, dragDirection: PetDragDirection.Left })).toBe(PetAction.RunningLeft);
    expect(resolvePetAction({ ...base, dragDirection: PetDragDirection.Hold })).toBe(PetAction.Jumping);
  });
});

describe('Codex pet atlas layout calibration', () => {
  test('scans RGBA alpha channel to locate vertical standing bounds', () => {
    const w = 4;
    const h = 10;
    const rgba = new Uint8ClampedArray(w * h * 4);
    // Faint fringe at row 1 (below threshold 16) should be ignored.
    rgba[(1 * w + 2) * 4 + 3] = 10;
    // Opaque pixels from row 3 through row 7 -> [3, 8).
    rgba[(3 * w + 1) * 4 + 3] = 200;
    rgba[(7 * w + 0) * 4 + 3] = 255;

    expect(findVerticalAlphaBounds(rgba, w, h)).toEqual({ top: 3, bottom: 8 });
    expect(findVerticalAlphaBounds(new Uint8ClampedArray(w * h * 4), w, h)).toBeNull();
    expect(findVerticalAlphaBounds(rgba, 0, h)).toBeNull();
  });

  test('matches standing character height and vertical center to the static skin box', () => {
    // Tall skin (220x256): static fills full 64px height.
    const tall = computePetAtlasLayout({
      boxSize: 64,
      cellWidth: PET_ATLAS_CELL_WIDTH,
      cellHeight: PET_ATLAS_CELL_HEIGHT,
      staticWidth: 220,
      staticHeight: 256,
    });
    expect(tall).toEqual({ displayWidth: 81, displayHeight: 88, offsetY: -6 });
    const tallRenderedStandingHeight = tall.displayHeight * (PET_ATLAS_STANDING_BOTTOM_RATIO - PET_ATLAS_STANDING_TOP_RATIO);
    expect(Math.abs(tallRenderedStandingHeight - 64)).toBeLessThan(0.5);

    // Wide skin (276x256): static fits width=64, height=59.36px.
    const wide = computePetAtlasLayout({
      boxSize: 64,
      cellWidth: PET_ATLAS_CELL_WIDTH,
      cellHeight: PET_ATLAS_CELL_HEIGHT,
      staticWidth: 276,
      staticHeight: 256,
    });
    expect(wide).toEqual({ displayWidth: 75, displayHeight: 81, offsetY: -5.5 });
    const wideStaticHeight = 64 * (256 / 276);
    const wideRenderedStandingHeight = wide.displayHeight * (PET_ATLAS_STANDING_BOTTOM_RATIO - PET_ATLAS_STANDING_TOP_RATIO);
    expect(Math.abs(wideRenderedStandingHeight - wideStaticHeight)).toBeLessThan(0.5);
  });

  test('respects custom standing bounds and falls back cleanly on invalid input', () => {
    const custom = computePetAtlasLayout({
      boxSize: 64,
      cellWidth: 100,
      cellHeight: 200,
      standingBounds: { top: 40, bottom: 140 }, // height 100, center 90 (10px above cell center 100)
    });
    // target 64 / 100 * 200 = 128 height; center offset = -(90 - 100) * (128/200) = +6.4 -> +6.5
    expect(custom).toEqual({ displayWidth: 64, displayHeight: 128, offsetY: 6.5 });

    const fallback = computePetAtlasLayout({
      boxSize: 64,
      cellWidth: PET_ATLAS_CELL_WIDTH,
      cellHeight: PET_ATLAS_CELL_HEIGHT,
      standingBounds: { top: 200, bottom: 100 },
    });
    expect(fallback).toEqual({ displayWidth: 81, displayHeight: 88, offsetY: -6 });

    expect(computePetAtlasLayout({ boxSize: 0, cellWidth: 192, cellHeight: 208 })).toEqual({
      displayWidth: 0,
      displayHeight: 0,
      offsetY: 0,
    });
  });
});

describe('bundled Codex pet package integrity', () => {
  const publicDir = path.resolve(process.cwd(), 'public');

  test.each([
    LegacyDesktop.ShortId, 'qianqian', 'ruanruanxia', 'xingxingxing', 'shaee', 'zhangduoduo',
    'jingyiming', 'liuliuyu', 'danpapa', 'qingqingpiao', 'unknown', '', null, undefined,
  ])('loads Nova for a retired or invalid preference %s', value => {
    expect(normalizeCompanionSkin(value)).toBe(CompanionSkinId.Nova);
    expect(getCompanionSkin(value).id).toBe(CompanionSkinId.Nova);
  });

  test('offers the Aster icon after all nine localized pets with a static preview and a Codex atlas', () => {
    const brand = COMPANION_SKINS[COMPANION_SKINS.length - 1];
    expect(brand.id).toBe(CompanionSkinId.Aster);
    expect(brand.kind).toBe(CompanionSkinKind.Brand);
    expect(brand.petManifest).toBeUndefined();
    expect(skinHasPetAtlas(brand.id)).toBe(false);

    const imageSkins = COMPANION_SKINS.filter(skin => skin.kind === CompanionSkinKind.Image);
    expect(imageSkins).toHaveLength(9);

    for (const skin of imageSkins) {
      expect(desktopCompanionTranslations.zh).toHaveProperty(skin.nameKey);
      expect(desktopCompanionTranslations.en).toHaveProperty(skin.nameKey);
      expect(skin.asset).toBeTruthy();
      const preview = fs.readFileSync(path.join(publicDir, skin.asset!));
      expect(preview.subarray(8, 12).toString('ascii')).toBe('WEBP');
      expect(skin.petManifest, `missing petManifest for ${skin.id}`).toBeDefined();
      expect(skinHasPetAtlas(skin.id)).toBe(true);
      const manifestRel = skin.petManifest!.replace(/^\.\//, '');
      const manifestPath = path.join(publicDir, manifestRel);
      expect(fs.existsSync(manifestPath), `missing manifest ${manifestRel}`).toBe(true);

      const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as RawPetManifest;
      const manifest = normalizePetManifest(raw, skin.petManifest!);
      expect(raw.id).toBe(skin.id);
      expect(raw.displayName).toBeTruthy();
      expect(manifest?.version).toBe(PetAtlasVersion.V1);

      const sheetRel = manifest!.spritesheetUrl.replace(/^\.\//, '');
      const sheetPath = path.join(publicDir, sheetRel);
      expect(fs.existsSync(sheetPath), `missing spritesheet ${sheetRel}`).toBe(true);

      const buf = fs.readFileSync(sheetPath);
      expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
      const format = buf.subarray(12, 16).toString('ascii');
      expect(['VP8X', 'VP8L']).toContain(format);
      // Lossless WebP packs both dimensions into 14-bit fields. Extended WebP uses 24 bits each.
      const bits = buf.readUInt32LE(21);
      const width = 1 + (format === 'VP8L' ? bits & 0x3fff : buf.readUIntLE(24, 3));
      const height = 1 + (format === 'VP8L' ? (bits >>> 14) & 0x3fff : buf.readUIntLE(27, 3));
      expect(width).toBe(manifest!.columns * manifest!.cellWidth);
      expect(height).toBe(manifest!.rows * manifest!.cellHeight);
    }
  });
});
