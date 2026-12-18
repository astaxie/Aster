// prepare-ds-bot.cjs inserts the pinned DS Bot client at the marker below.
// Register its shell only in the dedicated Aster WebView. Other DSH views
// retain their own workspaces, conversation slots and settings.
(() => {
  const id = '@aster/dsh-ds-bot';
  const route = () => new URLSearchParams(window.location.hash.slice(1));
  if (route().get('aster-bots') !== '1') {
    window.__ModuleLoader__.load({ id, factory: () => ({ apply() {} }) });
    return;
  }

  function followAppearance(ctx) {
    const sync = () => {
      const params = route();
      const theme = params.get('theme');
      const lang = params.get('lang');
      if ((theme === 'light' || theme === 'dark') && ctx.theme.getTheme().active?.colorScheme !== theme) {
        ctx.theme.setTheme(theme);
      }
      if ((lang === 'zh' || lang === 'en') && ctx.locale.getLocale().active !== lang) {
        ctx.locale.setLocale(lang);
      }
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }

  // Translate templates before interpolation so names, IDs and message text
  // supplied by the user never pass through the terminology substitutions.
  function colleagueLabels(zh, hostErrors) {
    const exact = new Map([
      ['My Bots', ['我的 AI 同事', 'My AI Colleagues']],
      ['Bot', ['AI 同事', 'Colleague']],
      ['Bots', ['AI 同事', 'AI Colleagues']],
      ['Bot list', ['同事列表', 'Colleagues']],
      ['New Bot', ['新建同事', 'New colleague']],
      ['New Bots', ['新同事', 'New colleagues']],
      ['Create Bot', ['新建同事', 'New colleague']],
      ['Create new Bot', ['新建同事', 'New colleague']],
      ['Create group chat', ['新建小组', 'New group']],
      ['Creating a group', ['正在新建小组', 'Creating a group']],
      ['Add at least one more Bot', ['请再添加至少一位同事', 'Add at least one more colleague']],
      ['Multi-Bot team chat, scheduled tasks, and group collaboration.', ['与多位同事对话，安排定时任务并开展小组协作。', 'Chat with colleagues, schedule tasks, and work in groups.']],
      ['Group chats', ['协作小组', 'Groups']],
      ['Main Bot', ['首席同事', 'Lead colleague']],
      ['Main Bots', ['首席同事', 'Lead colleagues']],
      ['Make Main Bot', ['设为首席同事', 'Make lead colleague']],
      ['Remove Main Bot role', ['取消首席同事身份', 'Remove lead role']],
      ['Choose the group admin', ['选择小组管理员', 'Choose the group admin']],
      ['Group admin', ['小组管理员', 'Group admin']],
      ['Add a Bot first: a group chat needs at least two.', ['请先添加同事，小组至少需要两位同事。', 'Add a colleague first. A group needs at least two.']],
      ['Create new Bot “{name}”', ['新建同事「{name}」', 'New colleague “{name}”']],
      ['Team', ['协作小组', 'Groups']],
      ['DS Bot', ['AI 同事', 'AI Colleagues']],
      ['Back to DS Bot', ['返回我的 AI 同事', 'Back to My AI Colleagues']],
      ['DS Bot settings', ['AI 同事设置', 'AI Colleagues settings']],
    ]);
    const chinese = text => text
      .replaceAll('DS Bot', 'Aster')
      .replaceAll('主 Bot', '首席同事')
      .replace(/ ?Bot 团队/g, '协作小组')
      .replaceAll('团队', '协作小组')
      .replaceAll('群聊', '小组')
      .replace(/\bBots?\b/g, '同事')
      .replace(/([\u3400-\u9fff]) 同事/g, '$1同事')
      .replace(/个(首席)?同事/g, '位$1同事')
      .replace(/同事 (?=[\u3400-\u9fff])/g, '同事');
    const english = text => text
      .replaceAll('DS Bot', 'Aster')
      .replace(/\bMain Bots?\b/g, match => match.endsWith('s') ? 'lead colleagues' : 'lead colleague')
      .replaceAll('Bot team', 'group')
      .replace(/\b[Tt]eam\b/g, match => match === 'Team' ? 'Group' : 'group')
      .replace(/\b([Gg]roup) chat(s?)\b/g, '$1$2')
      .replace(/\bBots?\b/g, match => match === 'Bot' ? 'colleague' : 'colleagues')
      .replace(/^(colleague|lead colleague)/, word => word[0].toUpperCase() + word.slice(1));
    const en = Object.create(null);
    for (const [key, value] of Object.entries(zh)) {
      // The Discord console tab, enterprise IM fields and subscription plan
      // names refer to other products. Preserve their official wording.
      if (key === 'Team plan' || /Developer Portal|Bot ID|Bot Token|Bot Secret|Bot API|GitHub|DS Bot repository/.test(key)) continue;
      if (typeof value === 'string') zh[key] = chinese(value);
      const label = english(key);
      if (label !== key) en[key] = label;
    }
    for (const [key, [cn, us]] of exact) {
      zh[key] = cn;
      en[key] = us;
    }
    for (const row of hostErrors) row[1] = chinese(row[1]);
    return en;
  }

  // A room or colleague can outlive several DSH sessions. Let the client's
  // own action resolve the live session once its roster contains the target.
  function followNavigation(ctx, { hooks, actions }) {
    let previous;
    let pending;
    function open() {
      if (!pending) return;
      const state = hooks.roster.getSnapshot();
      const { bot, group, create } = pending;
      if (!state.ready || (bot && !Object.hasOwn(state.byId, bot))
        || (group && !Object.hasOwn(state.roomsById, group))) return;
      pending = null;
      if (hooks.surface?.getSnapshot().mode === 'agent') actions.setSurface('bot');
      actions.closeSettings();
      if (ctx.layout.panelInfo?.getSnapshot().activePanelId) ctx.layout.selectPanel(null);
      if (create) actions.openNewChat(create === 'bot' ? 'create' : 'group');
      else actions.openSession(bot || group);
    }
    function sync() {
      const params = route();
      const bot = params.get('bot');
      const group = params.get('group');
      const create = params.get('create');
      // Only explicit requests should reopen a target after the user has
      // moved elsewhere. Language and theme changes keep the current chat.
      const enabled = params.get('aster-bots') === '1';
      const key = JSON.stringify([enabled, bot, group, create, params.get('request'), params.get('nonce')]);
      if (key === previous) return;
      previous = key;
      pending = null;
      if (!enabled || [bot, group, create].filter(Boolean).length !== 1) return;
      if (create && create !== 'bot' && create !== 'group') return;
      pending = { bot, group, create };
      open();
    }
    const unsubscribe = hooks.roster.subscribe(open);
    window.addEventListener('hashchange', sync);
    sync();
    return () => {
      unsubscribe();
      window.removeEventListener('hashchange', sync);
    };
  }

  function registerBotClient(client) {
    window.__ModuleLoader__.load({
      id,
      factory(require) {
        const bot = client.factory(require);
        return {
          ...bot,
          inject: [...bot.inject, 'locale'],
          apply(ctx) {
            ctx.effect(() => followAppearance(ctx), 'Aster Bot appearance');
            // The plugin's optional Agent mode persists between windows.
            // Entering My Bots always starts in its Bot workspace.
            try { localStorage.setItem('ds-bot:surface', 'bot'); } catch { /* storage is optional */ }
            bot.apply(ctx);
          },
        };
      },
    });
  }

  /* ASTER_DS_BOT_CLIENT */
})();
