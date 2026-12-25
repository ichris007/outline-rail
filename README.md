# Outline Rail

[English](./README.md) | [简体中文](./README_ZH.md)

A quiet heading rail at the edge of your editor that opens into a full outline when you need it.

## Demos

**Zoom expand**

![Zoom expand demo](./screenshot/outline_rail_zoom.gif)

**Wave preview**

![Wave preview demo](./screenshot/outline_rail_wave.gif)

## Features

### Two visual styles

- **Zoom expand** — one short tick per heading. Hover the rail and the panel zooms out instantly; the current section's tick is highlighted. Hovering a row brightens its text and grows its line.
- **Wave preview** — a dock-style wave follows your cursor along the rail. A card previews the heading and the opening lines of that section. Hold still for a moment and the outline slides out beside the rail; keep sliding on the rail to scrub through the outline. Click a tick to jump straight to that heading.

### Outline panel

- Search headings (multiple words, all must match) with highlighted matches.
- **Keyboard-first navigation**: bind **Open outline and focus search** to a hotkey in **Settings → Hotkeys**. Press the hotkey, type a few letters, use ↑/↓ to pick a match, and press Enter to jump straight to that heading — no mouse needed. Esc clears the search or closes the panel.
- Fold and expand individual branches, or all headings at once.
- Indentation by heading level, optional H1–H6 level tags and indent guides.
- Click a heading to jump to it. The current section stays highlighted while you scroll or edit.
- Two display modes: **Normal** closes the panel when the pointer leaves; **Pinned** keeps it open over the text while editing.
- The panel attaches to the active editor pane, so it follows your split windows.

### Settings

Visual style, rail side, display mode, tick length, minimum number of headings, hover delay, max headings, panel heading depth, panel width, font size, level tags, indent guides, fold arrows, auto-hide rail, and interface language (follow system / Chinese / English).

The interface language follows Obsidian's language by default and can be switched manually in the plugin settings.

## Install

### From Community plugins

1. In Obsidian, open **Settings → Community plugins**.
2. Turn off Restricted mode, select **Browse**, and search for **Outline Rail**.
3. Select **Install**, then **Enable**.

### Manual install

Download `main.js`, `manifest.json`, and `styles.css` from the latest [Release](https://github.com/ichris007/outline-rail/releases) and put them in:

```text
<your vault>/.obsidian/plugins/outline-rail/
```

Then reload Obsidian and enable the plugin.

## Usage

- Move the pointer to the rail on the side of the editor. With **Zoom expand**, the outline opens right away; with **Wave preview**, slide along the rail to see the wave and preview card, then pause to open the outline.
- Click a heading in the panel to jump to it. In Normal mode the panel closes after the jump; in Pinned mode it stays open.
- Use the top-right buttons to fold/unfold all headings or switch the display mode. Use the search box to filter headings.
- For mouse-free navigation, search for **Open outline and focus search** in **Settings → Hotkeys** and assign a shortcut. Press it to open the outline with the cursor in the search box, then type, choose with ↑/↓, and press Enter. Esc clears the query or closes the panel.

## Privacy

Everything happens locally inside Obsidian. The plugin makes no network requests, collects no data, and reads only the current note to build the outline and section previews.

## Development

```bash
npm install
npm run build
```

The build runs TypeScript checking and bundles `src/main.ts` and `src/i18n.ts` into `main.js` with esbuild.

## Acknowledgements

Thanks to [gogoga-outline](https://github.com/jackweigogoga/gogoga-outline) by jackweigogoga, and to WorkBuddy's "conversation list hover preview cards". The wave rail and the section preview card in this plugin were inspired by them — with gratitude.

Feature suggestions from the Reddit community:

- **u/Silver_7354** suggested the keyboard-first command (**Open outline and focus search**) and the search-box keyboard shortcuts in 0.3.0.
- **u/ClimateWise2966** suggested the section-level actions (Copy / Cut / Delete Section) in 0.2.0.

## License

[MIT](./LICENSE) © iChris007 (Chris)
