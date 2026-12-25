## 0.3.0

Adds a bindable, keyboard-first way to navigate long notes. All existing features and settings are unchanged.

- **New command: Open outline and focus search** — bind it in **Settings → Hotkeys**. Pressing it opens the outline, clears the previous search, and puts the cursor in the search box (even for notes with fewer headings than the `Minimum headings` threshold).
- **Keyboard flow in the search box**: `Enter` jumps to the first matching heading (or the one selected with ↑/↓), ↑/↓ move through matches with a visible focus row, and `Esc` clears the query or closes the panel and returns focus to the editor.

Compare: `0.2.1...0.3.0`

## 0.2.1

Compatibility and stability update for Obsidian 1.16+. No new features; all existing behavior is unchanged.

- **Obsidian 1.16+ Reading view**: clicking a heading now jumps to it in the preview; section actions (Copy / Cut / Delete) in Reading mode show a notice to switch to edit mode instead of failing silently; the outline refreshes when panes or the layout change.
- **Hover reliability in multiple windows**: hover-to-expand and auto-close no longer stop responding after reloading the plugin while a settings window is focused, or when the editor is moved to a popped-out window.
- **Copy fallback** now uses the editor's window document, so section copy works correctly when a settings window is also open.

Compare: `0.2.0...0.2.1`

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
