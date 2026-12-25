import { Plugin, PluginSettingTab, Setting, MarkdownView, App, Menu, setIcon, TFile, Notice, Modal } from 'obsidian';
import { setLang, t, type LangSetting } from './i18n';

type PanelMode = 'normal' | 'pinned';
/** 视觉方案：v1=缩放展开（悬停即弹面板）；v2=波浪预览（导轨波浪+章节预览卡+停住滑出面板） */
type VisualScheme = 'v1' | 'v2';

interface OutlineRailSettings {
	/** 界面语言：auto=跟随系统，zh=中文，en=English */
	language: LangSetting;
	visualScheme: VisualScheme;
	side: 'left' | 'right';
	maxTicks: number;
	panelWidth: number;
	panelMode: PanelMode;
	/** 面板展开层级：超过此层级的标题不入面板（触发条仍有刻度） */
	panelMaxLevel: number;
	/** 大纲面板字号（像素） */
	panelFontSize: number;
	/** 行前显示 H1/H2… */
	levelTags: boolean;
	/** 触发条短横平时长度（像素） */
	tickWidth: number;
	/** 标题少于这个数量时隐藏触发条 */
	minHeadings: number;
	/** 鼠标停住多久才展开（毫秒，0 = 立即） */
	dwellDelay: number;
	/** 缩进竖线 */
	guides: boolean;
	/** 折叠箭头开关 */
	foldArrows: boolean;
	/** 平时隐藏导轨，鼠标靠近边缘才浮出 */
	railAutoHide: boolean;
	/** 启用章节操作：右键大纲标题复制 / 剪切 / 删除整章 */
	sectionActions: boolean;
	/** 删除章节前弹确认框 */
	sectionConfirm: boolean;
}

const DEFAULT_SETTINGS: OutlineRailSettings = {
	language: 'auto',
	visualScheme: 'v1',
	side: 'right',
	maxTicks: 60,
	panelWidth: 320,
	panelMode: 'normal',
	panelMaxLevel: 6,
	panelFontSize: 13,
	levelTags: false,
	tickWidth: 10,
	minHeadings: 2,
	dwellDelay: 0,
	guides: false,
	foldArrows: true,
	railAutoHide: false,
	sectionActions: false,
	sectionConfirm: true,
};

interface HeadingItem {
	text: string;
	level: number;
	line: number;
}

/** 方案2（波浪预览）常量：波浪形状、导轨节奏 */
const WAVE_MAX_EXTRA = 34;   // 波峰最多额外加长的像素
const WAVE_BASE_H = 2;       // 静息厚度
const WAVE_MAX_EXTRA_H = 2;  // 波峰最多额外加厚（→4px）
const WAVE_SIGMA = 22;       // 高斯衰减半径
const RAIL_PITCH = 12;       // 每条短横占的高度（8px + 4px 间距）
const RAIL_GAP = 4;
const PREVIEW_CHARS = 140;

/** 洗掉 Markdown 记号，得到适合短预览的纯文本（移植自 gogoga-outline plainText） */
function plainText(md: string): string {
	return md
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/`([^`]*)`/g, '$1')
		.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
		.replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/^\s{0,3}>\s?/gm, '')
		.replace(/^\s*[-*+]\s+/gm, '')
		.replace(/^\s*\d+\.\s+/gm, '')
		.replace(/[*_~]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

export default class OutlineRailPlugin extends Plugin {
	settings!: OutlineRailSettings;
	private railEl: HTMLElement | null = null;
	private panelEl: HTMLElement | null = null;
	private headEl: HTMLElement | null = null;
	private listEl: HTMLElement | null = null;
	private searchInput: HTMLInputElement | null = null;
	private searchCountEl: HTMLElement | null = null;
	private foldBtn: HTMLElement | null = null;
	private modeBtn: HTMLElement | null = null;
	/** 当前挂载宿主（active leaf 的 containerEl），浮层相对它 absolute 定位 */
	private hostEl: HTMLElement | null = null;
	private headings: HeadingItem[] = [];
	private currentLine = -1;
	private closeTimer: number | null = null;
	private scrollEl: HTMLElement | null = null;
	private scrollHandler: (() => void) | null = null;
	/** 被折叠的标题 index 集合 */
	private collapsed = new Set<number>();
	private foldFile: TFile | null = null;
	/** 当前搜索词（空格分词，全部命中） */
	private query = '';
	private searchFocused = false;
	/** 键盘流在搜索结果中选中的标题 index（-1 = 未选，Enter 默认取第一个命中项） */
	private keyboardHeading = -1;
	private menuOpen = false;
	/** 折叠/展开后钉住面板：几何收缩会把鼠标甩出面板，被动 mouseleave 不应关闭。
	 *  只有用户真实移动鼠标超过阈值（foldAnchor → 当前坐标）才解除钉住。 */
	private foldHold = false;
	private foldAnchor = { x: -1, y: -1 };
	/** 全局最近一次鼠标坐标（用于判断指针是否真的在浮层上，而不是靠不靠谱的 mouseleave） */
	private pointer = { x: -1, y: -1 };
	/** 宿主视图所在窗口的 document（权威来源；activeDocument 是「当前聚焦窗口」，设置窗口激活时会错位） */
	private hostDoc: Document | null = null;
	/** 全局鼠标监听当前绑定的 document（与宿主窗口不一致时重绑，防止 pointer 坐标失效导致 hover 误关） */
	private boundDoc: Document | null = null;
	private boundDocCleanup: (() => void) | null = null;
	/** 停留延迟计时器（鼠标在触发条上停住 dwellDelay 毫秒才展开） */
	private dwellTimer: number | null = null;
	private dwellAnchor = { x: -1, y: -1 };

	// ---- 方案2（波浪预览）专属状态 ----
	private previewEl: HTMLElement | null = null;
	private previewTitleEl: HTMLElement | null = null;
	private previewBodyEl: HTMLElement | null = null;
	/** 方案2 导轨 item 列表（按导轨顺序）与 heading index 映射 */
	private railItemEls: HTMLElement[] = [];
	private railIdx: number[] = [];
	private railPos = new Map<number, number>();
	private centers: Float64Array | null = null;
	private waveRaf = 0;
	private waveLastY = 0;
	private waveBoosted = new Set<number>();
	private crest = -1;
	private resizeObs: ResizeObserver | null = null;
	private layoutRaf = 0;

	async onload(): Promise<void> {
		await this.loadSettings();
		setLang(this.settings.language);
		this.buildShell();
		this.registerEvents();
		// 命令 ID 不带插件 ID 前缀（Obsidian 自动加），注册后可在「设置 → 快捷键」里绑定
		this.addCommand({
			id: 'open-outline-search',
			name: t('commandOpenSearch'),
			callback: () => this.openSearchCommand(),
		});
		this.addSettingTab(new OutlineRailSettingTab(this.app, this));
		this.refreshAll();
	}

	onunload(): void {
		this.unbindGlobalMouse();
		this.unbindScroll();
		this.cancelDwell();
		this.resetWave();
		this.resizeObs?.disconnect();
		this.resizeObs = null;
		if (this.layoutRaf) {
			window.cancelAnimationFrame(this.layoutRaf);
			this.layoutRaf = 0;
		}
		this.railEl?.remove();
		this.panelEl?.remove();
		this.previewEl?.remove();
		this.hostEl?.removeClass('or-host');
		this.hostEl?.removeClass('or-scheme-2');
		this.hostEl = null;
		if (this.closeTimer !== null) {
			window.clearTimeout(this.closeTimer);
			this.closeTimer = null;
		}
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
		// 已移除的 always 模式：老数据里的残留值回退到普通
		if (this.settings.panelMode === ('always' as PanelMode)) {
			this.settings.panelMode = 'normal';
		}
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	private buildShell(): void {
		// 先创建游离节点，不挂 body；由 ensureHost() 挂到当前 active leaf
		this.railEl = activeDocument.createElement('div');
		this.railEl.className = 'or-rail';
		this.panelEl = activeDocument.createElement('div');
		this.panelEl.className = 'or-panel';

		// 面板头部：搜索框 + 折叠按钮 + 样式按钮
		this.headEl = this.panelEl.createDiv({ cls: 'or-panel-head' });
		this.searchInput = this.headEl.createEl('input', {
			cls: 'or-search-input',
			attr: { type: 'search', placeholder: t('searchPlaceholder'), spellcheck: 'false' },
		});
		this.searchCountEl = this.headEl.createSpan({ cls: 'or-search-count' });
		this.foldBtn = this.headEl.createEl('button', { cls: 'or-head-btn or-fold-btn', attr: { type: 'button' } });
		this.modeBtn = this.headEl.createEl('button', { cls: 'or-head-btn or-mode-btn', attr: { type: 'button' } });
		this.listEl = this.panelEl.createDiv({ cls: 'or-panel-list' });

		// 方案2 专属：章节预览卡（挂到 hostEl，绝对定位）
		this.previewEl = activeDocument.createElement('div');
		this.previewEl.className = 'or-preview';
		this.previewTitleEl = this.previewEl.createDiv({ cls: 'or-preview-title' });
		this.previewBodyEl = this.previewEl.createDiv({ cls: 'or-preview-body' });

		// 注意：foldBtn / modeBtn 不能 mousedown preventDefault —— 否则搜索框若还聚焦着，
		// 点按钮后焦点不会离开它，searchFocused 永远为 true，面板就再也关不掉了。
		// 关闭判定改由定时器到点时按最新状态（foldHold/searchFocused/指针位置）复核。
		this.foldBtn.addEventListener('click', (e) => {
			e.preventDefault();
			// 折叠会让面板高度收缩、按钮从鼠标下滑走 → 被动 mouseleave。
			// 记下点击坐标并钉住面板，只有鼠标真实移动后才解除，避免"一折叠就隐藏"。
			if (e.detail > 0) this.beginFoldHold(e.clientX, e.clientY);
			if (this.collapsed.size > 0) this.unfoldAll();
			else this.foldAll();
		});
		this.modeBtn.addEventListener('click', (e) => {
			e.preventDefault();
			this.openModeMenu(e);
		});
		this.searchInput.addEventListener('input', () => {
			this.keyboardHeading = -1;
			this.setQuery(this.searchInput!.value);
		});
		this.searchInput.addEventListener('keydown', (e) => this.handleSearchKeydown(e));
		this.searchInput.addEventListener('focus', () => {
			this.searchFocused = true;
			this.openPanel();
		});
		this.searchInput.addEventListener('blur', () => {
			this.searchFocused = false;
			this.scheduleClose();
		});

		this.applySide();
		this.applyPanelWidth();
		this.applyPanelFontSize();
		this.applyTickWidth();
		this.applyGuides();
		this.applyRailAutoHide();
		this.applyFoldArrows();
		this.updateModeBtn();

		// 触发条悬停：
		//   方案1（缩放展开）——停留延迟（dwellDelay）后才展开；鼠标在触发条上移动会重新计时
		//   方案2（波浪预览）——滑动激波浪+预览卡，停住 dwellDelay 毫秒才滑出面板
		this.railEl.addEventListener('mouseenter', (e) => {
			if (this.settings.visualScheme === 'v2') {
				this.cancelClose();
				this.queueWave(e);
				return;
			}
			this.scheduleDwell(e);
		});
		this.railEl.addEventListener('mousemove', (e) => {
			if (this.settings.visualScheme === 'v2') {
				this.queueWave(e);
				return;
			}
			this.handleRailDwellMove(e);
		});
		this.railEl.addEventListener('mouseleave', () => {
			if (this.settings.visualScheme === 'v2') {
				this.cancelDwell();
				this.resetWave();
				this.scheduleClose();
				return;
			}
			this.cancelDwell();
			this.scheduleClose();
		});
		// 方案2：点导轨任意位置 → 跳到离鼠标最近的那条短横对应的标题（不需要正好点中 2px 细线）
		this.railEl.addEventListener('mousedown', (e) => e.preventDefault());
		this.railEl.addEventListener('click', (e) => {
			if (this.settings.visualScheme !== 'v2') return;
			const k = this.nearestItem(e.clientY);
			if (k < 0) return;
			const hi = this.railIdx[k];
			const h = hi !== undefined ? this.headings[hi] : undefined;
			if (!h) return;
			this.resetWave();
			this.jumpTo(h.line);
		});
		this.panelEl.addEventListener('mouseenter', () => {
			this.cancelDwell();
			this.openPanel();
		});
		this.panelEl.addEventListener('mouseleave', () => this.scheduleClose());
	}

	/**
	 * 把浮层挂到当前 active MarkdownView 的 containerEl（即分屏窗口的编辑区），
	 * 而非整个 app 的 body。切换分屏时自动重挂；无 Markdown 视图时隐藏。
	 */
	private ensureHost(): void {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (!view) {
			this.railEl?.addClass('or-hidden');
			this.panelEl?.addClass('or-hidden');
			this.previewEl?.addClass('or-hidden');
			return;
		}
		const host = view.containerEl;
		// 宿主所在窗口才是权威：设置窗口激活时 activeDocument 会指向设置窗口，
		// 但浮层元素挂在 host 上（ownerDocument 即主窗口/弹出窗口的 document）。
		this.hostDoc = host.ownerDocument;
		if (this.hostEl !== host) {
			this.hostEl?.removeClass('or-host');
			this.hostEl?.removeClass('or-scheme-2');
			host.addClass('or-host');
			host.appendChild(this.railEl!);
			host.appendChild(this.panelEl!);
			host.appendChild(this.previewEl!);
			this.hostEl = host;
			this.applyTickWidth();
			this.applySchemeClass();
			this.applyMode();
			// 窗格高度变了（分屏、拖窗口）：方案2 的导轨可容纳条数要重算
			this.resizeObs?.disconnect();
			if (typeof ResizeObserver !== 'undefined') {
				this.resizeObs = new ResizeObserver(() => {
					if (this.settings.visualScheme === 'v2') this.queueRailLayout();
				});
				this.resizeObs.observe(host);
			}
		}
		this.railEl?.removeClass('or-hidden');
		this.panelEl?.removeClass('or-hidden');
		this.previewEl?.removeClass('or-hidden');
	}

	/** 按当前视觉方案给宿主加 or-scheme-2 类（CSS 靠它隔离两套样式） */
	private applySchemeClass(): void {
		this.hostEl?.toggleClass('or-scheme-2', this.settings.visualScheme === 'v2');
	}

	/** 方案2：窗格尺寸变化后按帧重建导轨（容纳条数/压密跟着变） */
	private queueRailLayout(): void {
		if (this.layoutRaf) return;
		this.layoutRaf = window.requestAnimationFrame(() => {
			this.layoutRaf = 0;
			if (this.settings.visualScheme !== 'v2') return;
			this.renderRail();
		});
	}

	/** 切换界面语言（设置页调用）：更新搜索框提示、按钮提示与面板文案 */
	applyLanguage(): void {
		setLang(this.settings.language);
		if (this.searchInput) this.searchInput.placeholder = t('searchPlaceholder');
		this.updateModeBtn();
		this.renderPanel();
	}

	/** 切换视觉方案（设置页调用）：重挂类、重建导轨与面板 */
	applyScheme(): void {
		this.resetWave();
		if (this.settings.visualScheme !== 'v2') this.panelEl?.style.removeProperty('max-height');
		this.applySchemeClass();
		if (this.hostEl) this.ensureHost();
		this.rebuild();
		this.applyMode();
	}

	applySide(): void {
		const side = this.settings.side;
		this.railEl?.removeClass('or-rail--left', 'or-rail--right');
		this.panelEl?.removeClass('or-panel--left', 'or-panel--right');
		this.railEl?.addClass(`or-rail--${side}`);
		this.panelEl?.addClass(`or-panel--${side}`);
	}

	/** 把面板宽度注入 CSS 变量，styles.css 用 var(--or-panel-width) 消费 */
	applyPanelWidth(): void {
		this.panelEl?.style.setProperty('--or-panel-width', `${this.settings.panelWidth}px`);
	}

	/** 面板字号 → CSS 变量 var(--or-panel-font-size) */
	applyPanelFontSize(): void {
		this.panelEl?.style.setProperty('--or-panel-font-size', `${this.settings.panelFontSize}px`);
	}

	/** 触发条短横平时长度 → CSS 变量 var(--or-tick-w)（同时挂到宿主，供方案2 导轨宽度与面板偏移共用） */
	applyTickWidth(): void {
		const val = `${this.settings.tickWidth}px`;
		this.railEl?.style.setProperty('--or-tick-w', val);
		this.panelEl?.style.setProperty('--or-tick-w', val);
		this.hostEl?.style.setProperty('--or-tick-w', val);
	}

	/** 缩进竖线开关（面板根节点加类，CSS 用 or-guides 消费） */
	applyGuides(): void {
		this.panelEl?.toggleClass('or-guides', this.settings.guides);
	}

	/** 折叠箭头开关：关闭时清折叠态并隐藏顶部折叠按钮 */
	applyFoldArrows(): void {
		const on = this.settings.foldArrows;
		if (!on) this.collapsed.clear();
		this.foldBtn?.toggleClass('or-hidden', !on);
		this.updateFoldBtn();
	}

	/** 平时隐藏触发条开关 */
	applyRailAutoHide(): void {
		this.railEl?.toggleClass('or-rail--autohide', this.settings.railAutoHide);
		if (!this.settings.railAutoHide) this.railEl?.removeClass('or-rail--near');
	}

	/** 两种显示方式：普通（移开收起）/ 固定（移开不收）。视觉相同，仅关闭行为不同 */
	applyMode(): void {
		const mode = this.settings.panelMode;
		this.foldHold = false;
		this.updateModeBtn();
		if (mode === 'pinned') this.openPanel();
		else this.closePanel();
	}

	async setMode(mode: PanelMode): Promise<void> {
		this.settings.panelMode = mode;
		await this.saveSettings();
		this.applyMode();
	}

	updateModeBtn(): void {
		if (!this.modeBtn) return;
		const mode = this.settings.panelMode;
		const icon = mode === 'pinned' ? 'pin' : 'pin-off';
		if (this.modeBtn.dataset.icon !== icon) {
			this.modeBtn.dataset.icon = icon;
			setIcon(this.modeBtn, icon);
		}
		const labels: Record<PanelMode, string> = {
			normal: t('modeLabelNormal'),
			pinned: t('modeLabelPinned'),
		};
		this.modeBtn.setAttribute('aria-label', t('modeAriaPrefix') + labels[mode]);
	}

	openModeMenu(evt: MouseEvent): void {
		const menu = new Menu();
		const mode = this.settings.panelMode;
		const items: Array<[PanelMode, string, string]> = [
			['normal', t('modeNameNormal'), 'pin-off'],
			['pinned', t('modeNamePinned'), 'pin'],
		];
		for (const [m, label, icon] of items) {
			menu.addItem((item) => {
				item.setTitle(label).setIcon(icon).setChecked(m === mode);
				item.onClick(() => this.setMode(m));
			});
		}
		this.menuOpen = true;
		menu.onHide(() => window.setTimeout(() => {
			this.menuOpen = false;
			if (this.settings.panelMode === 'normal' && this.expandedHover() && !this.panelEl?.matches(':hover')) {
				this.scheduleClose();
			}
		}, 0));
		menu.showAtMouseEvent(evt);
	}

	private expandedHover(): boolean {
		return !!this.panelEl?.hasClass('is-open');
	}

	private registerEvents(): void {
		this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.refreshAll()));
		this.registerEvent(this.app.workspace.on('file-open', () => this.refreshAll()));
		this.registerEvent(this.app.workspace.on('layout-change', () => this.refreshAll()));
		this.registerEvent(this.app.metadataCache.on('changed', (file) => {
			if (file === this.app.workspace.getActiveFile()) {
				this.rebuild();
			}
		}));
		this.register(() => this.unbindGlobalMouse());
		this.register(() => this.unbindScroll());
		// 全局鼠标监听绑定到当前活动窗口；切换窗口时会重绑
		this.ensureGlobalDocEvents();
	}

	/** 解绑全局鼠标监听 */
	private unbindGlobalMouse(): void {
		this.boundDocCleanup?.();
		this.boundDocCleanup = null;
		this.boundDoc = null;
		this.pointer = { x: -1, y: -1 };
	}

	/**
	 * 把全局鼠标监听绑到「宿主视图所在窗口」的 document（不是 activeDocument）。
	 * 原因：activeDocument 是「当前聚焦窗口」，在设置窗口激活期间重载插件时会指向设置窗口，
	 * 而浮层元素挂在主窗口的 view.containerEl 上 → 全局 mousemove/mouseleave 永远不触发，
	 * pointer 停在 -1 → isPointerOverUi() 恒为 false → 面板 hover 后 160ms 被误关。
	 * Obsidian 1.16 起 pop-out 窗口同样是独立 document，宿主切到弹出窗口时也要跟着重绑。
	 */
	private ensureGlobalDocEvents(): void {
		const doc = this.hostDoc ?? activeDocument;
		if (doc === this.boundDoc) return;
		this.unbindGlobalMouse();
		this.boundDoc = doc;
		// 全局鼠标移动：记录指针坐标 + ① 折叠钉住的解除判定 ② 平时隐藏触发条时靠近边缘浮出
		const onMove = (e: MouseEvent) => {
			this.pointer = { x: e.clientX, y: e.clientY };
			this.handleFoldMove(e);
			this.handleRailNear(e);
		};
		// 指针移出整个窗口时补一次关闭判定（此时不会再收到 mousemove）
		const onLeave = () => {
			this.pointer = { x: -1, y: -1 };
			this.scheduleClose();
		};
		doc.addEventListener('mousemove', onMove);
		doc.documentElement.addEventListener('mouseleave', onLeave);
		doc.addEventListener('mouseleave', onLeave);
		this.boundDocCleanup = () => {
			doc.removeEventListener('mousemove', onMove);
			doc.documentElement.removeEventListener('mouseleave', onLeave);
			doc.removeEventListener('mouseleave', onLeave);
		};
	}

	/** 鼠标靠近分屏窗口边缘时显示自动隐藏的触发条 */
	private handleRailNear(e: MouseEvent): void {
		if (!this.settings.railAutoHide || !this.hostEl || !this.railEl) return;
		const rect = this.hostEl.getBoundingClientRect();
		const d = this.settings.side === 'right' ? rect.right - e.clientX : e.clientX - rect.left;
		this.railEl.toggleClass('or-rail--near', d >= 0 && d <= 56);
	}

	private refreshAll(): void {
		this.ensureHost(); // 先定 hostDoc，再按宿主窗口绑定全局鼠标监听
		this.ensureGlobalDocEvents();
		this.bindScroll();
		this.rebuild();
	}

	private unbindScroll(): void {
		if (this.scrollEl && this.scrollHandler) {
			this.scrollEl.removeEventListener('scroll', this.scrollHandler);
		}
		this.scrollEl = null;
		this.scrollHandler = null;
	}

	/**
	 * 仅返回「可编辑」的 MarkdownView。
	 * 1.16 起 Read 成为正式独立视图（可设为新标签页默认视图），Editor API 只对 Edit/Source 有效：
	 * 在 Reading 视图里 setCursor/scrollIntoView/replaceRange 不会写回源文件，必须先判模式。
	 */
	private editingView(): MarkdownView | null {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (!view) return null;
		try {
			if (typeof view.getMode === 'function' && view.getMode() === 'preview') return null;
			if (!(view as { editor?: unknown }).editor) return null;
		} catch {
			return null;
		}
		return view;
	}

	/** Reading 视图下的降级跳转：按标题顺序找预览区 h1..h6 滚动过去，不碰 Editor API */
	private scrollReadingHeading(line: number): boolean {
		const idx = this.headings.findIndex((h) => h.line === line);
		const host = this.hostEl;
		if (idx < 0 || !host) return false;
		try {
			const heads = host.querySelectorAll<HTMLElement>(
				'.markdown-preview-view h1, .markdown-preview-view h2, .markdown-preview-view h3, .markdown-preview-view h4, .markdown-preview-view h5, .markdown-preview-view h6'
			);
			const el = heads[idx];
			if (!el) return false;
			el.scrollIntoView({ block: 'start', behavior: 'smooth' });
			return true;
		} catch {
			return false;
		}
	}

	private bindScroll(): void {
		this.unbindScroll();
		const view = this.editingView();
		const cm = view ? (view.editor as unknown as { cm?: { scrollDOM?: HTMLElement } }).cm : undefined;
		if (cm?.scrollDOM) {
			this.scrollEl = cm.scrollDOM;
			this.scrollHandler = () => this.updateCurrentFromScroll();
			this.scrollEl.addEventListener('scroll', this.scrollHandler);
		}
	}

	private readHeadings(): void {
		const file = this.app.workspace.getActiveFile();
		if (file !== this.foldFile) {
			this.collapsed.clear();
			this.foldFile = file;
		}
		if (!file || file.extension !== 'md') {
			this.headings = [];
			return;
		}
		const cache = this.app.metadataCache.getFileCache(file);
		const raw = cache?.headings ?? [];
		this.headings = raw.slice(0, this.settings.maxTicks).map((h) => ({
			text: h.heading,
			level: h.level,
			line: h.position.start.line,
		}));
	}

	private computeCurrentLine(): number {
		const view = this.editingView();
		if (!view) return -1;
		const editor = view.editor;
		const cm = (editor as unknown as {
			cm?: {
				viewport?: { from: number };
				state?: { doc?: { lineAt(pos: number): { number: number } } };
				scrollDOM?: HTMLElement;
				lineBlockAtHeight?(h: number): { from: number };
			};
		}).cm;
		if (cm?.viewport && cm.state?.doc) {
			try {
				return cm.state.doc.lineAt(cm.viewport.from).number - 1;
			} catch { /* fall through */ }
		}
		if (cm?.scrollDOM && cm.state?.doc && cm.lineBlockAtHeight) {
			try {
				const block = cm.lineBlockAtHeight(cm.scrollDOM.scrollTop);
				return cm.state.doc.lineAt(block.from).number - 1;
			} catch { /* fall through */ }
		}
		try {
			return editor.getCursor().line;
		} catch {
			return -1;
		}
	}

	private currentIndex(): number {
		if (this.headings.length === 0 || this.currentLine < 0) return -1;
		let idx = 0;
		for (let i = 0; i < this.headings.length; i++) {
			const h = this.headings[i];
			if (h && h.line <= this.currentLine) idx = i;
			else break;
		}
		return idx;
	}

	// ---- 折叠树（基于 level）----

	/**  Parent = 往前找第一个层级更浅的标题 */
	private parentOf(i: number): number {
		const level = this.headings[i]?.level ?? 0;
		for (let j = i - 1; j >= 0; j--) {
			if ((this.headings[j]?.level ?? 0) < level) return j;
		}
		return -1;
	}

	/** 是否有（在面板层级内的）子标题可折叠 */
	private hasChildren(i: number): boolean {
		const lvl = this.headings[i]?.level ?? 0;
		if (lvl > this.settings.panelMaxLevel) return false;
		for (let j = i + 1; j < this.headings.length; j++) {
			const l = this.headings[j]?.level ?? 0;
			if (l <= lvl) break;
			if (l <= this.settings.panelMaxLevel) return true;
		}
		return false;
	}

	/** 祖先中有被折叠的，则本行不可见 */
	private isHiddenByFold(i: number): boolean {
		let p = this.parentOf(i);
		while (p >= 0) {
			if (this.collapsed.has(p)) return true;
			p = this.parentOf(p);
		}
		return false;
	}

	private foldAll(): void {
		if (!this.settings.foldArrows) return;
		this.collapsed.clear();
		for (let i = 0; i < this.headings.length; i++) {
			if (this.hasChildren(i)) this.collapsed.add(i);
		}
		this.renderPanel();
		this.updateFoldBtn();
	}

	private unfoldAll(): void {
		this.collapsed.clear();
		this.renderPanel();
		this.updateFoldBtn();
	}

	private toggleFold(i: number): void {
		if (this.collapsed.has(i)) this.collapsed.delete(i);
		else this.collapsed.add(i);
		this.renderPanel();
		this.updateFoldBtn();
	}

	private updateFoldBtn(): void {
		if (!this.foldBtn) return;
		const action = this.collapsed.size > 0 ? 'unfold' : 'fold';
		if (this.foldBtn.dataset.action === action) return;
		this.foldBtn.dataset.action = action;
		setIcon(this.foldBtn, action === 'unfold' ? 'chevrons-up-down' : 'chevrons-down-up');
		this.foldBtn.setAttribute('aria-label', action === 'unfold' ? t('unfoldAllAria') : t('foldAllAria'));
	}

	// ---- 停留延迟 ----

	private scheduleDwell(e: MouseEvent): void {
		if (this.headings.length < this.settings.minHeadings) return;
		// 面板已经开着（例如从面板移回触发条）：直接保持展开，并清掉可能排队的关闭定时器
		if (this.panelEl?.hasClass('is-open')) {
			this.openPanel();
			return;
		}
		const delay = Math.max(0, this.settings.dwellDelay);
		if (delay <= 0) {
			this.openPanel();
			return;
		}
		this.cancelDwell();
		this.dwellAnchor = { x: e.clientX, y: e.clientY };
		this.dwellTimer = window.setTimeout(() => {
			this.dwellTimer = null;
			this.openPanel();
		}, delay);
	}

	private handleRailDwellMove(e: MouseEvent): void {
		if (this.dwellTimer === null) return;
		const dx = e.clientX - this.dwellAnchor.x;
		const dy = e.clientY - this.dwellAnchor.y;
		// 鼠标在触发条上移动超过 5px：视为没停住，重新计时
		if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
		this.dwellAnchor = { x: e.clientX, y: e.clientY };
		window.clearTimeout(this.dwellTimer);
		this.dwellTimer = window.setTimeout(() => {
			this.dwellTimer = null;
			this.openPanel();
		}, Math.max(0, this.settings.dwellDelay));
	}

	private cancelDwell(): void {
		if (this.dwellTimer !== null) {
			window.clearTimeout(this.dwellTimer);
			this.dwellTimer = null;
		}
		this.dwellAnchor = { x: -1, y: -1 };
	}

	/** 取消排队中的关闭定时器（鼠标进入面板/触发条时调用） */
	private cancelClose(): void {
		if (this.closeTimer !== null) {
			window.clearTimeout(this.closeTimer);
			this.closeTimer = null;
		}
	}

	// ---- 方案2（波浪预览）：导轨波浪 / 章节预览卡 / 停留展开 ----

	/** 每次鼠标移动都重排 dwell 计时器：移动超过 6px 算"没停住"，只有真正停住才展开面板 */
	private trackDwellV2(e: MouseEvent): void {
		if (this.panelEl?.hasClass('is-open')) return;
		if (this.headings.length < this.settings.minHeadings) return;
		const delay = Math.max(0, this.settings.dwellDelay);
		if (delay <= 0) {
			this.openPanel();
			return;
		}
		const a = this.dwellAnchor;
		if (a.x >= 0 && Math.abs(e.clientX - a.x) < 6 && Math.abs(e.clientY - a.y) < 6) return;
		this.dwellAnchor = { x: e.clientX, y: e.clientY };
		if (this.dwellTimer !== null) window.clearTimeout(this.dwellTimer);
		this.dwellTimer = window.setTimeout(() => {
			this.dwellTimer = null;
			this.openPanel();
		}, delay);
	}

	/** 合并到下一帧：一次 mousemove 只算一次波浪 */
	private queueWave(e: MouseEvent): void {
		if (this.settings.visualScheme !== 'v2' || this.railItemEls.length === 0) return;
		this.waveLastY = e.clientY;
		this.trackDwellV2(e);
		if (this.waveRaf) return;
		this.waveRaf = window.requestAnimationFrame(() => {
			this.waveRaf = 0;
			this.wave(this.waveLastY);
		});
	}

	/** 每条短横的中心（相对导轨顶部），一次读完缓存；重建导轨时作废 */
	private railCenters(): Float64Array {
		if (!this.centers) {
			const items = this.railItemEls;
			const c = new Float64Array(items.length);
			for (let k = 0; k < items.length; k++) {
				const it = items[k];
				c[k] = it ? it.offsetTop + it.offsetHeight / 2 : 0;
			}
			this.centers = c;
		}
		return this.centers;
	}

	/** 离鼠标最近的短横（点在短横之间的空隙里也算点中它） */
	private nearestItem(clientY: number): number {
		const c = this.railCenters();
		if (!c.length || !this.railEl) return -1;
		const y = clientY - this.railEl.getBoundingClientRect().top;
		let lo = 0;
		let hi = c.length - 1;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if ((c[mid] ?? 0) < y) lo = mid + 1;
			else hi = mid;
		}
		if (lo > 0 && Math.abs((c[lo - 1] ?? 0) - y) <= Math.abs((c[lo] ?? 0) - y)) lo--;
		return lo;
	}

	/** 波浪：高斯衰减（只改鼠标 3σ 范围内的短横 + 上一帧鼓起需回落的），crest 换位时出预览卡或刷选面板 */
	private wave(mouseY: number): void {
		if (this.settings.visualScheme !== 'v2' || !this.railEl) return;
		const items = this.railItemEls;
		const c = this.railCenters();
		if (!c.length) return;
		const y = mouseY - this.railEl.getBoundingClientRect().top;
		const reach = WAVE_SIGMA * 3;
		const next = new Set<number>();
		const k = this.nearestItem(mouseY);
		if (k < 0) return;
		for (let i = k; i >= 0 && y - (c[i] ?? 0) <= reach; i--) next.add(i);
		for (let i = k + 1; i < c.length && (c[i] ?? 0) - y <= reach; i++) next.add(i);
		// 上一帧鼓起、这一帧要回落的：清空行内宽高，回落到 CSS 的静息值（不写死，短横长度设置仍生效）
		for (const i of this.waveBoosted) {
			if (next.has(i)) continue;
			const tick = items[i]?.firstElementChild as HTMLElement | null;
			if (!tick) continue;
			tick.style.removeProperty('width');
			tick.style.removeProperty('height');
		}
		for (const i of next) {
			const tick = items[i]?.firstElementChild as HTMLElement | null;
			if (!tick) continue;
			const dy = y - (c[i] ?? 0);
			const boost = Math.exp(-(dy * dy) / (2 * WAVE_SIGMA * WAVE_SIGMA));
			tick.style.width = this.settings.tickWidth + WAVE_MAX_EXTRA * boost + 'px';
			tick.style.height = WAVE_BASE_H + WAVE_MAX_EXTRA_H * boost + 'px';
		}
		this.waveBoosted = next;

		if (k !== this.crest) {
			if (this.crest >= 0 && items[this.crest]) items[this.crest]?.removeClass('is-crest');
			this.crest = k;
			if (k >= 0 && items[k]) {
				items[k]?.addClass('is-crest');
				const hi = this.railIdx[k];
				if (hi !== undefined) {
					if (this.panelEl?.hasClass('is-open')) {
						// 面板已展开：导轨变成刷选条，波峰驱动面板行高亮
						this.setFocusRow(hi);
					} else {
						this.showPreview(hi, items[k]);
					}
				}
			}
		}
	}

	/** 清掉波浪/波峰/预览与面板刷选行 */
	private resetWave(): void {
		if (this.waveRaf) {
			window.cancelAnimationFrame(this.waveRaf);
			this.waveRaf = 0;
		}
		const items = this.railItemEls;
		for (const i of this.waveBoosted) {
			const tick = items[i]?.firstElementChild as HTMLElement | null;
			if (!tick) continue;
			tick.style.removeProperty('width');
			tick.style.removeProperty('height');
		}
		this.waveBoosted = new Set();
		if (this.crest >= 0 && items[this.crest]) items[this.crest]?.removeClass('is-crest');
		this.crest = -1;
		this.hidePreview();
		this.clearFocusRow();
	}

	/** 方案2 的导轨自适应规划：先全放下；放不下只放高层级；最高一级还放不下就压密（76% 窗格高） */
	private railPlan(): { cap: number; pitch: number } {
		const hostH = this.hostEl?.clientHeight || 400;
		const avail = Math.max(40, hostH * 0.76 - 16);
		const fit = Math.max(1, Math.floor((avail + RAIL_GAP) / RAIL_PITCH));
		const n = this.headings.length;
		if (n <= fit) return { cap: 12, pitch: 0 };
		const levels = Array.from(new Set(this.headings.map((h) => h.level))).sort((a, b) => a - b);
		let cap = levels[0] ?? 12;
		for (const l of levels) {
			if (this.headings.filter((h) => h.level <= l).length <= fit) cap = l;
			else break;
		}
		const count = this.headings.filter((h) => h.level <= cap).length;
		return { cap, pitch: count > fit ? avail / count : 0 };
	}

	// ---- 方案2：章节预览卡 ----

	/** 该标题到下一个标题之间的正文，去 Markdown 记号，截 140 字 */
	private sectionPreview(index: number): string {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		const h = this.headings[index];
		if (!view || !h) return '';
		const editor = view.editor;
		const start = h.line + 1;
		const next = this.headings[index + 1];
		const end = next ? next.line : editor.lineCount();
		const lines: string[] = [];
		for (let l = start; l < end && lines.join(' ').length < 400; l++) {
			lines.push(editor.getLine(l));
		}
		const text = plainText(lines.join('\n'));
		return text.length > PREVIEW_CHARS ? text.slice(0, PREVIEW_CHARS) + '…' : text;
	}

	private showPreview(index: number, anchor: HTMLElement): void {
		if (this.settings.visualScheme !== 'v2') return;
		if (!this.previewEl || !this.previewTitleEl || !this.previewBodyEl || !this.hostEl || !this.railEl) return;
		const h = this.headings[index];
		if (!h) return;
		this.previewTitleEl.textContent = h.text;
		this.previewBodyEl.textContent = this.sectionPreview(index) || t('previewEmpty');
		const hostRect = this.hostEl.getBoundingClientRect();
		const railRect = this.railEl.getBoundingClientRect();
		const anchorRect = anchor.getBoundingClientRect();
		const half = this.previewEl.offsetHeight / 2;
		let top = anchorRect.top + anchorRect.height / 2 - hostRect.top;
		// 夹在宿主上下各留 8px，保证卡片不出编辑区
		top = Math.max(half + 8, Math.min(top, hostRect.height - half - 8));
		this.previewEl.style.top = `${top}px`;
		const gap = 12;
		if (this.settings.side === 'right') {
			this.previewEl.style.right = `${hostRect.right - railRect.left + gap}px`;
			this.previewEl.style.removeProperty('left');
		} else {
			this.previewEl.style.left = `${railRect.right - hostRect.left + gap}px`;
			this.previewEl.style.removeProperty('right');
		}
		this.previewEl.addClass('is-visible');
	}

	private hidePreview(): void {
		this.previewEl?.removeClass('is-visible');
	}

	// ---- 方案2：面板刷选高亮 ----

	/** 面板里和某个标题 index 对应的行：被折叠/未显示时用上方最近的一条可见行顶替 */
	private rowForHeading(index: number): HTMLElement | null {
		if (!this.listEl || index < 0) return null;
		const rows = Array.from(this.listEl.querySelectorAll<HTMLElement>('.or-item'));
		if (!rows.length) return null;
		let pick: HTMLElement | null = null;
		let best = -1;
		let first: HTMLElement | null = null;
		for (const r of rows) {
			const i = Number(r.getAttribute('data-index'));
			if (!first) first = r;
			if (i <= index && i > best) {
				best = i;
				pick = r;
			}
		}
		return pick ?? first;
	}

	private clearFocusRow(): void {
		this.listEl?.querySelectorAll('.or-item.is-focus').forEach((el) => el.removeClass('is-focus'));
	}

	/** 波峰换行时同步面板行高亮，并只在列表内部滚动到能看见 */
	private setFocusRow(index: number): void {
		if (!this.listEl) return;
		const row = this.rowForHeading(index);
		this.listEl.querySelectorAll('.or-item.is-focus').forEach((el) => {
			if (el !== row) el.removeClass('is-focus');
		});
		if (!row) return;
		row.addClass('is-focus');
		const r = row.getBoundingClientRect();
		const lr = this.listEl.getBoundingClientRect();
		if (r.top < lr.top) this.listEl.scrollTop -= lr.top - r.top + 4;
		else if (r.bottom > lr.bottom) this.listEl.scrollTop += r.bottom - lr.bottom + 4;
	}

	// ---- 搜索与键盘流 ----

	/** 命令入口：打开大纲并聚焦搜索框，配合自定义快捷键实现全程键盘跳转 */
	private openSearchCommand(): void {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (!view) {
			new Notice(t('noticeNoMarkdownView'));
			return;
		}
		this.ensureHost();
		this.rebuild();
		this.clearSearch();
		// 提前置位：命令面板关闭过程可能触发一次 blur，避免 160ms 后被 closeIfOutside 误关
		this.searchFocused = true;
		// 主动调用命令时绕过 minHeadings，避免标题少的笔记按了快捷键却没反应
		this.openPanel(true);
		const input = this.searchInput;
		if (!input) return;
		// 命令面板关闭时会把焦点还给原元素，延后一帧聚焦更稳
		window.setTimeout(() => {
			if (this.panelEl?.hasClass('is-open')) {
				input.focus();
				input.select();
			}
		}, 0);
	}

	/** 键盘流候选行：有搜索词时只取命中项（排除浅色上下文祖先），无词时取全部可见行 */
	private searchHits(): number[] {
		const { visible, matched } = this.computeRows();
		return this.query ? visible.filter((i) => matched.has(i)) : visible;
	}

	/** 搜索框键盘流：Enter 跳首个/选中命中项，↑↓ 切换命中项，Esc 清搜索或关闭面板 */
	private handleSearchKeydown(e: KeyboardEvent): void {
		if (e.key === 'Enter') {
			e.preventDefault();
			const hits = this.searchHits();
			if (hits.length === 0) return;
			const target = hits.includes(this.keyboardHeading) ? this.keyboardHeading : hits[0];
			if (target === undefined) return;
			const h = this.headings[target];
			if (!h) return;
			this.clearSearch();
			this.jumpTo(h.line);
			return;
		}
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			const hits = this.searchHits();
			if (hits.length === 0) return;
			const cur = hits.indexOf(this.keyboardHeading);
			const next = e.key === 'ArrowDown'
				? (cur < 0 ? 0 : (cur + 1) % hits.length)
				: (cur < 0 ? hits.length - 1 : (cur - 1 + hits.length) % hits.length);
			const picked = hits[next];
			if (picked === undefined) return;
			this.keyboardHeading = picked;
			this.setFocusRow(this.keyboardHeading);
			return;
		}
		if (e.key === 'Escape') {
			e.preventDefault();
			if (this.query) {
				this.clearSearch();
				return;
			}
			this.closePanel();
			this.searchInput?.blur();
			this.editingView()?.editor.focus();
		}
	}

	private clearSearch(): void {
		this.query = '';
		this.keyboardHeading = -1;
		if (this.searchInput) this.searchInput.value = '';
		this.renderPanel();
	}

	private setQuery(value: string): void {
		this.query = value.trim();
		this.renderPanel();
	}

	private searchTerms(): string[] {
		return this.query.toLowerCase().split(/\s+/).filter(Boolean);
	}

	/** 返回 { visible: 可见行 index[], matched: 命中行集合 }；搜索时忽略折叠，补上命中的祖先作浅色上下文。
	 *  面板展开层级以外的标题不入面板（触发条仍保留它的刻度）。 */
	private computeRows(): { visible: number[]; matched: Set<number> } {
		const terms = this.searchTerms();
		const matched = new Set<number>();
		const cap = this.settings.panelMaxLevel;
		if (terms.length === 0) {
			const visible: number[] = [];
			for (let i = 0; i < this.headings.length; i++) {
				const h = this.headings[i];
				if (!h || h.level > cap) continue;
				if (!this.isHiddenByFold(i)) visible.push(i);
			}
			return { visible, matched };
		}
		const keep = new Set<number>();
		this.headings.forEach((h, i) => {
			if (h.level > cap) return;
			const text = h.text.toLowerCase();
			if (terms.every((term) => text.includes(term))) {
				matched.add(i);
				keep.add(i);
				let p = this.parentOf(i);
				while (p >= 0) {
					keep.add(p);
					p = this.parentOf(p);
				}
			}
		});
		const visible = Array.from(keep).sort((a, b) => a - b);
		return { visible, matched };
	}

	/** 把命中词包成 <mark>，纯 DOM 构建避免注入 */
	private appendHighlighted(host: HTMLElement, text: string, terms: string[]): void {
		if (terms.length === 0) {
			host.textContent = text;
			return;
		}
		const lower = text.toLowerCase();
		const ranges: Array<[number, number]> = [];
		for (const term of terms) {
			let from = 0;
			while (true) {
				const idx = lower.indexOf(term, from);
				if (idx < 0) break;
				ranges.push([idx, idx + term.length]);
				from = idx + term.length;
			}
		}
		if (ranges.length === 0) {
			host.textContent = text;
			return;
		}
		ranges.sort((a, b) => a[0] - b[0]);
		const merged: Array<[number, number]> = [];
		for (const r of ranges) {
			const last = merged[merged.length - 1];
			if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
			else merged.push([r[0], r[1]]);
		}
		let pos = 0;
		for (const [s, e] of merged) {
			if (s > pos) host.appendChild(host.ownerDocument.createTextNode(text.slice(pos, s)));
			host.createEl('mark', { text: text.slice(s, e) });
			pos = e;
		}
		if (pos < text.length) host.appendChild(host.ownerDocument.createTextNode(text.slice(pos)));
	}

	rebuild(): void {
		this.readHeadings();
		this.currentLine = this.computeCurrentLine();
		this.renderRail();
		this.renderPanel(); // renderPanel 末尾已调用 updateHighlight
	}

	private renderRail(): void {
		if (!this.railEl) return;
		this.resetWave();
		this.railEl.empty();
		this.railItemEls = [];
		this.railIdx = [];
		this.railPos = new Map();
		this.centers = null;
		if (this.headings.length < this.settings.minHeadings) {
			this.railEl.addClass('or-rail--empty');
			this.railEl.removeClass('is-open');
			this.closePanel();
			return;
		}
		this.railEl.removeClass('or-rail--empty');

		if (this.settings.visualScheme !== 'v2') {
			// 方案1（缩放展开）：每个标题一根直接子元素短横，原样式不动
			this.railEl.removeClass('is-dense');
			this.railEl.style.removeProperty('--or-rail-pitch');
			this.railEl.classList.remove('or-rail--v2');
			this.headings.forEach((_h, i) => {
				this.railEl!.createEl('div', { cls: 'or-tick', attr: { 'data-index': String(i) } });
			});
			return;
		}

		// 方案2（波浪预览）：导轨项外层必须是可点击容器；按窗格高度自适应（76%）调节容纳量与密度
		this.railEl.classList.add('or-rail--v2');
		const plan = this.railPlan();
		this.railEl.toggleClass('is-dense', !!plan.pitch);
		if (plan.pitch) this.railEl.style.setProperty('--or-rail-pitch', `${plan.pitch}px`);
		else this.railEl.style.removeProperty('--or-rail-pitch');
		this.headings.forEach((h, i) => {
			if (h.level > plan.cap) return;
			const k = this.railIdx.length;
			this.railPos.set(i, k);
			this.railIdx.push(i);
			const item = this.railEl!.createDiv({ cls: 'or-rail-item', attr: { 'data-index': String(i) } });
			item.createSpan({ cls: 'or-tick' });
			// 不用 aria-label（Obsidian 会据此弹原生 tooltip 与预览卡打架）；视觉隐藏文字供读屏
			item.createSpan({ cls: 'or-label', text: h.text });
			this.railItemEls.push(item);
		});
	}

	private renderPanel(): void {
		if (!this.listEl) return;
		this.listEl.empty();
		// 级别标签开关改用 CSS 类消费（避免在 TS 里写静态 style 赋值触发社区审核 Error）
		this.panelEl?.toggleClass('or-level-tags', this.settings.levelTags);
		const terms = this.searchTerms();
		const { visible, matched } = this.computeRows();
		this.searchCountEl?.setText(terms.length ? t('searchCount', { n: matched.size }) : '');

		if (this.headings.length === 0) {
			this.listEl.createEl('div', { cls: 'or-empty', text: t('emptyNoHeadings') });
			return;
		}
		if (visible.length === 0) {
			this.listEl.createEl('div', { cls: 'or-empty', text: t('emptyNoMatch') });
			return;
		}
		let rowNo = 0;
		for (const i of visible) {
			const h = this.headings[i];
			if (!h) continue;
			const searching = terms.length > 0;
			const isMatch = matched.has(i);
			const depth = Math.max(0, h.level - 1);
			const item = this.listEl.createEl('div', {
				cls: 'or-item' + (searching && !isMatch ? ' is-context' : ''),
				attr: { 'data-index': String(i), 'data-level': String(depth) },
			});
			item.style.setProperty('--or-depth', String(depth));
			// 方案2 行错落淡入：每行延迟 min(行序, 14)×6ms（CSS 只在 or-scheme-2 下消费）
			item.style.setProperty('--or-row-delay', `${Math.min(rowNo, 14) * 6}ms`);
			rowNo++;
			// 折叠箭头（仅非搜索、开启折叠箭头开关、有子标题时显示）。用 Obsidian 内置 lucide 图标 chevron-right，
			// 展开态靠 CSS rotate(90deg) 转向；字符箭头（▸/▾/'>'）在小字号下易糊成色块，SVG 更清晰。
			if (this.settings.foldArrows && !searching && this.hasChildren(i)) {
				const arrow = item.createEl('span', {
					cls: 'or-fold-arrow' + (this.collapsed.has(i) ? '' : ' is-expanded'),
				});
				setIcon(arrow, 'chevron-right');
				arrow.setAttribute('aria-label', this.collapsed.has(i) ? t('branchExpandAria') : t('branchCollapseAria'));
				arrow.addEventListener('click', (e) => {
					e.stopPropagation();
					e.preventDefault();
					// 同上：单项折叠也会收缩面板，钉住面板防被动 mouseleave 误关
					if (e.detail > 0) this.beginFoldHold(e.clientX, e.clientY);
					this.toggleFold(i);
				});
			} else {
				item.createEl('span', { cls: 'or-fold-arrow or-fold-arrow--empty' });
			}
			if (this.settings.levelTags) {
				item.createEl('span', { cls: 'or-level-tag', text: 'H' + h.level });
			}
			const text = item.createEl('span', { cls: 'or-item__text' });
			if (isMatch) this.appendHighlighted(text, h.text, terms);
			else text.textContent = h.text;
			item.createEl('span', { cls: 'or-item__line' });
			item.addEventListener('click', () => this.jumpTo(h.line));
			// 章节操作：右键大纲标题弹出 Copy / Cut / Delete 菜单（开关在事件时读取，切换设置无需重建列表）
			item.addEventListener('contextmenu', (e) => {
				if (!this.settings.sectionActions) return;
				e.preventDefault();
				e.stopPropagation();
				this.openSectionMenu(e, i);
			});
		}
		// 列表每次重建（折叠/搜索/改文件）后立刻恢复当前标题高亮，否则 is-current 会丢失
		this.updateHighlight();
	}

	private updateCurrentFromScroll(): void {
		this.currentLine = this.computeCurrentLine();
		this.updateHighlight();
	}

	private updateHighlight(): void {
		const idx = this.currentIndex();
		if (this.settings.visualScheme === 'v2') {
			// 方案2：当前章节落在导轨 item 上（被自适应省掉的标题由上方最近的可见短横顶替）
			let target = -1;
			for (let i = idx; i >= 0; i--) {
				if (this.railPos.has(i)) {
					target = i;
					break;
				}
			}
			const railItems = this.railEl?.querySelectorAll('.or-rail-item');
			railItems?.forEach((el) => el.toggleClass('is-current', Number(el.getAttribute('data-index')) === target));
		} else {
			const ticks = this.railEl?.querySelectorAll('.or-tick');
			ticks?.forEach((el) => el.toggleClass('is-current', Number(el.getAttribute('data-index')) === idx));
		}
		const items = this.listEl?.querySelectorAll('.or-item');
		items?.forEach((el) => el.toggleClass('is-current', Number(el.getAttribute('data-index')) === idx));
	}

	private jumpTo(line: number): void {
		const view = this.editingView();
		if (view) {
			const editor = view.editor;
			const pos = { line, ch: 0 };
			editor.setCursor(pos);
			editor.scrollIntoView({ from: pos, to: pos }, true);
			editor.focus();
		} else if (!this.scrollReadingHeading(line)) {
			return;
		}
		if (this.settings.visualScheme === 'v2') this.resetWave();
		if (this.settings.panelMode === 'normal') this.closePanel();
	}

	// ---- 章节操作（Section actions）----

	/** 章节边界：选中标题行 → 下一个「同级或更高级」标题之前；必须用完整缓存，不能用被 maxTicks 截断的 this.headings */
	private sectionRange(index: number): { from: { line: number; ch: number }; to: { line: number; ch: number }; text: string } | null {
		const h = this.headings[index];
		const view = this.editingView();
		if (!h || !view) return null;
		const editor = view.editor;
		const file = this.app.workspace.getActiveFile();
		const cache = file ? this.app.metadataCache.getFileCache(file) : null;
		const full = cache?.headings ?? [];
		const startLine = h.line;
		let endLine = Number.MAX_SAFE_INTEGER;
		for (const fh of full) {
			const l = fh.position.start.line;
			if (l > startLine && fh.level <= h.level) { endLine = l; break; }
		}
		// 用字符偏移换算位置，避开 lineCount 末尾越界；split('\n') 对 CRLF 也成立（\r 计入行长度）
		const doc = editor.getValue();
		const lines = doc.split('\n');
		let fromOff = 0;
		for (let i = 0; i < startLine && i < lines.length; i++) fromOff += (lines[i] ?? '').length + 1;
		let toOff = doc.length;
		if (endLine < lines.length) {
			toOff = 0;
			for (let i = 0; i < endLine; i++) toOff += (lines[i] ?? '').length + 1;
		}
		const from = editor.offsetToPos(Math.min(fromOff, doc.length));
		const to = editor.offsetToPos(Math.min(toOff, doc.length));
		return { from, to, text: editor.getRange(from, to) };
	}

	/** 写剪贴板：优先 navigator.clipboard，失败回退到隐藏 textarea（样式放 CSS，避免静态 style 赋值触发社区审核） */
	private async copyText(text: string): Promise<boolean> {
		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(text);
				return true;
			}
		} catch { /* 回退 */ }
		try {
			// 用宿主窗口的 document：设置窗口激活期间 activeDocument 会错位到设置窗口
			const doc = this.hostDoc ?? activeDocument;
			const ta = doc.createElement('textarea');
			ta.className = 'or-clipboard-helper';
			ta.value = text;
			doc.body.appendChild(ta);
			ta.select();
			const ok = doc.execCommand('copy');
			ta.remove();
			return ok;
		} catch {
			return false;
		}
	}

	private async copySection(index: number): Promise<void> {
		const r = this.sectionRange(index);
		if (!r) return;
		new Notice(await this.copyText(r.text) ? t('sectionCopied') : t('sectionCopyFailed'));
	}

	private async cutSection(index: number): Promise<void> {
		const r = this.sectionRange(index);
		if (!r) return;
		if (!await this.copyText(r.text)) { new Notice(t('sectionCopyFailed')); return; }
		if (this.performDelete(index)) new Notice(t('sectionCut'));
	}

	private deleteSection(index: number): void {
		const h = this.headings[index];
		if (!h) return;
		const run = () => { if (this.performDelete(index)) new Notice(t('sectionDeleted')); };
		if (this.settings.sectionConfirm) {
			new SectionDeleteConfirmModal(this.app, h.text, run).open();
		} else {
			run();
		}
	}

	/** 真正删除：行号整体前移，必须清空按 index 存的折叠集合，否则折到别的章节 */
	private performDelete(index: number): boolean {
		const r = this.sectionRange(index);
		const view = this.editingView();
		if (!r || !view) return false;
		view.editor.replaceRange('', r.from, r.to);
		this.collapsed.clear();
		this.currentLine = this.computeCurrentLine();
		this.rebuild();
		return true;
	}

	private openSectionMenu(evt: MouseEvent, index: number): void {
		if (!this.editingView()) {
			new Notice(t('sectionEditModeOnly'));
			return;
		}
		const menu = new Menu();
		menu.addItem((item) => item.setTitle(t('menuCopySection')).setIcon('copy').onClick(() => this.copySection(index)));
		menu.addItem((item) => item.setTitle(t('menuCutSection')).setIcon('scissors').onClick(() => this.cutSection(index)));
		menu.addItem((item) => item.setTitle(t('menuDeleteSection')).setIcon('trash').onClick(() => this.deleteSection(index)));
		this.menuOpen = true;
		menu.onHide(() => window.setTimeout(() => {
			this.menuOpen = false;
			if (this.settings.panelMode === 'normal' && this.expandedHover() && !this.panelEl?.matches(':hover')) {
				this.scheduleClose();
			}
		}, 0));
		menu.showAtMouseEvent(evt);
	}

	private openPanel(force = false): void {
		if (!force && this.headings.length < this.settings.minHeadings) {
			this.closePanel();
			return;
		}
		this.cancelDwell();
		if (this.closeTimer !== null) {
			window.clearTimeout(this.closeTimer);
			this.closeTimer = null;
		}
		// 方案2：面板出现时收起预览卡；面板限高窗格 80%，让导轨保持可见
		this.hidePreview();
		if (this.settings.visualScheme === 'v2' && this.hostEl && this.panelEl) {
			this.panelEl.style.maxHeight = `${Math.round(this.hostEl.clientHeight * 0.8)}px`;
		}
		// 每次展开都重算当前行并刷新高亮，避免面板隐藏期间的滚动导致高亮滞留旧值
		this.currentLine = this.computeCurrentLine();
		this.updateHighlight();
		this.panelEl?.addClass('is-open');
		this.railEl?.addClass('is-open');
		// 方案2：停在哪个波峰上打开，就把那一行设为刷选焦点
		if (this.settings.visualScheme === 'v2' && this.crest >= 0) {
			const hi = this.railIdx[this.crest];
			if (hi !== undefined) this.setFocusRow(hi);
		}
	}

	private scheduleClose(): void {
		if (this.settings.panelMode !== 'normal' || this.searchFocused || this.menuOpen) return;
		if (this.closeTimer !== null) window.clearTimeout(this.closeTimer);
		this.closeTimer = window.setTimeout(() => {
			this.closeTimer = null;
			this.closeIfOutside();
		}, 160);
	}

	/** 到点复核：期间可能刚开始折叠（foldHold 钉住）、重新聚焦搜索框或打开了菜单，都要重新判断 */
	private closeIfOutside(): void {
		if (this.settings.panelMode !== 'normal' || this.searchFocused || this.menuOpen) return;
		if (this.foldHold) return;
		if (this.isPointerOverUi()) return;
		this.closePanel();
	}

	/** 用真实命中测试判断指针此刻是否落在面板/触发条上（考虑面板缩放过渡与布局收缩） */
	private isPointerOverUi(): boolean {
		const { x, y } = this.pointer;
		if (x < 0 || y < 0) return false;
		const doc = this.hostDoc ?? this.boundDoc ?? activeDocument;
		const el = doc.elementFromPoint(x, y) as HTMLElement | null;
		if (!el) return false;
		return !!this.panelEl?.contains(el) || !!this.railEl?.contains(el);
	}

	/** 折叠/展开时钉住面板：记下鼠标坐标，等它真实移动后再解除（防几何收缩误关） */
	private beginFoldHold(x: number, y: number): void {
		this.foldHold = true;
		this.foldAnchor = { x, y };
	}

	/** 鼠标真实移动超过阈值才解除钉住；解除时若指针已不在面板/触发条上，补一次关闭判定 */
	private handleFoldMove(e: MouseEvent): void {
		if (!this.foldHold) return;
		const dx = e.clientX - this.foldAnchor.x;
		const dy = e.clientY - this.foldAnchor.y;
		// 距离² < 36（6px）视为原地抖动，不解除
		if (dx * dx + dy * dy < 36) return;
		this.foldHold = false;
		if (this.settings.panelMode !== 'normal') return;
		if (!this.isPointerOverUi()) this.scheduleClose();
	}

	private closePanel(): void {
		this.foldHold = false;
		this.panelEl?.removeClass('is-open');
		this.railEl?.removeClass('is-open');
		this.resetWave();
	}
}

class OutlineRailSettingTab extends PluginSettingTab {
	private plugin: OutlineRailPlugin;

	constructor(app: App, plugin: OutlineRailPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName(t('langName'))
			.setDesc(t('langDesc'))
			.addDropdown((drop) => {
				drop.addOption('auto', t('langAuto'));
				drop.addOption('zh', t('langZh'));
				drop.addOption('en', t('langEn'));
				drop.setValue(this.plugin.settings.language);
				drop.onChange(async (value) => {
					this.plugin.settings.language = value as LangSetting;
					await this.plugin.saveSettings();
					this.plugin.applyLanguage();
					this.display();
				});
			});

		new Setting(containerEl)
			.setName(t('schemeName'))
			.setDesc(t('schemeDesc'))
			.addDropdown((drop) => {
				drop.addOption('v1', t('schemeV1'));
				drop.addOption('v2', t('schemeV2'));
				drop.setValue(this.plugin.settings.visualScheme);
				drop.onChange(async (value) => {
					this.plugin.settings.visualScheme = value as VisualScheme;
					// 切到波浪预览时：若停留延迟还是 0（立即展开）则自动设为 700ms，之后仍可自行调整
					if (value === 'v2' && this.plugin.settings.dwellDelay === 0) {
						this.plugin.settings.dwellDelay = 700;
					}
					// 切回缩放展开时：把停留延迟归 0（立即展开），避免把方案2 的 700ms 带过去
					if (value === 'v1') {
						this.plugin.settings.dwellDelay = 0;
					}
					await this.plugin.saveSettings();
					this.plugin.applyScheme();
					this.display();
				});
			});

		new Setting(containerEl)
			.setName(t('sideName'))
			.setDesc(t('sideDesc'))
			.addDropdown((drop) => {
				drop.addOption('right', t('sideRight'));
				drop.addOption('left', t('sideLeft'));
				drop.setValue(this.plugin.settings.side);
				drop.onChange(async (value) => {
					this.plugin.settings.side = value as 'left' | 'right';
					await this.plugin.saveSettings();
					this.plugin.applySide();
					this.plugin.applyMode();
				});
			});

		new Setting(containerEl)
			.setName(t('modeName'))
			.setDesc(t('modeDesc'))
			.addDropdown((drop) => {
				drop.addOption('normal', t('modeNameNormal'));
				drop.addOption('pinned', t('modeNamePinned'));
				drop.setValue(this.plugin.settings.panelMode);
				drop.onChange(async (value) => {
					await this.plugin.setMode(value as PanelMode);
				});
			});

		new Setting(containerEl)
			.setName(t('tickWidthName'))
			.setDesc(t('tickWidthDesc'))
			.addSlider((slider) => {
				slider.setLimits(4, 16, 1);
				slider.setValue(this.plugin.settings.tickWidth);
				slider.setDynamicTooltip();
				slider.onChange(async (value) => {
					this.plugin.settings.tickWidth = value;
					await this.plugin.saveSettings();
					this.plugin.applyTickWidth();
				});
			});

		new Setting(containerEl)
			.setName(t('minHeadingsName'))
			.setDesc(t('minHeadingsDesc'))
			.addSlider((slider) => {
				slider.setLimits(1, 10, 1);
				slider.setValue(this.plugin.settings.minHeadings);
				slider.setDynamicTooltip();
				slider.onChange(async (value) => {
					this.plugin.settings.minHeadings = value;
					await this.plugin.saveSettings();
					this.plugin.rebuild();
				});
			});

		new Setting(containerEl)
			.setName(t('dwellName'))
			.setDesc(t('dwellDesc'))
			.addSlider((slider) => {
				slider.setLimits(0, 1000, 50);
				slider.setValue(this.plugin.settings.dwellDelay);
				slider.setDynamicTooltip();
				slider.onChange(async (value) => {
					this.plugin.settings.dwellDelay = value;
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName(t('railAutoHideName'))
			.setDesc(t('railAutoHideDesc'))
			.addToggle((tg) => {
				tg.setValue(this.plugin.settings.railAutoHide);
				tg.onChange(async (value) => {
					this.plugin.settings.railAutoHide = value;
					await this.plugin.saveSettings();
					this.plugin.applyRailAutoHide();
				});
			});

		new Setting(containerEl)
			.setName(t('maxTicksName'))
			.setDesc(t('maxTicksDesc'))
			.addSlider((slider) => {
				slider.setLimits(10, 120, 5);
				slider.setValue(this.plugin.settings.maxTicks);
				slider.setDynamicTooltip();
				slider.onChange(async (value) => {
					this.plugin.settings.maxTicks = value;
					await this.plugin.saveSettings();
					this.plugin.rebuild();
				});
			});

		new Setting(containerEl)
			.setName(t('panelMaxLevelName'))
			.setDesc(t('panelMaxLevelDesc'))
			.addSlider((slider) => {
				slider.setLimits(1, 6, 1);
				slider.setValue(this.plugin.settings.panelMaxLevel);
				slider.setDynamicTooltip();
				slider.onChange(async (value) => {
					this.plugin.settings.panelMaxLevel = value;
					await this.plugin.saveSettings();
					this.plugin.rebuild();
				});
			});

		new Setting(containerEl)
			.setName(t('panelWidthName'))
			.setDesc(t('panelWidthDesc'))
			.addSlider((slider) => {
				slider.setLimits(200, 600, 20);
				slider.setValue(this.plugin.settings.panelWidth);
				slider.setDynamicTooltip();
				slider.onChange(async (value) => {
					this.plugin.settings.panelWidth = value;
					await this.plugin.saveSettings();
					this.plugin.applyPanelWidth();
				});
			});

		new Setting(containerEl)
			.setName(t('fontSizeName'))
			.setDesc(t('fontSizeDesc'))
			.addSlider((slider) => {
				slider.setLimits(11, 18, 0.5);
				slider.setValue(Number(this.plugin.settings.panelFontSize) || 13);
				slider.setDynamicTooltip();
				slider.onChange(async (value) => {
					this.plugin.settings.panelFontSize = value;
					await this.plugin.saveSettings();
					this.plugin.applyPanelFontSize();
				});
			});

		new Setting(containerEl)
			.setName(t('levelTagsName'))
			.setDesc(t('levelTagsDesc'))
			.addToggle((tg) => {
				tg.setValue(this.plugin.settings.levelTags);
				tg.onChange(async (value) => {
					this.plugin.settings.levelTags = value;
					await this.plugin.saveSettings();
					this.plugin.rebuild();
				});
			});

		new Setting(containerEl)
			.setName(t('guidesName'))
			.setDesc(t('guidesDesc'))
			.addToggle((tg) => {
				tg.setValue(this.plugin.settings.guides);
				tg.onChange(async (value) => {
					this.plugin.settings.guides = value;
					await this.plugin.saveSettings();
					this.plugin.applyGuides();
				});
			});

		new Setting(containerEl)
			.setName(t('foldArrowsName'))
			.setDesc(t('foldArrowsDesc'))
			.addToggle((tg) => {
				tg.setValue(this.plugin.settings.foldArrows);
				tg.onChange(async (value) => {
					this.plugin.settings.foldArrows = value;
					await this.plugin.saveSettings();
					this.plugin.applyFoldArrows();
					this.plugin.rebuild();
				});
			});

		new Setting(containerEl)
			.setName(t('sectionActionsName'))
			.setDesc(t('sectionActionsDesc'))
			.addToggle((tg) => {
				tg.setValue(this.plugin.settings.sectionActions);
				tg.onChange(async (value) => {
					this.plugin.settings.sectionActions = value;
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName(t('sectionConfirmName'))
			.setDesc(t('sectionConfirmDesc'))
			.addToggle((tg) => {
				tg.setValue(this.plugin.settings.sectionConfirm);
				tg.onChange(async (value) => {
					this.plugin.settings.sectionConfirm = value;
					await this.plugin.saveSettings();
				});
			});
	}
}

/** 删除章节前的确认弹窗 */
class SectionDeleteConfirmModal extends Modal {
	constructor(app: App, private sectionName: string, private onConfirm: () => void) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.createEl('h2', { text: t('deleteConfirmTitle') });
		contentEl.createEl('p', { text: t('deleteConfirmBody', { name: this.sectionName }) });
		const buttons = contentEl.createDiv({ cls: 'modal-button-container' });
		buttons.createEl('button', { text: t('cancel') }).addEventListener('click', () => this.close());
		const del = buttons.createEl('button', { cls: 'mod-warning', text: t('deleteConfirmAction') });
		del.addEventListener('click', () => { this.close(); this.onConfirm(); });
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
