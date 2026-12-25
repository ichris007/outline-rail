# Changelog

All notable changes to this plugin are documented here.

## 0.3.0 (2026-12-25)

### Added

- **Keyboard-first outline command**: a new command, **Open outline and focus search**, can be bound to any hotkey in **Settings → Hotkeys**. It opens the outline, clears the previous query, and focuses the search box so you can jump to a heading without touching the mouse.
- **Search box keyboard flow**: `Enter` jumps to the first matching (or ↑/↓ selected) heading, `↑` / `↓` cycle through matches with a visible focus row that scrolls into view, and `Esc` clears the query or closes the panel and returns focus to the editor.

## 0.2.1 (2026-12-24)

### Fixed

- Obsidian 1.16+ compatibility: clicking a heading in the outline now works in the new standalone Reading view (jumps to the heading in the preview), section actions in Reading mode show a notice asking to switch to edit mode instead of silently failing, and the outline refreshes when panes or layout change.
- Hover interactions no longer break when the plugin is reloaded while a settings window is focused, or when the editor is moved to a popped-out window. Global mouse tracking and hit testing now follow the document of the editor pane that hosts the rail.

## 0.2.0 (2026-12-22)

### Added

- Section-level actions: right-click a heading in the outline panel to Copy Section, Cut Section, or Delete Section. The range extends from the selected heading to the next heading of the same or higher level, including all nested sub-sections; copied content includes the heading itself.
- Two settings: **Section actions** (off by default) and **Confirm before deleting** (on by default, shows a confirmation with the section name).
- Deletion is performed through the editor and can be undone with Ctrl/Cmd+Z.

## 0.1.0 (2026-12-21)

First public release.

### Added

- Two visual styles, selectable in settings:
  - **Zoom expand** — hovering the heading rail immediately expands the outline panel; the current heading's tick is highlighted.
  - **Wave preview** — a dock-style gaussian wave follows the pointer along the rail, a section preview card shows the heading and its opening text, and holding still reveals the full outline. The rail remains visible for scrubbing; clicking a tick jumps to that heading.
- Outline panel with heading-level indentation, search (multi-word, all terms must match, with highlighting), single-branch fold/expand and fold-all/expand-all.
- Heading-level tags (H1–H6), indent guides, fold arrows, configurable panel heading depth, panel width, font size, tick length, maximum headings, and minimum headings (default 2).
- Normal and Pinned display modes; the panel attaches to the active editor pane and follows split windows.
- Optional auto-hide rail that appears when the pointer approaches the editor edge.
- Interface language: follows the system language by default, with manual Chinese / English switching in settings.
- Chinese and English README, MIT license, and documentation for manual installation.
