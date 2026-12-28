# Easy Menu

An Obsidian plugin that organises community-plugin context-menu contributions into labelled sections or submenus, with per-plugin overrides.

## Why use Easy Menu?

As you install more Obsidian community plugins, their context-menu contributions can quickly become cluttered. Finding the command you want can mean scrolling through a long list of unrelated options.

**Easy Menu brings order to the chaos.**

It automatically groups menu entries by the plugin that provides them, making context menus easier to scan and navigate. Choose clearly labelled sections or compact submenus to suit your preference, while retaining the original commands and functionality of the contributing plugins.

You can also decide how individual plugins are handled, leaving some untouched while organising others. Whether you use a handful of plugins or dozens, Easy Menu helps keep your right-click menus manageable.

Easy Menu changes only how menu items are presented. The commands remain exactly as provided by their original plugins, with their functionality unchanged.

## Features

- Group context-menu items by the community plugin that contributes them.
- Choose **Labelled sections** or **Submenus** as the global default.
- Set an individual presentation mode for each installed community plugin:
  - **Use default** — inherit the global setting.
  - **Labelled sections** — place the plugin's items under a labelled heading.
  - **Submenu** — place the plugin's items in a submenu.
  - **Ignore** — pass the plugin's menu items through without Easy Menu grouping or wrapping.
- Inspect interception diagnostics, including identified contributors and unidentified menu calls.
- Keep section headings bold, underlined, dimmed and non-clickable.

## Installation

Install Easy Menu from Obsidian's Community Plugins browser when it is available there.

For manual installation, copy `main.js`, `manifest.json`, and `styles.css` from a GitHub Release into:

```text
<Vault>/.obsidian/plugins/easy-menu/
```

Restart or reload Obsidian, then enable **Easy Menu** under **Settings → Community plugins**.

## Settings

The global default applies to plugins without an individual override. It can be set to **Labelled sections** or **Submenus**.

Each installed community plugin has four options:

| Option | Behaviour |
|---|---|
| Use default | Inherits the global presentation setting. |
| Labelled sections | Adds a non-clickable heading for the contributing plugin. |
| Submenu | Places the plugin's items in a submenu. |
| Ignore | Passes the original menu-item callback directly to Obsidian without Easy Menu grouping, headings, separators or wrapping. |

## Diagnostics

Open **Settings → Easy Menu** and use the diagnostics command/button to inspect menu interception. Diagnostics distinguish identified plugin contributions from calls that Easy Menu cannot attribute.

A plugin with no identified menu items is not necessarily being missed. It may not contribute to the menus observed during the session, may use another menu mechanism, or may not have opened a relevant menu.

## Compatibility and limitations

Easy Menu identifies menu contributors by inspecting the JavaScript call stack when Obsidian's `Menu.prototype.addItem()` is called. It wraps that method so it can associate menu items with the contributing community plugin.

This is a runtime interception technique rather than a dedicated public Obsidian extension point. Other plugins may also wrap the same method, and load order can affect what Easy Menu observes. Detection of pre-existing third-party wrappers is best-effort.

Submenu presentation uses the runtime `MenuItem.setSubmenu()` method when available. This method is not part of the stable public API; Easy Menu checks that it is usable and falls back to labelled sections if it is not.

Command-owner matching is diagnostic only. It does not move menu items away from the plugin that contributed them.

Easy Menu is compatible with desktop and mobile versions of Obsidian.

## Building from source

Use **Node.js 24** to match the GitHub Actions environment.

```bash
npm ci
npm run check
npm run build
```

The maintained source files are in `src/`. The production `main.js` and `styles.css` are also included at the repository root for direct installation. The build regenerates these production files; GitHub Actions validates the source, performs a clean build and uploads the installable files as an artifact. The build uses Terser 5.39.0, invoked through npx, to generate the minified production JavaScript file. Terser is downloaded automatically when required.

See:

- [DESIGN.md](DESIGN.md) for the implementation and architecture.
- [TESTING.md](TESTING.md) for automated checks and manual Obsidian testing.
- [CHANGELOG.md](CHANGELOG.md) for release history.

GitHub Actions runs validation and a clean build on Windows for pushes to `main`, pull requests targeting `main`, and manual runs. Build artifacts are retained for 30 days. GitHub Releases are the published distribution; the workflow does not publish releases automatically.

## Development

Easy Menu was developed collaboratively with assistance from ChatGPT. Implementation and documentation were iterated through code review and hands-on testing in Obsidian. The release notes and testing guide distinguish automated checks from behaviour verified in Obsidian.

## License

MIT. See [LICENSE](LICENSE).
