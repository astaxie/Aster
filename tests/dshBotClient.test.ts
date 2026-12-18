import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import { describe, expect, test, vi } from 'vitest';

const template = fs.readFileSync(path.resolve(__dirname, '../dsh-bundles/aster-host/plugins/ds-bot/client.js'), 'utf8');

function workspace(target: string) {
  const hashListeners = new Set<() => void>();
  const rosterListeners = new Set<() => void>();
  const state = { ready: false, byId: { 'writer+1': {} }, roomsById: { research: {} } };
  const actions = { openSession: vi.fn(), openNewChat: vi.fn(), closeSettings: vi.fn() };
  const location = { hash: '#aster-bots=1&' + target };
  const sandbox = {
    URLSearchParams,
    window: {
      location,
      addEventListener: (name: string, fn: () => void) => { if (name === 'hashchange') hashListeners.add(fn); },
      removeEventListener: (name: string, fn: () => void) => { if (name === 'hashchange') hashListeners.delete(fn); },
    },
    hooks: { roster: {
      getSnapshot: () => state,
      subscribe: (fn: () => void) => { rosterListeners.add(fn); return () => rosterListeners.delete(fn); },
    } },
    actions,
    dispose: vi.fn(),
    colleagueLabels: vi.fn(),
  };
  // Exercise the adapter without installing the optional runtime in a clean checkout.
  vm.runInNewContext(template.replace('/* ASTER_DS_BOT_CLIENT */',
    'globalThis.dispose = followNavigation({layout: {}}, {hooks, actions}); globalThis.colleagueLabels = colleagueLabels;'), sandbox);
  return {
    ...actions,
    dispose: sandbox.dispose,
    labels: sandbox.colleagueLabels,
    ready() { state.ready = true; rosterListeners.forEach(listener => listener()); },
    go(hash: string) {
      location.hash = '#aster-bots=1&' + hash;
      hashListeners.forEach(listener => listener());
    },
  };
}

describe('embedded colleague workspace', () => {
  test('waits for the roster, handles repeat requests, and leaves navigation alone on theme changes', () => {
    const view = workspace('group=research');
    expect(view.openSession).not.toHaveBeenCalled();
    view.ready();
    view.go('group=research&lang=zh&theme=dark');
    view.go('bot=writer%2B1&request=1');
    view.go('bot=writer%2B1&request=2');
    view.go('group=writer%2B1');
    view.go('bot=constructor');
    view.dispose();
    view.go('group=research');
    expect(view.openSession.mock.calls).toEqual([['research'], ['writer+1'], ['writer+1']]);
  });

  test('only opens the latest pending destination, with separate forms for a colleague or group', () => {
    const view = workspace('group=research');
    view.go('create=bot');
    view.ready();
    view.go('create=group');
    view.go('create=group&nonce=second');
    view.go('create=invalid');
    expect(view.openSession).not.toHaveBeenCalled();
    expect(view.openNewChat.mock.calls).toEqual([['create'], ['group'], ['group']]);
  });

  test('renames interface templates while preserving placeholders, IM fields and captured names', () => {
    const view = workspace('');
    const zh = {
      'Edit Bot': '编辑 Bot', 'Create group chat': '新建群聊', 'Main Bot': '主 Bot',
      'Paste the Bot ID and Secret.': '把 Bot ID 和 Secret 粘贴到下面。',
      'A Bot named {name} already exists': '已经有叫 {name} 的 Bot 了',
    };
    const errors = [[/^Already exists: (.+)$/, '$1 是主 Bot']];
    const en = view.labels(zh, errors);
    expect(zh).toMatchObject({
      'Edit Bot': '编辑同事', 'Create group chat': '新建小组', 'Main Bot': '首席同事',
      'Paste the Bot ID and Secret.': '把 Bot ID 和 Secret 粘贴到下面。',
      'A Bot named {name} already exists': '已经有叫 {name} 的同事了',
    });
    expect(en).toMatchObject({ 'Edit Bot': 'Edit colleague', 'Create group chat': 'New group' });
    expect(errors[0][1]).toBe('$1 是首席同事');
  });
});
