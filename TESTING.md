# Testing

## Automated checks

Run with Node.js 24:

```bash
npm ci
npm run check
npm run build
```

The automated checks validate:

- JavaScript syntax in the maintained source.
- Manifest JSON and required Obsidian fields.
- Version consistency between `manifest.json` and `versions.json`.
- Presence of the generated production files after the build.
- JavaScript syntax in the generated `main.js`.

These checks do not simulate Obsidian's context-menu lifecycle and do not prove compatibility with other plugins.

## Manual Obsidian test matrix

Test the release in a disposable or backed-up vault before publishing.

### Basic presentation

- [ ] Enable Easy Menu and open context menus contributed by several community plugins.
- [ ] Confirm the global **Labelled sections** mode groups items under the expected contributor headings.
- [ ] Confirm the global **Submenus** mode creates usable submenus.
- [ ] Confirm the section headings are dimmed, bold, underlined and non-clickable.
- [ ] Confirm ordinary menu items remain clickable and retain their expected actions.

### Per-plugin overrides

- [ ] **Use default** follows the global presentation setting.
- [ ] **Labelled sections** overrides a global submenu setting.
- [ ] **Submenu** overrides a global labelled-section setting.
- [ ] **Ignore** leaves the selected plugin's menu items in their original positions, without Easy Menu headings, separators, wrappers or grouping.
- [ ] Settings persist after restarting Obsidian.

### Compatibility and error handling

- [ ] Check diagnostics with the normal installed plugin set.
- [ ] Check diagnostics with another plugin that also wraps or modifies menu creation, if available.
- [ ] Disable and re-enable Easy Menu; confirm menu creation continues to work.
- [ ] Unload Easy Menu while other plugins remain enabled; confirm its wrapper no longer applies grouping.
- [ ] Test submenu fallback by using an Obsidian/runtime environment where `setSubmenu()` is unavailable, if practical.
- [ ] Confirm one plugin's menu callback error does not prevent unrelated menu items from appearing, where a reproducible test case is available.

### Regression

- [ ] Test the Commander plugin, including commands contributed on behalf of other plugins.
- [ ] Test Easy Symlinker.
- [ ] Test at least one plugin that contributes ordinary context-menu items.
- [ ] Confirm command-owner diagnostics do not change grouping.

## Evidence and release status

Record the Obsidian version, operating system, enabled community plugins, test result and any console errors for each manual test session.

Do not describe a behaviour as tested unless it has actually been exercised in Obsidian. Passing the automated checks only establishes syntax, metadata and build integrity.
