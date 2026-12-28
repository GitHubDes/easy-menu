# Changelog

All notable changes to Easy Menu are documented here. Versions follow semantic versioning.

## [0.3.18] - Plugin ID correction

- Changed the plugin ID from `easyMenu` to `easy-menu` to comply with Obsidian's current manifest ID requirements.
- Updated the manual installation folder to `.obsidian/plugins/easy-menu/`.
- No intended changes to menu behaviour or settings.

## [0.3.17] - Initial GitHub source baseline

- Renamed the displayed plugin name to **Easy Menu**.
- Retained the original plugin ID (`easyMenu`) at the time of this release.
- No intended changes to menu behaviour or settings.

## [0.3.16]

- Updated the README to document all four per-plugin presentation options, including Ignore.
- Documentation-only update.

## [0.3.15]

- Added **Ignore** as a per-plugin presentation option.
- Ignore passes the contributing plugin's original menu-item callback directly to Obsidian, without Easy Menu wrappers, headings, separators or grouping.
- Added diagnostics for ignored menu items.

## [0.3.14]

- Tried a scoped section-heading brightness adjustment. This styling was not retained as the preferred baseline; the current styling is the dimmed 0.3.13 appearance.

## [0.3.13]

- Section headings are explicitly marked as labels and disabled where supported, making them non-clickable.
- Retained bold, underlined and dimmed heading styling.

## [0.3.12]

- Refactored repeated settings-dropdown construction.
- Centralised plugin ID de-duplication and sorting.
- Simplified enabled-plugin detection.

## [0.3.11]

- Improved hook installation and unloading safeguards.
- Added best-effort detection and warning for a possible pre-existing wrapper.
- Added validation and fallback handling for submenu creation.
- Removed unused experimental command-owner grouping code.

## [0.3.10]

- Retained bold and underlined section headings, with the original text colour, font size and spacing.

## [0.3.8]

- Restored reliable grouping by the plugin contributing each menu item.
- Removed experimental command-owner grouping from menu placement; command-owner detection remained diagnostic only.

## [0.3.3]

- Expanded diagnostics for enabled community plugins, identified contributors and unidentified menu calls.
- Improved unidentified call-stack samples.

## [0.3.0]

- Added settings for global presentation mode and per-plugin overrides.
- Added labelled-section and submenu presentation modes.
- Added submenu feature detection and fallback to labelled sections.

## [0.2.0]

- Introduced interception of `Menu.prototype.addItem()` to identify plugin contributions.

## [0.1.x]

- Initial experimental implementations.
