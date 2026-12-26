const { Plugin, PluginSettingTab, Setting, Notice, Menu } = require('obsidian');

const DEFAULT_SETTINGS = {
  defaultMode: 'sections',
  pluginModes: {},
};

const OWNER_PATTERNS = [
  /plugin:([^:/\\\s)]+)(?=[:/\\])/i,
  /(?:\.obsidian[\\/]plugins|\/plugins|\\plugins)[\\/]([^\\/\s:]+)[\\/](?:main|index)\.js/i,
  /app:\/\/[^\s]*?\/plugins\/([^/\s]+)\//i,
];

class EasyMenuPlugin extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData() || {});
    this.settings.pluginModes = this.settings.pluginModes || {};

    this.stats = {
      addItemCalls: 0,
      groupedItems: 0,
      ignoredItems: 0,
      unidentifiedItems: 0,
      submenuFailures: 0,
      owners: new Map(),
      commandOwners: new Map(),
      commandMatches: [],
      unknownStacks: [],
      hookInstalled: false,
      hookError: null,
    };

    this.menuStates = new WeakMap();
    this.internalMenuCalls = 0;
    this.installMenuHook();

    this.addSettingTab(new EasyMenuSettingTab(this.app, this));
    this.addCommand({
      id: 'show-diagnostics',
      name: 'Show interception diagnostics',
      callback: () => this.showDiagnostics(),
    });
    this.addCommand({
      id: 'show-last-unidentified-menu-stack',
      name: 'Show last unidentified menu stack',
      callback: () => this.showLastUnknownStack(),
    });

    console.info('[Easy Menu] Menu.addItem hook installed. Choose sections or submenus in Settings → Easy Menu.');
  }

  onunload() {
    // If another plugin wrapped easyMenu after us, its wrapper may still hold
    // a reference to ours. Mark ours inactive so it becomes a transparent
    // pass-through instead of continuing to apply easyMenu grouping.
    this.menuHookActive = false;
    if (this.menuAddItemWrapper && Menu?.prototype?.addItem === this.menuAddItemWrapper) {
      if (this.originalMenuAddItemDescriptor) {
        Object.defineProperty(Menu.prototype, 'addItem', this.originalMenuAddItemDescriptor);
      } else {
        Menu.prototype.addItem = this.originalMenuAddItem;
      }
    }
  }

  installMenuHook() {
    if (!Menu?.prototype || typeof Menu.prototype.addItem !== 'function') {
      this.stats.hookError = 'Obsidian Menu.prototype.addItem was not available.';
      console.error('[Easy Menu]', this.stats.hookError);
      return;
    }

    const menuPrototype = Menu.prototype;
    this.originalMenuAddItem = menuPrototype.addItem;
    this.originalMenuAddItemDescriptor = Object.getOwnPropertyDescriptor(menuPrototype, 'addItem');
    const plugin = this;

    // Detect a previously installed easyMenu wrapper. Third-party wrappers
    // cannot be identified reliably, so report a cautious heuristic rather
    // than claiming that the method is unmodified.
    const existingHookOwner = this.originalMenuAddItem.__easyMenuHookOwner;
    if (existingHookOwner) {
      this.stats.hookError = `Menu.addItem already has an easyMenu hook (${existingHookOwner}).`;
      console.warn('[Easy Menu]', this.stats.hookError);
      return;
    }
    const originalName = this.originalMenuAddItem.name;
    this.stats.preExistingWrapperSuspected = Boolean(originalName && originalName !== 'addItem');
    if (this.stats.preExistingWrapperSuspected) {
      console.warn('[Easy Menu] Menu.addItem may already be wrapped by another plugin; easyMenu will chain the existing method.');
    }
    const originalAddItem = this.originalMenuAddItem;
    const originalAddSeparator = typeof menuPrototype.addSeparator === 'function'
      ? menuPrototype.addSeparator
      : null;

    this.menuHookActive = true;
    this.menuAddItemWrapper = function (itemCallback) {
      if (!plugin.menuHookActive) {
        return originalAddItem.call(this, itemCallback);
      }

      // Calls made by easyMenu itself (including additions to generated submenus)
      // must pass straight through and must not inflate plugin contribution counts.
      if (plugin.internalMenuCalls > 0) {
        return originalAddItem.call(this, itemCallback);
      }

      plugin.stats.addItemCalls += 1;

      const stack = new Error().stack || '';
      const ownerId = plugin.identifyOwner(stack);

      if (!ownerId || ownerId === plugin.manifest.id) {
        plugin.stats.unidentifiedItems += 1;
        plugin.rememberUnknownStack(stack);
        const state = plugin.menuStates.get(this);
        if (state) state.lastOwner = null;
        return originalAddItem.call(this, plugin.wrapCommandTracking(itemCallback, null));
      }

      const mode = plugin.getPluginMode(ownerId);

      // Ignore means the contributing plugin's item is passed directly to
      // Obsidian, without easyMenu wrappers, headings, separators or grouping.
      if (mode === 'ignore') {
        plugin.stats.ignoredItems += 1;
        return originalAddItem.call(this, itemCallback);
      }

      const state = plugin.getMenuState(this);

      if (mode === 'submenus') {
        const submenu = plugin.getOrCreateSubmenu(this, state, ownerId, originalAddItem);
        if (submenu) {
          plugin.stats.groupedItems += 1;
          plugin.recordOwner(ownerId);
          return originalAddItem.call(submenu, plugin.wrapCommandTracking(itemCallback, ownerId));
        }

        // Runtime does not expose setSubmenu on this Obsidian build.
        // Fall back to the supported labelled-section presentation.
        plugin.stats.submenuFailures += 1;
        plugin.addSectionItem(this, state, ownerId, itemCallback, originalAddItem, originalAddSeparator);
        return this;
      }

      // Keep section placement tied to the menu-contributing plugin.
      // Command-owner matching remains diagnostic only: changing ownership
      // after the item is created requires DOM reordering and can detach headings.
      plugin.addSectionItem(this, state, ownerId, itemCallback, originalAddItem, originalAddSeparator);
      return this;
    };

    Object.defineProperty(this.menuAddItemWrapper, '__easyMenuHookOwner', {
      value: this.manifest.id,
      configurable: false,
      enumerable: false,
    });
    menuPrototype.addItem = this.menuAddItemWrapper;
    this.stats.hookInstalled = true;
  }

  addSectionItem(menu, state, ownerId, itemCallback, originalAddItem, originalAddSeparator) {
    if (state.lastOwner !== ownerId) {
      if (state.lastOwner && originalAddSeparator) {
        originalAddSeparator.call(menu);
      }

      // Commander can add its menu entries in a separate batch from the
      // initial Commander registration. In labelled-section mode its heading
      // can therefore become detached from the commands. Keep the original
      // 0.3.5 ordering and separators, but omit only the Commander heading.
      if (ownerId !== 'cmdr') {
        this.internalMenuCalls += 1;
        try {
          originalAddItem.call(menu, (item) => {
            item.setTitle(this.getPluginLabel(ownerId));
            // Mark the heading as a label and disable it where supported.
            // These are independent safeguards: disabling must not depend on
            // whether this Obsidian version exposes setIsLabel().
            if (typeof item.setIsLabel === 'function') item.setIsLabel(true);
            if (typeof item.setDisabled === 'function') item.setDisabled(true);
            if (typeof item.setIcon === 'function') item.setIcon('puzzle');
            // Scope the stronger heading style to labels generated by easyMenu.
            if (item.dom?.classList) item.dom.classList.add('easy-menu-section-heading');
          });
        } finally {
          this.internalMenuCalls -= 1;
        }
      }
      state.lastOwner = ownerId;
    }

    this.stats.groupedItems += 1;
    this.recordOwner(ownerId);
    return originalAddItem.call(menu, this.wrapCommandTracking(itemCallback, ownerId));
  }

  getOrCreateSubmenu(menu, state, ownerId, originalAddItem) {
    if (state.submenus.has(ownerId)) return state.submenus.get(ownerId);

    let submenu = null;
    this.internalMenuCalls += 1;
    try {
      originalAddItem.call(menu, (item) => {
        item.setTitle(this.getPluginLabel(ownerId));
        if (typeof item.setIcon === 'function') item.setIcon('puzzle');
        if (typeof item.setSubmenu === 'function') {
          const candidate = item.setSubmenu();
          // Some Obsidian builds or third-party implementations may expose
          // setSubmenu without returning a usable Menu instance.
          if (candidate && typeof candidate.addItem === 'function') {
            submenu = candidate;
          }
        }
      });
    } catch (error) {
      console.warn('[Easy Menu] Could not create submenu for', ownerId, error);
    } finally {
      this.internalMenuCalls -= 1;
    }

    if (submenu) {
      state.submenus.set(ownerId, submenu);
      return submenu;
    }
    return null;
  }

  getMenuState(menu) {
    let state = this.menuStates.get(menu);
    if (!state) {
      state = { lastOwner: null, submenus: new Map() };
      this.menuStates.set(menu, state);
    }
    return state;
  }

  identifyOwner(stack) {
    const lines = String(stack).split('\n').slice(1);
    for (const line of lines) {
      for (const pattern of OWNER_PATTERNS) {
        const match = line.match(pattern);
        const id = match?.[1];
        if (!id || id.toLowerCase() === this.manifest.id.toLowerCase()) continue;

        // Obsidian exposes manifests for installed community plugins.
        // Use this as validation, but also accept a loaded plugin instance.
        const manifest = this.app.plugins?.manifests?.[id];
        const loadedPlugin = this.app.plugins?.getPlugin?.(id);
        if (manifest || loadedPlugin) return id;
      }
    }
    return null;
  }

  getPluginMode(pluginId) {
    return this.settings.pluginModes[pluginId] || this.settings.defaultMode || 'sections';
  }

  getPluginLabel(pluginId) {
    const manifest = this.app.plugins?.manifests?.[pluginId];
    const loadedPlugin = this.app.plugins?.getPlugin?.(pluginId);
    return manifest?.name || loadedPlugin?.manifest?.name || pluginId;
  }

  getRegisteredCommands() {
    try {
      if (typeof this.app.commands?.listCommands === 'function') {
        return this.app.commands.listCommands();
      }
      const commands = this.app.commands?.commands;
      if (commands && typeof commands === 'object') {
        return Object.entries(commands).map(([id, command]) => ({ id, ...command }));
      }
    } catch (error) {
      console.debug('[Easy Menu] Could not inspect registered commands.', error);
    }
    return [];
  }

  findCommandByMenuTitle(title) {
    if (typeof title !== 'string' || !title.trim()) return null;
    const wanted = title.trim().toLocaleLowerCase();
    const matches = this.getRegisteredCommands().filter((command) =>
      typeof command?.name === 'string' && command.name.trim().toLocaleLowerCase() === wanted
    );
    // Only claim ownership when the title resolves to exactly one registered command.
    if (matches.length !== 1) return null;
    const command = matches[0];
    const id = typeof command.id === 'string' ? command.id : null;
    if (!id) return null;
    const ownerId = id.includes(':') ? id.split(':', 1)[0] : null;
    return { id, name: command.name, ownerId };
  }

  wrapCommandTracking(itemCallback, menuContributorId, onCommandMatch = null) {
    if (typeof itemCallback !== 'function') return itemCallback;
    const plugin = this;
    return function (item, ...args) {
      if (!item || (typeof item !== 'object' && typeof item !== 'function')) {
        return itemCallback.call(this, item, ...args);
      }

      let title = null;
      const itemProxy = new Proxy(item, {
        get(target, property) {
          const value = Reflect.get(target, property, target);
          if (typeof value !== 'function') return value;
          return (...methodArgs) => {
            if (property === 'setTitle' && typeof methodArgs[0] === 'string') {
              title = methodArgs[0];
            }
            const result = Reflect.apply(value, target, methodArgs);
            return result === target ? itemProxy : result;
          };
        },
      });

      const result = itemCallback.call(this, itemProxy, ...args);
      const command = plugin.findCommandByMenuTitle(title);
      if (command) {
        if (typeof onCommandMatch === 'function') onCommandMatch(command, item);
        const key = `${command.ownerId || 'core'}:${command.id}`;
        if (!plugin.stats.commandMatches.some((entry) => entry.key === key)) {
          plugin.stats.commandMatches.push({
            key,
            commandId: command.id,
            commandName: command.name,
            commandOwnerId: command.ownerId,
            menuContributorId,
          });
        }
        if (command.ownerId) {
          plugin.stats.commandOwners.set(command.ownerId,
            (plugin.stats.commandOwners.get(command.ownerId) || 0) + 1);
        }
      }
      return result;
    };
  }

  recordOwner(ownerId) {
    this.stats.owners.set(ownerId, (this.stats.owners.get(ownerId) || 0) + 1);
  }

  rememberUnknownStack(stack) {
    if (!stack) return;
    const cleaned = String(stack).split('\n').slice(1).filter((line) =>
      /plugin:|\.obsidian[\\/]plugins|\/plugins\//i.test(line)
    );
    if (!cleaned.length) return;
    const sample = cleaned.join('\n');
    if (!this.stats.unknownStacks.includes(sample)) {
      this.stats.unknownStacks.push(sample);
      if (this.stats.unknownStacks.length > 8) this.stats.unknownStacks.shift();
    }
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  getInstalledPluginIds() {
    const manifests = this.app.plugins?.manifests || {};
    const ids = Object.keys(manifests).filter((id) => id !== this.manifest.id);
    for (const id of this.stats.owners.keys()) {
      if (!ids.includes(id)) ids.push(id);
    }
    return this.sortPluginIds(ids);
  }

  getEnabledPluginIds() {
    const enabled = this.app.plugins?.enabledPlugins;
    // Sets and arrays are both iterable. Older or altered Obsidian runtimes
    // may not expose enabledPlugins, in which case use loaded plugin keys.
    const ids = enabled && typeof enabled[Symbol.iterator] === 'function'
      ? [...enabled]
      : Object.keys(this.app.plugins?.plugins || {});
    return this.sortPluginIds(ids);
  }

  sortPluginIds(ids) {
    return [...new Set(ids)].filter((id) => id !== this.manifest.id)
      .sort((a, b) => this.getPluginLabel(a).localeCompare(this.getPluginLabel(b)));
  }

  showDiagnostics() {
    const installedIds = this.getInstalledPluginIds();
    const enabledIds = this.getEnabledPluginIds();
    const enabledSet = new Set(enabledIds);
    const disabledIds = installedIds.filter((id) => !enabledSet.has(id));
    const commandOwnerLines = [...this.stats.commandOwners.entries()].map(([id, count]) =>
      `${this.getPluginLabel(id)} (${id}): ${count} matched command menu item(s)`
    );
    const commandMatchLines = this.stats.commandMatches.map((entry) =>
      `“${entry.commandName}” — command owner: ${entry.commandOwnerId ? this.getPluginLabel(entry.commandOwnerId) : 'Obsidian core'} (${entry.commandId}); menu contributor: ${entry.menuContributorId ? this.getPluginLabel(entry.menuContributorId) : 'unidentified'}`
    );
    const ownerLines = [...this.stats.owners.entries()].map(([id, count]) =>
      `${this.getPluginLabel(id)} (${id}): ${count} identified item(s), mode: ${this.getPluginMode(id)}`
    );
    const enabledLines = enabledIds.map((id) => {
      const count = this.stats.owners.get(id) || 0;
      return `${this.getPluginLabel(id)} (${id}): ${count ? `${count} identified item(s)` : 'no identified menu items observed'}`;
    });
    const disabledLines = disabledIds.map((id) => `${this.getPluginLabel(id)} (${id}): installed but disabled`);
    const message = [
      `Menu.addItem hook installed: ${this.stats.hookInstalled ? 'yes' : 'no'}`,
      `Possible pre-existing Menu.addItem wrapper: ${this.stats.preExistingWrapperSuspected ? 'yes (best-effort detection)' : 'not detected'}`, 
      `Plugin Menu.addItem calls observed: ${this.stats.addItemCalls}`,
      `Identified and grouped items: ${this.stats.groupedItems}`,
      `Items passed through unchanged (Ignore): ${this.stats.ignoredItems}`,
      `Unidentified calls left untouched: ${this.stats.unidentifiedItems}`,
      `Submenu fallbacks to sections: ${this.stats.submenuFailures}`,
      '',
      `Enabled community plugins (${enabledIds.length}):`,
      ...(enabledLines.length ? enabledLines : ['None found.']),
      '',
      `Installed but disabled plugins (${disabledIds.length}):`,
      ...(disabledLines.length ? disabledLines : ['None found.']),
      '',
      'Identified menu contributors:',
      ...(ownerLines.length ? ownerLines : ['None identified yet.']),
      '',
      `Command ownership matches (${this.stats.commandMatches.length}):`,
      ...(commandMatchLines.length ? commandMatchLines : ['No menu titles matched registered command names yet.']),
      '',
      'Command owners detected:',
      ...(commandOwnerLines.length ? commandOwnerLines : ['None detected yet.']),
      '',
      `Unidentified stack samples retained: ${this.stats.unknownStacks.length}`,
      '',
      `Default presentation: ${this.settings.defaultMode}`,
      'Section grouping: menu-contributing plugin',
      'Coverage note: a plugin with no identified items may not add context-menu items, may use a different menu mechanism, or may not have opened a relevant menu since easyMenu loaded.',
      'Installed-plugin counts come from Obsidian manifests; enabled-plugin counts come from Obsidian plugin state.',
      'Per-plugin presentation can be changed in Settings → Easy Menu.',
      ...(this.stats.hookError ? ['', `Hook error: ${this.stats.hookError}`] : []),
    ].join('\n');

    console.info('[Easy Menu] Diagnostics\n' + message);
    if (this.stats.unknownStacks.length) {
      console.info('[Easy Menu] Unidentified plugin stack samples:\n' + this.stats.unknownStacks.join('\n\n---\n\n'));
    }
    new Notice(message, 15000);
  }

  showLastUnknownStack() {
    const message = this.stats.unknownStacks.length
      ? this.stats.unknownStacks[this.stats.unknownStacks.length - 1]
      : 'No unidentified plugin stack has been recorded yet.';
    console.info('[Easy Menu] Last unidentified plugin stack:\n' + message);
    new Notice('Full stack details are in the Developer Console.', 6000);
  }
}

class EasyMenuSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  addPresentationDropdown(setting, value, onChange, includeDefault = false) {
    if (includeDefault) {
      setting
        .addOption('default', 'Use default')
        .addOption('sections', 'Labelled sections')
        .addOption('submenus', 'Submenu')
        .addOption('ignore', 'Ignore');
    } else {
      setting
        .addOption('sections', 'Labelled sections')
        .addOption('submenus', 'Submenus');
    }
    setting
      .setValue(value)
      .onChange(onChange);
    return setting;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl('h2', { text: 'Easy Menu' });
    containerEl.createEl('p', {
      text: 'Choose how each community plugin is presented in context menus. Individual plugins can use the default, labelled sections, a submenu, or Ignore to pass their items through unchanged. Submenus rely on a runtime-detected Obsidian method; easyMenu checks that it returns a usable submenu and otherwise falls back to labelled sections.',
    });

    new Setting(containerEl)
      .setName('Default presentation')
      .setDesc('Used for plugins without an individual override. Individual plugins can also be set to Ignore.')
      .addDropdown((dropdown) => this.addPresentationDropdown(
        dropdown,
        this.plugin.settings.defaultMode,
        async (value) => {
          this.plugin.settings.defaultMode = value;
          await this.plugin.saveSettings();
        },
      ));

    containerEl.createEl('p', {
      text: 'Section headings follow the plugin that contributes each menu item. Command ownership is reported separately in diagnostics.',
    });

    containerEl.createEl('h3', { text: 'Individual plugins' });
    const ids = this.plugin.getInstalledPluginIds();
    if (!ids.length) {
      containerEl.createEl('p', { text: 'No other community plugins were found.' });
    }

    for (const id of ids) {
      new Setting(containerEl)
        .setName(this.plugin.getPluginLabel(id))
        .setDesc(id)
        .addDropdown((dropdown) => this.addPresentationDropdown(
          dropdown,
          this.plugin.settings.pluginModes[id] || 'default',
          async (value) => {
            if (value === 'default') delete this.plugin.settings.pluginModes[id];
            else this.plugin.settings.pluginModes[id] = value;
            await this.plugin.saveSettings();
          },
          true,
        ));
    }

    new Setting(containerEl)
      .setName('Show diagnostics')
      .setDesc('Inspect detected menu contributions and unidentified callers.')
      .addButton((button) => button
        .setButtonText('Show diagnostics')
        .onClick(() => this.plugin.showDiagnostics()));
  }
}

module.exports = { default: EasyMenuPlugin };
