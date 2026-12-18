import { LegacyDesktop } from '../../shared/migration/legacyDesktop';

export const MediaGenerationToolName = {
  Image: 'aster_image_generate',
  Video: 'aster_video_generate',
} as const;

const legacyArtifactTools = new Map([
  [LegacyDesktop.Id + '_image_generate', MediaGenerationToolName.Image],
  [LegacyDesktop.Id + '_video_generate', MediaGenerationToolName.Video],
  ['mcp__' + LegacyDesktop.ShortId + '-word__word_edit', 'mcp__aster-word__word_edit'],
  ['mcp__' + LegacyDesktop.ShortId + '-excel__excel_edit', 'mcp__aster-excel__excel_edit'],
  ['mcp__' + LegacyDesktop.ShortId + '-ppt__ppt_edit', 'mcp__aster-ppt__ppt_edit'],
]);

/** Resolve stored tool names for presentation without rewriting the original message. */
export function artifactToolName(name: string): string {
  return legacyArtifactTools.get(name.toLowerCase()) ?? name;
}
