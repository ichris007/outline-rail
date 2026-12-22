## 0.2.0

Incremental update on top of 0.1.0. Adds section-level actions; all existing features are unchanged.

- **Section actions** (right-click a heading in the outline): Copy Section, Cut Section, and Delete Section. The section range runs from the selected heading up to the next heading of the same or higher level, so nested sub-sections are included. Copy includes the heading itself.
- Deletion goes through the editor and can be undone with Ctrl/Cmd+Z.
- Two new settings: enable section actions (off by default) and confirm before deleting (on by default).

Compare: `0.1.0...0.2.0`

## 0.1.0

First release of Outline Rail.

- Two visual styles: **Zoom expand** (hover to open the outline immediately) and **Wave preview** (wave + section preview card while sliding, pause to open the outline, click a tick to jump).
- Searchable, foldable outline panel with heading-level indentation, level tags, indent guides, and fold arrows.
- Configurable rail side, tick length, minimum headings, hover delay, panel depth, width, and font size.
- Normal / Pinned display modes; auto-hide rail option.
- Interface language follows the system by default, with manual Chinese / English switching.
- Works on desktop and mobile. No network requests; all data stays in your vault.

Requires Obsidian 1.4.0 or later.
