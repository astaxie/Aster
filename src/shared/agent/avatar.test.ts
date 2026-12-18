import { describe, expect, test } from 'vitest';

import { LegacyDesktop } from '../migration/legacyDesktop';
import {
  AgentAvatarSvg,
  DefaultAgentAvatar,
  DefaultAgentAvatarIcon,
  encodeAgentAvatarIcon,
  normalizeAgentAvatarIcon,
  parseAgentAvatarIcon,
  parseAgentAvatarImageUrl,
} from './avatar';

describe('agent avatar icon encoding', () => {
  test('opens the previous default icon and serializes it as the Aster icon', () => {
    const previous = `agent-avatar-svg:${LegacyDesktop.ShortId}`;
    expect(parseAgentAvatarIcon(previous)).toEqual(DefaultAgentAvatar);
    expect(normalizeAgentAvatarIcon(previous)).toBe(DefaultAgentAvatarIcon);
  });

  test('resolves installed avatars locally and rejects unsafe URLs', () => {
    const url = 'marketplace/experts/avatar.webp';
    expect(normalizeAgentAvatarIcon('https://aster.thinkinai.xyz/5b9dcdd34d648e2071c8998b2b09da22.webp'))
      .toBe('marketplace/experts/5b9dcdd34d648e2071c8998b2b09da22.webp');
    expect(normalizeAgentAvatarIcon(url)).toBe(url);
    expect(parseAgentAvatarImageUrl(url)).toBe(url);
    for (const value of ['marketplace/experts/../avatar.webp', 'marketplace/experts/a%2Fb.webp', 'marketplace/experts/avatar.svg', 'javascript:alert(1)', 'file:///avatar.png', 'https://localhost/avatar.png', 'https://aster.thinkinai.xyz/avatar.svg', 'http://aster.thinkinai.xyz/avatar.png']) {
      expect(parseAgentAvatarImageUrl(value)).toBeNull();
      expect(normalizeAgentAvatarIcon(value)).toBe(DefaultAgentAvatarIcon);
    }
  });
  test('round-trips svg avatar selections', () => {
    const value = encodeAgentAvatarIcon({
      svg: AgentAvatarSvg.Code,
    });

    expect(parseAgentAvatarIcon(value)).toEqual({
      svg: AgentAvatarSvg.Code,
    });
  });

  test('exposes the default svg avatar icon', () => {
    expect(parseAgentAvatarIcon(DefaultAgentAvatarIcon)).toEqual(DefaultAgentAvatar);
  });

  test('does not parse legacy emoji icons', () => {
    expect(parseAgentAvatarIcon('🤖')).toBeNull();
  });

  test('normalizes empty and legacy icons to the default svg avatar', () => {
    expect(normalizeAgentAvatarIcon('')).toBe(DefaultAgentAvatarIcon);
    expect(normalizeAgentAvatarIcon('🤖')).toBe(DefaultAgentAvatarIcon);
    expect(normalizeAgentAvatarIcon('legacy-icon')).toBe(DefaultAgentAvatarIcon);
    expect(normalizeAgentAvatarIcon('agent-avatar:blue:code')).toBe(DefaultAgentAvatarIcon);
    expect(normalizeAgentAvatarIcon('agent-avatar:blue:missing')).toBe(DefaultAgentAvatarIcon);
  });

  test('preserves valid svg avatars when normalizing', () => {
    const value = encodeAgentAvatarIcon({
      svg: AgentAvatarSvg.Brain,
    });

    expect(normalizeAgentAvatarIcon(` ${value} `)).toBe(value);
  });

  test('rejects malformed avatar values', () => {
    expect(parseAgentAvatarIcon('agent-avatar:code')).toBeNull();
    expect(parseAgentAvatarIcon('agent-avatar:blue:code')).toBeNull();
    expect(parseAgentAvatarIcon('agent-avatar:blue:missing')).toBeNull();
    expect(parseAgentAvatarIcon('agent-avatar:missing:code')).toBeNull();
    expect(parseAgentAvatarIcon('agent-avatar-svg:missing')).toBeNull();
  });
});
