/**
 * 界面文案双语表（中文 / English）。
 * 语言设置 language: 'auto' 跟随系统（Obsidian 界面语言），也可手动锁定 zh / en。
 * 用 t('key') 取当前生效语言的文案；带变量的用 {name} 占位。
 */

export type LangSetting = 'auto' | 'zh' | 'en';
export type UiLang = 'zh' | 'en';

const EN = {
	commandOpenSearch: 'Open outline and focus search',
	noticeNoMarkdownView: 'Open a note first to use the outline',
	searchPlaceholder: 'Search headings…',
	searchCount: '{n} found',
	emptyNoHeadings: 'No headings in this note',
	emptyNoMatch: 'No matching headings',
	previewEmpty: '(No content in this section)',
	modeLabelNormal: 'Normal: closes when the pointer leaves',
	modeLabelPinned: 'Pinned: stays over the text while editing',
	modeAriaPrefix: 'Outline display mode: ',
	modeNameNormal: 'Normal',
	modeNamePinned: 'Pinned',
	foldAllAria: 'Collapse all headings',
	unfoldAllAria: 'Expand all headings',
	branchExpandAria: 'Expand this branch',
	branchCollapseAria: 'Collapse this branch',

	langName: 'Language',
	langDesc: 'Follows the system language by default. You can also switch between Chinese and English manually.',
	langAuto: 'System default',
	langZh: '简体中文',
	langEn: 'English',

	schemeName: 'Visual style',
	schemeDesc: 'Zoom expand: hovering a tick zooms it into the outline panel immediately. Wave preview: slide along the rail to see a wave and a section preview card; pause to reveal the panel (the rail stays visible for scrubbing, and clicking a tick jumps to that heading).',
	schemeV1: 'Zoom expand',
	schemeV2: 'Wave preview',

	sideName: 'Rail position',
	sideDesc: 'Which side of the editing pane shows the outline rail (relative to the current split pane).',
	sideRight: 'Right',
	sideLeft: 'Left',

	modeName: 'Outline display mode',
	modeDesc: 'Normal = closes when the pointer leaves. Pinned = stays over the text, even while editing.',

	tickWidthName: 'Tick length',
	tickWidthDesc: 'Resting length of each tick on the rail in pixels (default 10).',

	minHeadingsName: 'Minimum headings',
	minHeadingsDesc: 'Hides the rail when the note has fewer headings than this (default 2).',

	dwellName: 'Hover delay',
	dwellDesc: 'How long the pointer must rest on the rail before the outline panel opens (ms; 0 = open immediately; defaults to 700 ms in Wave preview).',

	railAutoHideName: 'Auto-hide rail',
	railAutoHideDesc: 'The rail stays hidden until the pointer approaches the edge of the editing pane on its side (or reaches the rail).',

	maxTicksName: 'Maximum headings',
	maxTicksDesc: 'Maximum number of headings shown on the rail and in the outline panel (10–120).',

	panelMaxLevelName: 'Panel heading depth',
	panelMaxLevelDesc: 'Headings deeper than this level are omitted from the panel, but still have ticks on the rail (1–6; default 6 = all).',

	panelWidthName: 'Outline panel width',
	panelWidthDesc: 'Width of the outline panel (200–600 px, default 320 px). Long titles are truncated with an ellipsis.',

	fontSizeName: 'Font size',
	fontSizeDesc: 'Text size in the outline panel (px, 11–18, default 13).',

	levelTagsName: 'Show heading levels',
	levelTagsDesc: 'Prefix each row in the outline with H1, H2, H3…',

	guidesName: 'Indent guides',
	guidesDesc: 'Draw a vertical guide line before child headings in the outline panel to make the hierarchy clearer.',

	foldArrowsName: 'Fold arrows',
	foldArrowsDesc: 'Show a fold arrow before rows that have sub-headings in the outline panel (fold or expand individual branches).',

	sectionActionsName: 'Section actions',
	sectionActionsDesc: 'Right-click a heading in the outline to copy, cut, or delete that whole section (the heading and everything under it, up to the next same-or-higher level heading). Off by default.',
	sectionConfirmName: 'Confirm before deleting',
	sectionConfirmDesc: 'Ask for confirmation before deleting a section. Deletion is undoable with Ctrl/Cmd+Z.',
	sectionEditModeOnly: 'Switch to Edit or Source mode to copy, cut, or delete a section.',
	menuCopySection: 'Copy section',
	menuCutSection: 'Cut section',
	menuDeleteSection: 'Delete section',
	sectionCopied: 'Section copied',
	sectionCut: 'Section cut',
	sectionDeleted: 'Section deleted',
	sectionCopyFailed: 'Could not copy section to clipboard',
	deleteConfirmTitle: 'Delete section',
	deleteConfirmBody: 'Delete “{name}” and everything under it? This cannot be undone from the outline; use Ctrl/Cmd+Z in the editor to undo.',
	deleteConfirmAction: 'Delete',
	cancel: 'Cancel',
} as const;

type Key = keyof typeof EN;

const ZH: Record<Key, string> = {
	commandOpenSearch: '打开大纲并聚焦搜索框',
	noticeNoMarkdownView: '请先打开一篇笔记再使用大纲',
	searchPlaceholder: '搜索标题…',
	searchCount: '{n} 个',
	emptyNoHeadings: '当前笔记没有标题',
	emptyNoMatch: '没有匹配的标题',
	previewEmpty: '（本节暂无正文）',
	modeLabelNormal: '普通：鼠标移开就收起',
	modeLabelPinned: '固定：浮在正文上，编辑时也不收起',
	modeAriaPrefix: '大纲显示方式：',
	modeNameNormal: '普通',
	modeNamePinned: '固定',
	foldAllAria: '折叠全部标题',
	unfoldAllAria: '展开全部标题',
	branchExpandAria: '展开此分支',
	branchCollapseAria: '折叠此分支',

	langName: '界面语言',
	langDesc: '默认跟随系统语言；也可以手动切换中文 / English。',
	langAuto: '跟随系统',
	langZh: '中文',
	langEn: 'English',

	schemeName: '视觉效果',
	schemeDesc: '缩放展开：鼠标碰到短横立即放大弹出大纲面板；波浪预览：沿导轨滑动看波浪与章节预览卡，停住一下才滑出面板（导轨始终可见、可继续滑动刷选，点击短横直接跳转）',
	schemeV1: '缩放展开',
	schemeV2: '波浪预览',

	sideName: '触发条位置',
	sideDesc: '大纲触发条显示在编辑区左侧还是右侧（相对当前分屏窗口）',
	sideRight: '右侧',
	sideLeft: '左侧',

	modeName: '大纲显示方式',
	modeDesc: '普通=鼠标移开收起；固定=浮在正文上、编辑时也不收起',

	tickWidthName: '短横长度',
	tickWidthDesc: '触发条上短横平时的长度（像素，默认 10）',

	minHeadingsName: '最少标题数',
	minHeadingsDesc: '标题少于这个数量时不显示触发条（默认 2，即标题少于两个时隐藏）',

	dwellName: '停留延迟',
	dwellDesc: '鼠标在触发条上停住多久才展开大纲面板（毫秒，0 = 立即展开；波浪预览下默认 700ms）',

	railAutoHideName: '平时隐藏导轨',
	railAutoHideDesc: '触发条平时看不见，鼠标靠近编辑区那一侧边缘（或在触发条上）时才浮出来',

	maxTicksName: '最多显示标题数',
	maxTicksDesc: '触发条与大纲面板最多显示的标题数量（10–120）',

	panelMaxLevelName: '面板展开层级',
	panelMaxLevelDesc: '超过此层级的标题不进入大纲面板，但触发条上仍有它的刻度（1–6，默认 6 为全部）',

	panelWidthName: '大纲面板宽度',
	panelWidthDesc: '大纲面板的宽度（200–600px，默认 320px）；标题过长会自动省略',

	fontSizeName: '字号',
	fontSizeDesc: '大纲面板文字大小（像素，11–18，默认 13）',

	levelTagsName: '显示标题级别',
	levelTagsDesc: '完整大纲里每行前面标上 H1、H2、H3……',

	guidesName: '缩进竖线',
	guidesDesc: '大纲面板里每个标题下面的子标题前画一条竖向引导线，层级关系更清楚',

	foldArrowsName: '折叠箭头',
	foldArrowsDesc: '大纲面板里有子标题的行前面显示折叠箭头（可单条折叠/展开）',

	sectionActionsName: '章节操作',
	sectionActionsDesc: '在大纲标题上右键，可复制、剪切或删除整个章节（标题及其下属全部内容，直到下一个同级或更高级标题）。默认关闭。',
	sectionConfirmName: '删除前确认',
	sectionConfirmDesc: '删除章节前弹出确认框。删除后可在编辑器里用 Ctrl/Cmd+Z 撤销。',
	sectionEditModeOnly: '请切换到编辑模式（实时预览或源码）后再使用章节操作',
	menuCopySection: '复制章节',
	menuCutSection: '剪切章节',
	menuDeleteSection: '删除章节',
	sectionCopied: '章节已复制',
	sectionCut: '章节已剪切',
	sectionDeleted: '章节已删除',
	sectionCopyFailed: '复制章节到剪贴板失败',
	deleteConfirmTitle: '删除章节',
	deleteConfirmBody: '删除「{name}」及其下属全部内容？删除后可在编辑器里用 Ctrl/Cmd+Z 撤销。',
	deleteConfirmAction: '删除',
	cancel: '取消',
};

let current: UiLang = 'en';

/** 读取系统/宿主界面语言：Obsidian 把界面语言存在 localStorage.language，缺失时退化到 document.lang / navigator.language */
export function systemLang(): UiLang {
	let code = '';
	try {
		code = window.localStorage.getItem('language') || '';
	} catch {
		/* localStorage 不可用时忽略 */
	}
	if (!code) code = activeDocument.documentElement.lang || navigator.language || 'en';
	return /^zh/i.test(code) ? 'zh' : 'en';
}

export function resolveLang(setting: LangSetting): UiLang {
	return setting === 'auto' ? systemLang() : setting;
}

/** 按设置项切换当前生效语言 */
export function setLang(setting: LangSetting): void {
	current = resolveLang(setting);
}

export function currentLang(): UiLang {
	return current;
}

/** 取文案；vars 用于替换 {name} 占位 */
export function t(key: Key, vars?: Record<string, string | number>): string {
	let s: string = current === 'zh' ? ZH[key] : EN[key];
	if (vars) {
		for (const k of Object.keys(vars)) {
			s = s.split(`{${k}}`).join(String(vars[k]));
		}
	}
	return s;
}
