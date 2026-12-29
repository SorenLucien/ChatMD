/**
 * ChatMD - Shared core utilities, settings, route watcher, and themed ScanPanelUI.
 */
(function(global) {
  'use strict';

  const STORAGE_KEYS = {
    HIDE_EXPORT_BTN: 'chatmd_hide_export_btn',
    FORCE_SCAN_PANEL: 'chatmd_force_scan_panel',
    DEFAULT_SELECTION: 'chatmd_default_selection',
    DEFAULT_EXPORT_MODE: 'chatmd_default_export_mode',
    PREVIEW_LENGTH: 'chatmd_preview_length',
    INCLUDE_THOUGHTS: 'chatmd_include_thoughts',
    LAST_PRESET: 'chatmd_last_preset',
    LAST_CUSTOM_SELECTION: 'chatmd_last_custom_selection'
  };

  const DEFAULT_SETTINGS = {
    [STORAGE_KEYS.HIDE_EXPORT_BTN]: false,
    [STORAGE_KEYS.FORCE_SCAN_PANEL]: true,
    [STORAGE_KEYS.DEFAULT_SELECTION]: 'all',
    [STORAGE_KEYS.DEFAULT_EXPORT_MODE]: 'file',
    [STORAGE_KEYS.PREVIEW_LENGTH]: 120,
    [STORAGE_KEYS.INCLUDE_THOUGHTS]: false,
    [STORAGE_KEYS.LAST_PRESET]: 'all'
  };

  const STYLE_ID = 'chatmd-common-styles';
  const PANEL_ID = 'chatmd-scan-panel';
  const TOAST_ID = 'chatmd-toast';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function createSvg(size, strokeWidth, shapes) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', String(strokeWidth));
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    for (const [tag, attrs] of shapes) {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [key, val] of Object.entries(attrs)) {
        node.setAttribute(key, String(val));
      }
      svg.appendChild(node);
    }

    return svg;
  }

  // Folded-corner document + outgoing export arrow (1.65px rounded stroke)
  function createExportDocIcon(size = 17) {
    return createSvg(size, 1.65, [
      ['path', { d: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-1' }],
      ['path', { d: 'M14 3v4a1 1 0 0 0 1 1h4' }],
      ['path', { d: 'M14 3l5 5v1.2' }],
      ['path', { d: 'M12 13.5h9' }],
      ['path', { d: 'M18 10.5l3 3-3 3' }]
    ]);
  }

  const ICONS = {
    EXPORT_GEMINI: () => createExportDocIcon(18),
    EXPORT_CHATGPT: () => createExportDocIcon(17),
    CLOSE: () => createSvg(15, 1.8, [
      ['line', { x1: 18, y1: 6, x2: 6, y2: 18 }],
      ['line', { x1: 6, y1: 6, x2: 18, y2: 18 }]
    ]),
    CLEAR: () => createSvg(12, 2, [
      ['line', { x1: 18, y1: 6, x2: 6, y2: 18 }],
      ['line', { x1: 6, y1: 6, x2: 18, y2: 18 }]
    ]),
    REFRESH: () => createSvg(14, 1.8, [
      ['polyline', { points: '23 4 23 10 17 10' }],
      ['path', { d: 'M20.49 15a9 9 0 1 1-2.12-9.36L23 10' }]
    ]),
    SEARCH: () => createSvg(14, 1.8, [
      ['circle', { cx: 11, cy: 11, r: 8 }],
      ['line', { x1: 21, y1: 21, x2: 16.65, y2: 16.65 }]
    ]),
    EMPTY_CHAT: () => createSvg(28, 1.45, [
      ['path', { d: 'M21 12a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-2.9-.38-4.12-1.06L3.5 20.5l1.06-4.88A8.5 8.5 0 1 1 21 12Z' }],
      ['path', { d: 'M8.5 10.5h7' }],
      ['path', { d: 'M8.5 14h4.5' }]
    ]),
    EMPTY_SEARCH: () => createSvg(26, 1.45, [
      ['circle', { cx: 11, cy: 11, r: 7.5 }],
      ['path', { d: 'M20.5 20.5l-4.2-4.2' }],
      ['path', { d: 'M8.5 11h5' }]
    ])
  };

  function createIcon(iconOrName) {
    if (typeof iconOrName === 'function') return iconOrName();
    if (typeof iconOrName === 'string' && typeof ICONS[iconOrName] === 'function') {
      return ICONS[iconOrName]();
    }
    return null;
  }

  function createEl(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, val] of Object.entries(props)) {
      if (val === undefined || val === null) continue;
      if (key === 'className') {
        node.className = val;
      } else if (key === 'text') {
        node.textContent = val;
      } else if (key === 'dataset') {
        for (const [dk, dv] of Object.entries(val)) {
          node.dataset[dk] = dv;
        }
      } else if (key === 'style' && typeof val === 'object') {
        Object.assign(node.style, val);
      } else if (key.startsWith('aria-') || key === 'role' || key === 'for' || key === 'autocomplete') {
        node.setAttribute(key, String(val));
      } else {
        node[key] = val;
      }
    }
    for (const child of children) {
      if (child === undefined || child === null || child === false) continue;
      if (typeof child === 'string') {
        node.appendChild(document.createTextNode(child));
      } else {
        node.appendChild(child);
      }
    }
    return node;
  }

  const Utils = {
    toastTimer: null,

    sleep(ms) {
      return new Promise(resolve => setTimeout(resolve, ms));
    },

    isChineseLocale() {
      const docLang = (document.documentElement?.lang || '').trim().toLowerCase();
      if (docLang) {
        return docLang.startsWith('zh');
      }
      const navLang = (navigator.language || '').trim().toLowerCase();
      return navLang.startsWith('zh');
    },

    getTriggerLabel() {
      return this.isChineseLocale() ? '导出' : 'Export';
    },

    getDateString() {
      const d = new Date();
      const pad = n => n.toString().padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    },

    sanitizeFilename(text) {
      return String(text || '')
        .replace(/[\\/:*?"<>|.]/g, '')
        .replace(/\s+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 100);
    },

    buildPreview(text, maxLength = 120) {
      const normalized = String(text || '').replace(/\s+/g, ' ').trim();
      if (!normalized) return '[空消息]';
      if (normalized.length <= maxLength) return normalized;
      return `${normalized.slice(0, maxLength)}...`;
    },

    _luminanceFromRgb(colorStr) {
      const match = colorStr && colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!match) return null;
      if (match[4] !== undefined && parseFloat(match[4]) === 0) return null;
      return 0.299 * Number(match[1]) + 0.587 * Number(match[2]) + 0.114 * Number(match[3]);
    },

    isDarkMode(platform = '') {
      const html = document.documentElement;
      const body = document.body;

      // 1. Platform-specific explicit DOM theme markers
      if (platform === 'chatgpt') {
        if (html?.classList.contains('dark') || html?.dataset?.theme === 'dark') return true;
        if (html?.classList.contains('light') || html?.dataset?.theme === 'light') return false;
      } else if (platform === 'gemini') {
        if (
          body?.classList.contains('dark-theme') ||
          html?.classList.contains('dark-theme') ||
          html?.getAttribute('dark') !== null
        ) {
          return true;
        }
        if (body?.classList.contains('light-theme') || html?.classList.contains('light-theme')) {
          return false;
        }
      }

      // 2. Generic DOM theme attributes
      if (
        html?.classList.contains('dark') ||
        html?.classList.contains('dark-theme') ||
        body?.classList.contains('dark-theme') ||
        html?.getAttribute('data-theme') === 'dark'
      ) {
        return true;
      }
      if (
        html?.classList.contains('light') ||
        html?.classList.contains('light-theme') ||
        body?.classList.contains('light-theme') ||
        html?.getAttribute('data-theme') === 'light'
      ) {
        return false;
      }

      // 3. Computed background color luminance
      for (const el of [body, html, document.querySelector('main')]) {
        if (!el) continue;
        const lum = this._luminanceFromRgb(window.getComputedStyle(el).backgroundColor);
        if (lum !== null) {
          return lum < 128;
        }
      }

      // 4. Fallback to OS color scheme
      return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    },

    _ensureToastElement(theme = 'chatgpt') {
      ScanPanelUI.injectStyles();
      let toast = document.getElementById(TOAST_ID);
      if (!toast) {
        toast = document.createElement('div');
        toast.id = TOAST_ID;
        document.body.appendChild(toast);
      }

      toast.classList.remove('chatmd-theme-gemini', 'chatmd-theme-chatgpt', 'chatmd-toast-interactive');
      toast.classList.add(theme === 'gemini' ? 'chatmd-theme-gemini' : 'chatmd-theme-chatgpt');
      toast.classList.toggle('chatmd-dark', this.isDarkMode(theme));

      if (this.toastTimer) {
        clearTimeout(this.toastTimer);
        this.toastTimer = null;
      }

      return toast;
    },

    hideToast() {
      if (this.toastTimer) {
        clearTimeout(this.toastTimer);
        this.toastTimer = null;
      }
      const toast = document.getElementById(TOAST_ID);
      if (toast) {
        toast.classList.remove('chatmd-toast-visible', 'chatmd-toast-interactive');
      }
    },

    showToast(message, duration = 2400, theme = 'chatgpt') {
      const toast = this._ensureToastElement(theme);
      toast.replaceChildren(document.createTextNode(String(message || '')));

      requestAnimationFrame(() => {
        toast.classList.add('chatmd-toast-visible');
      });

      if (duration > 0) {
        this.toastTimer = setTimeout(() => {
          toast.classList.remove('chatmd-toast-visible');
        }, duration);
      }

      return toast;
    },

    showActionToast(message, actionLabel, onAction, theme = 'chatgpt') {
      const toast = this._ensureToastElement(theme);
      toast.classList.add('chatmd-toast-interactive');

      const textEl = createEl('span', { className: 'chatmd-toast-text', text: String(message || '') });
      const actionBtn = createEl('button', {
        type: 'button',
        className: 'chatmd-toast-action',
        text: actionLabel
      });
      actionBtn.addEventListener('click', async () => {
        actionBtn.disabled = true;
        try {
          await onAction?.();
        } finally {
          actionBtn.disabled = false;
        }
      });

      const closeBtn = createEl(
        'button',
        {
          type: 'button',
          className: 'chatmd-toast-dismiss',
          title: '关闭',
          'aria-label': '关闭提示'
        },
        createIcon('CLEAR')
      );
      closeBtn.addEventListener('click', () => {
        this.hideToast();
      });

      toast.replaceChildren(textEl, actionBtn, closeBtn);

      requestAnimationFrame(() => {
        toast.classList.add('chatmd-toast-visible');
      });

      return toast;
    },

    downloadMarkdown(markdown, filenameBase, theme = 'chatgpt', toastMessage = '', duration = 2400) {
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${filenameBase}.md`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 60000);
      this.showToast(toastMessage || `已导出 ${filenameBase}.md`, duration, theme);
    },

    async _writeClipboardRaw(text) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text);
          return;
        }
      } catch (err) {
        const fallbackOk = this._execCommandCopy(text);
        if (fallbackOk) return;
        throw err;
      }

      if (!this._execCommandCopy(text)) {
        const err = new Error('Clipboard write failed');
        err.name = 'NotAllowedError';
        throw err;
      }
    },

    _execCommandCopy(text) {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
      document.body.appendChild(textarea);
      textarea.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e) {
        ok = false;
      } finally {
        textarea.remove();
      }
      return ok;
    },

    async exportToClipboard(markdown, theme = 'chatgpt', toastMessage = '', duration = 2400) {
      const successMsg = toastMessage || '对话内容已复制到剪贴板';
      try {
        await this._writeClipboardRaw(markdown);
        this.showToast(successMsg, duration, theme);
        return { copied: true, pendingUserGesture: false };
      } catch (err) {
        const isGestureOrPermError =
          err?.name === 'NotAllowedError' ||
          err?.name === 'SecurityError' ||
          /clipboard|permission|focus|gesture|activation|copy/i.test(String(err?.message || ''));

        if (!isGestureOrPermError) {
          throw err;
        }

        this.showActionToast(
          '页面自动复制受限，请手动触发',
          '点击复制到剪贴板',
          async () => {
            try {
              await this._writeClipboardRaw(markdown);
              this.showToast(successMsg, duration, theme);
            } catch (retryErr) {
              console.warn('[ChatMD] Manual clipboard retry failed:', retryErr);
              this.showToast('复制失败，请检查浏览器剪贴板权限或改用保存 .md', 3500, theme);
            }
          },
          theme
        );
        return { copied: false, pendingUserGesture: true };
      }
    }
  };

  const SettingsService = {
    getSettings() {
      return new Promise(resolve => {
        try {
          if (!chrome?.storage?.sync) {
            resolve({ ...DEFAULT_SETTINGS });
            return;
          }
          chrome.storage.sync.get(DEFAULT_SETTINGS, result => {
            if (chrome.runtime?.lastError) {
              console.warn('[ChatMD] storage.sync.get error:', chrome.runtime.lastError.message);
              resolve({ ...DEFAULT_SETTINGS });
              return;
            }
            resolve({ ...DEFAULT_SETTINGS, ...(result || {}) });
          });
        } catch (e) {
          resolve({ ...DEFAULT_SETTINGS });
        }
      });
    },

    saveSettings(partial) {
      try {
        if (chrome?.storage?.sync) {
          chrome.storage.sync.set(partial, () => {
            if (chrome.runtime?.lastError) {
              console.warn('[ChatMD] storage.sync.set error:', chrome.runtime.lastError.message);
            }
          });
        }
      } catch (e) {
        // Ignore storage errors
      }
    },

    getLastCustomSelection(conversationKey) {
      return new Promise(resolve => {
        try {
          if (!chrome?.storage?.local) {
            resolve(null);
            return;
          }
          chrome.storage.local.get([STORAGE_KEYS.LAST_CUSTOM_SELECTION], result => {
            if (chrome.runtime?.lastError) {
              console.warn('[ChatMD] storage.local.get error:', chrome.runtime.lastError.message);
              resolve(null);
              return;
            }
            const saved = result?.[STORAGE_KEYS.LAST_CUSTOM_SELECTION];
            if (saved && saved.key === conversationKey && Array.isArray(saved.ids)) {
              resolve(saved.ids);
            } else {
              resolve(null);
            }
          });
        } catch (e) {
          resolve(null);
        }
      });
    },

    saveLastCustomSelection(conversationKey, ids) {
      try {
        if (chrome?.storage?.local) {
          chrome.storage.local.set(
            {
              [STORAGE_KEYS.LAST_CUSTOM_SELECTION]: { key: conversationKey, ids }
            },
            () => {
              if (chrome.runtime?.lastError) {
                console.warn('[ChatMD] storage.local.set error:', chrome.runtime.lastError.message);
              }
            }
          );
        }
      } catch (e) {
        // Ignore storage errors
      }
    }
  };

  class RouteWatcher {
    constructor(onChange, intervalMs = 600) {
      this.onChange = onChange;
      this.intervalMs = intervalMs;
      this.lastPathname = location.pathname;
      this.timer = null;
      this._handleCheck = this._check.bind(this);
    }

    start() {
      window.addEventListener('popstate', this._handleCheck);
      window.addEventListener('hashchange', this._handleCheck);
      this.timer = window.setInterval(this._handleCheck, this.intervalMs);
    }

    stop() {
      window.removeEventListener('popstate', this._handleCheck);
      window.removeEventListener('hashchange', this._handleCheck);
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    }

    _check() {
      const current = location.pathname;
      if (current !== this.lastPathname) {
        const prev = this.lastPathname;
        this.lastPathname = current;
        this.onChange(current, prev);
      }
    }
  }

  class ScanPanelUI {
    constructor(options = {}) {
      this.theme = options.theme === 'gemini' ? 'gemini' : 'chatgpt';
      this.panelTitle = options.panelTitle || (Utils.isChineseLocale() ? '导出对话' : 'Export chat');
      this.aiLabel = options.aiLabel || (this.theme === 'gemini' ? 'Gemini' : 'ChatGPT');
      this.panelId = options.panelId || PANEL_ID;
      this.anchorGetter = options.anchorGetter || null;
      this.showThoughtsOption = Boolean(options.showThoughtsOption);
      this.onClose = options.onClose || (() => {});
      this.onRescan = options.onRescan || (() => {});
      this.onSkipScan = options.onSkipScan || (() => {});
      this.onExport = options.onExport || (() => {});
      this.onItemFocus = options.onItemFocus || (() => {});
      this.onSelectionChange = options.onSelectionChange || (() => {});
      this.onIncludeThoughtsChange = options.onIncludeThoughtsChange || (() => {});

      this.panel = null;
      this.items = [];
      this.selectedIds = new Set();
      this.searchQuery = '';
      this.currentPreset = 'all';
      this.exportMode = 'file';
      this.includeThoughts = false;
      this.isScanning = false;
      this.isExporting = false;
      this.isOpen = false;
      this._onResize = () => {
        if (this.isOpen) this.positionPanel();
      };
    }

    static injectStyles() {
      if (document.getElementById(STYLE_ID)) return;

      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = `
        /* ===== Base tokens & ChatGPT Minimal Theme (Light) ===== */
        #${PANEL_ID},
        #${TOAST_ID} {
          --chatmd-font: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
          --chatmd-surface: #ffffff;
          --chatmd-surface-sub: #f5f5f5;
          --chatmd-surface-hover: #f4f4f4;
          --chatmd-list-bg: #ffffff;
          --chatmd-border: rgba(0, 0, 0, 0.07);
          --chatmd-divider: rgba(0, 0, 0, 0.06);
          --chatmd-input-border: rgba(0, 0, 0, 0.12);
          --chatmd-focus-border: rgba(23, 23, 23, 0.36);
          --chatmd-focus-ring: rgba(23, 23, 23, 0.08);
          --chatmd-text: #171717;
          --chatmd-text-muted: #666666;
          --chatmd-accent: #1f1f1f;
          --chatmd-accent-hover: #333333;
          --chatmd-accent-fg: #ffffff;
          --chatmd-disabled-bg: #f3f4f6;
          --chatmd-disabled-fg: #9ca3af;
          --chatmd-disabled-border: transparent;
          --chatmd-segment-active-bg: #ffffff;
          --chatmd-chip-fg: #666666;
          --chatmd-chip-hover-bg: #f4f4f4;
          --chatmd-chip-hover-fg: #171717;
          --chatmd-chip-active-bg: #ececec;
          --chatmd-chip-active-fg: #171717;
          --chatmd-pill-bg: #f3f4f6;
          --chatmd-pill-fg: #525252;
          --chatmd-cb-border: rgba(0, 0, 0, 0.24);
          --chatmd-cb-checked-bg: #1f1f1f;
          --chatmd-cb-tick: #ffffff;
          --chatmd-user-bg: #f3f4f6;
          --chatmd-user-fg: #374151;
          --chatmd-ai-bg: #ececec;
          --chatmd-ai-fg: #171717;
          --chatmd-shadow: 0 22px 54px -14px rgba(15, 23, 42, 0.12), 0 4px 14px rgba(15, 23, 42, 0.05);
          --chatmd-toast-bg: #1f1f1f;
          --chatmd-toast-fg: #ffffff;
          --chatmd-radius-panel: 16px;
          --chatmd-radius-control: 10px;
          --chatmd-radius-chip: 8px;
          --chatmd-radius-btn: 9999px;
          font-family: var(--chatmd-font);
          box-sizing: border-box;
        }

        /* ===== ChatGPT Theme (Dark) ===== */
        #${PANEL_ID}.chatmd-theme-chatgpt.chatmd-dark,
        #${TOAST_ID}.chatmd-theme-chatgpt.chatmd-dark {
          --chatmd-surface: #2f2f2f;
          --chatmd-surface-sub: #212121;
          --chatmd-surface-hover: #3a3a3a;
          --chatmd-list-bg: #212121;
          --chatmd-border: rgba(255, 255, 255, 0.09);
          --chatmd-divider: rgba(255, 255, 255, 0.07);
          --chatmd-input-border: rgba(255, 255, 255, 0.14);
          --chatmd-focus-border: rgba(255, 255, 255, 0.42);
          --chatmd-focus-ring: rgba(255, 255, 255, 0.1);
          --chatmd-text: #ececec;
          --chatmd-text-muted: #a3a3a3;
          --chatmd-accent: #ffffff;
          --chatmd-accent-hover: #e5e5e5;
          --chatmd-accent-fg: #0d0d0d;
          --chatmd-disabled-bg: #2f2f2f;
          --chatmd-disabled-fg: #6b7280;
          --chatmd-disabled-border: rgba(255, 255, 255, 0.09);
          --chatmd-segment-active-bg: #3a3a3a;
          --chatmd-chip-fg: #a3a3a3;
          --chatmd-chip-hover-bg: rgba(255, 255, 255, 0.07);
          --chatmd-chip-hover-fg: #ececec;
          --chatmd-chip-active-bg: #424242;
          --chatmd-chip-active-fg: #ffffff;
          --chatmd-pill-bg: rgba(255, 255, 255, 0.09);
          --chatmd-pill-fg: #c9c9c9;
          --chatmd-cb-border: rgba(255, 255, 255, 0.28);
          --chatmd-cb-checked-bg: #ffffff;
          --chatmd-cb-tick: #0d0d0d;
          --chatmd-user-bg: rgba(255, 255, 255, 0.09);
          --chatmd-user-fg: #dcdcdc;
          --chatmd-ai-bg: rgba(255, 255, 255, 0.15);
          --chatmd-ai-fg: #ffffff;
          --chatmd-shadow: 0 26px 64px -12px rgba(0, 0, 0, 0.56), 0 6px 18px rgba(0, 0, 0, 0.34);
          --chatmd-toast-bg: #ffffff;
          --chatmd-toast-fg: #0d0d0d;
        }

        /* ===== Gemini Theme (Google Material 3 Light) ===== */
        #${PANEL_ID}.chatmd-theme-gemini,
        #${TOAST_ID}.chatmd-theme-gemini {
          --chatmd-font: "Google Sans", "Google Sans Text", Roboto, "PingFang SC", "Microsoft YaHei", -apple-system, sans-serif;
          --chatmd-surface: #ffffff;
          --chatmd-surface-sub: #f0f4f9;
          --chatmd-surface-hover: rgba(68, 71, 70, 0.08);
          --chatmd-list-bg: #f8fafd;
          --chatmd-border: rgba(0, 0, 0, 0.07);
          --chatmd-divider: #e4eaf1;
          --chatmd-input-border: #c4c7c5;
          --chatmd-focus-border: #0b57d0;
          --chatmd-focus-ring: rgba(11, 87, 208, 0.14);
          --chatmd-text: #1f1f1f;
          --chatmd-text-muted: #5f6368;
          --chatmd-accent: #0b57d0;
          --chatmd-accent-hover: #0842a0;
          --chatmd-accent-fg: #ffffff;
          --chatmd-disabled-bg: #f3f4f6;
          --chatmd-disabled-fg: #9ca3af;
          --chatmd-disabled-border: transparent;
          --chatmd-segment-active-bg: #ffffff;
          --chatmd-chip-fg: #444746;
          --chatmd-chip-hover-bg: rgba(68, 71, 70, 0.08);
          --chatmd-chip-hover-fg: #1f1f1f;
          --chatmd-chip-active-bg: #d3e3fd;
          --chatmd-chip-active-fg: #041e49;
          --chatmd-pill-bg: #f0f4f9;
          --chatmd-pill-fg: #444746;
          --chatmd-cb-border: #8e918f;
          --chatmd-cb-checked-bg: #0b57d0;
          --chatmd-cb-tick: #ffffff;
          --chatmd-user-bg: #e8eef6;
          --chatmd-user-fg: #1f1f1f;
          --chatmd-ai-bg: #d3e3fd;
          --chatmd-ai-fg: #041e49;
          --chatmd-shadow: 0 22px 54px -14px rgba(15, 23, 42, 0.12), 0 4px 14px rgba(15, 23, 42, 0.05);
          --chatmd-toast-bg: #303030;
          --chatmd-toast-fg: #f2f2f2;
          --chatmd-radius-panel: 20px;
          --chatmd-radius-control: 14px;
          --chatmd-radius-chip: 9999px;
          --chatmd-radius-btn: 9999px;
        }

        /* ===== Gemini Theme (Google Material 3 Dark) ===== */
        #${PANEL_ID}.chatmd-theme-gemini.chatmd-dark,
        #${TOAST_ID}.chatmd-theme-gemini.chatmd-dark {
          --chatmd-surface: #1e1f20;
          --chatmd-surface-sub: #282a2c;
          --chatmd-surface-hover: rgba(227, 227, 227, 0.08);
          --chatmd-list-bg: #242628;
          --chatmd-border: rgba(255, 255, 255, 0.1);
          --chatmd-divider: rgba(255, 255, 255, 0.08);
          --chatmd-input-border: rgba(255, 255, 255, 0.18);
          --chatmd-focus-border: #a8c7fa;
          --chatmd-focus-ring: rgba(168, 199, 250, 0.18);
          --chatmd-text: #e3e3e3;
          --chatmd-text-muted: #c4c7c5;
          --chatmd-accent: #a8c7fa;
          --chatmd-accent-hover: #d3e3fd;
          --chatmd-accent-fg: #062e6f;
          --chatmd-disabled-bg: #2f2f2f;
          --chatmd-disabled-fg: #6b7280;
          --chatmd-disabled-border: transparent;
          --chatmd-segment-active-bg: #333537;
          --chatmd-chip-fg: #c4c7c5;
          --chatmd-chip-hover-bg: rgba(227, 227, 227, 0.08);
          --chatmd-chip-hover-fg: #e3e3e3;
          --chatmd-chip-active-bg: #004a77;
          --chatmd-chip-active-fg: #c2e7ff;
          --chatmd-pill-bg: #282a2c;
          --chatmd-pill-fg: #c4c7c5;
          --chatmd-cb-border: #8e918f;
          --chatmd-cb-checked-bg: #a8c7fa;
          --chatmd-cb-tick: #062e6f;
          --chatmd-user-bg: rgba(227, 227, 227, 0.1);
          --chatmd-user-fg: #e3e3e3;
          --chatmd-ai-bg: rgba(0, 74, 119, 0.65);
          --chatmd-ai-fg: #c2e7ff;
          --chatmd-shadow: 0 26px 64px -12px rgba(0, 0, 0, 0.56), 0 6px 18px rgba(0, 0, 0, 0.34);
          --chatmd-toast-bg: #e3e3e3;
          --chatmd-toast-fg: #1e1f20;
        }

        /* ===== Panel Layout & Fade-Lift Transition (150ms) ===== */
        #${PANEL_ID} {
          position: fixed;
          top: 60px;
          right: 20px;
          z-index: 99999;
          width: 396px;
          max-width: calc(100vw - 24px);
          max-height: calc(100vh - 88px);
          display: flex;
          flex-direction: column;
          padding: 16px;
          border-radius: var(--chatmd-radius-panel);
          border: 1px solid var(--chatmd-border);
          background: var(--chatmd-surface);
          color: var(--chatmd-text);
          box-shadow: var(--chatmd-shadow);
          opacity: 0;
          transform: translateY(6px) scale(0.99);
          pointer-events: none;
          visibility: hidden;
          transition: opacity 150ms cubic-bezier(0.2, 0, 0, 1),
                      transform 150ms cubic-bezier(0.2, 0, 0, 1),
                      visibility 150ms linear;
        }

        #${PANEL_ID}.chatmd-open {
          opacity: 1;
          transform: translateY(0) scale(1);
          pointer-events: auto;
          visibility: visible;
        }

        #${PANEL_ID} * {
          box-sizing: border-box;
          font-family: var(--chatmd-font);
        }

        .chatmd-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-bottom: 12px;
          flex-shrink: 0;
        }

        .chatmd-title-group {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }

        .chatmd-title {
          font-size: 14.5px;
          font-weight: 600;
          letter-spacing: -0.01em;
          color: var(--chatmd-text);
        }

        .chatmd-count-pill {
          display: inline-flex;
          align-items: center;
          padding: 2px 8px;
          border-radius: 9999px;
          background: var(--chatmd-pill-bg);
          color: var(--chatmd-pill-fg);
          font-size: 11px;
          font-weight: 500;
          font-variant-numeric: tabular-nums;
          line-height: 1.45;
          white-space: nowrap;
        }

        .chatmd-header-actions {
          display: flex;
          align-items: center;
          gap: 2px;
        }

        .chatmd-icon-btn {
          width: 28px;
          height: 28px;
          border: none;
          border-radius: 9999px;
          background: transparent;
          color: var(--chatmd-text-muted);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background-color 0.14s ease, color 0.14s ease;
        }

        .chatmd-icon-btn:hover:not(:disabled) {
          background: var(--chatmd-surface-hover);
          color: var(--chatmd-text);
        }

        .chatmd-icon-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        .chatmd-segment {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 3px;
          padding: 3px;
          border-radius: var(--chatmd-radius-chip);
          background: var(--chatmd-surface-sub);
          margin-bottom: 10px;
          flex-shrink: 0;
        }

        .chatmd-segment-btn {
          border: none;
          border-radius: calc(var(--chatmd-radius-chip) - 2px);
          padding: 6px 10px;
          font-size: 12.5px;
          font-weight: 500;
          background: transparent;
          color: var(--chatmd-text-muted);
          cursor: pointer;
          transition: background-color 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
        }

        .chatmd-segment-btn.chatmd-selected {
          background: var(--chatmd-segment-active-bg);
          color: var(--chatmd-text);
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.07);
        }

        .chatmd-section {
          margin-bottom: 10px;
          flex-shrink: 0;
        }

        .chatmd-input-wrap {
          display: flex;
          align-items: center;
          gap: 6px;
          border: 1px solid var(--chatmd-input-border);
          border-radius: var(--chatmd-radius-control);
          background: var(--chatmd-surface);
          padding: 0 10px;
          height: 35px;
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }

        .chatmd-input-wrap:focus-within {
          border-color: var(--chatmd-focus-border);
          box-shadow: 0 0 0 3px var(--chatmd-focus-ring);
        }

        .chatmd-input {
          flex: 1;
          min-width: 0;
          border: none;
          outline: none;
          background: transparent;
          color: var(--chatmd-text);
          font-size: 12.5px;
        }

        .chatmd-input::-webkit-search-cancel-button {
          -webkit-appearance: none;
          appearance: none;
        }

        .chatmd-input::placeholder {
          color: var(--chatmd-text-muted);
          opacity: 0.72;
        }

        .chatmd-clear-btn {
          width: 20px;
          height: 20px;
          border: none;
          border-radius: 9999px;
          background: transparent;
          color: var(--chatmd-text-muted);
          display: none;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          padding: 0;
          transition: background-color 0.12s ease, color 0.12s ease;
        }

        .chatmd-clear-btn.chatmd-visible {
          display: inline-flex;
        }

        .chatmd-clear-btn:hover {
          background: var(--chatmd-surface-hover);
          color: var(--chatmd-text);
        }

        .chatmd-input-suffix {
          font-size: 12px;
          color: var(--chatmd-text-muted);
          user-select: none;
          flex-shrink: 0;
        }

        .chatmd-toolbar {
          display: flex;
          align-items: center;
          margin-bottom: 8px;
          flex-shrink: 0;
        }

        .chatmd-chips {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 5px;
          width: 100%;
        }

        .chatmd-chip {
          border: 1px solid transparent;
          border-radius: var(--chatmd-radius-chip);
          padding: 5px 6px;
          font-size: 12px;
          font-weight: 500;
          background: transparent;
          color: var(--chatmd-chip-fg);
          cursor: pointer;
          text-align: center;
          transition: background-color 0.14s ease, color 0.14s ease;
        }

        .chatmd-chip:hover:not(.chatmd-selected) {
          background: var(--chatmd-chip-hover-bg);
          color: var(--chatmd-chip-hover-fg);
        }

        .chatmd-chip.chatmd-selected {
          background: var(--chatmd-chip-active-bg);
          color: var(--chatmd-chip-active-fg);
          font-weight: 600;
        }

        .chatmd-scan-banner {
          display: none;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 8px 11px;
          margin-bottom: 10px;
          border-radius: var(--chatmd-radius-control);
          background: var(--chatmd-surface-sub);
          font-size: 12px;
          color: var(--chatmd-text);
          flex-shrink: 0;
        }

        .chatmd-scan-banner.chatmd-visible {
          display: flex;
        }

        .chatmd-skip-btn {
          border: 1px solid var(--chatmd-input-border);
          border-radius: 9999px;
          padding: 3px 10px;
          font-size: 11.5px;
          background: var(--chatmd-surface);
          color: var(--chatmd-text);
          cursor: pointer;
          white-space: nowrap;
          transition: background-color 0.14s ease;
        }

        .chatmd-skip-btn:hover {
          background: var(--chatmd-surface-hover);
        }

        .chatmd-list-wrap {
          flex: 1;
          min-height: 152px;
          max-height: 300px;
          overflow-y: auto;
          margin: 0 -16px 14px;
          border: none;
          border-top: 1px solid var(--chatmd-divider);
          border-bottom: 1px solid var(--chatmd-divider);
          border-radius: 0;
          background: transparent;
        }

        .chatmd-item {
          display: flex;
          align-items: flex-start;
          gap: 11px;
          padding: 11px 16px;
          border-bottom: 1px solid var(--chatmd-divider);
          transition: background-color 0.12s ease;
        }

        .chatmd-item:last-child {
          border-bottom: none;
        }

        .chatmd-item:hover {
          background: var(--chatmd-surface-hover);
        }

        /* Custom rounded checkbox (border-radius: 5px) */
        .chatmd-item-cb {
          -webkit-appearance: none;
          appearance: none;
          position: relative;
          margin: 2px 0 0 0;
          width: 16px;
          height: 16px;
          border-radius: 5px;
          border: 1.5px solid var(--chatmd-cb-border);
          background: transparent;
          cursor: pointer;
          flex-shrink: 0;
          transition: background-color 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
        }

        .chatmd-item-cb:hover {
          border-color: var(--chatmd-cb-checked-bg);
        }

        .chatmd-item-cb:focus-visible {
          outline: none;
          box-shadow: 0 0 0 3px var(--chatmd-focus-ring);
        }

        .chatmd-item-cb:checked {
          background: var(--chatmd-cb-checked-bg);
          border-color: var(--chatmd-cb-checked-bg);
        }

        .chatmd-item-cb:checked::after {
          content: "";
          position: absolute;
          left: 4.5px;
          top: 1.5px;
          width: 4.5px;
          height: 8.5px;
          border-right: 1.9px solid var(--chatmd-cb-tick);
          border-bottom: 1.9px solid var(--chatmd-cb-tick);
          transform: rotate(42deg);
        }

        .chatmd-item-body {
          flex: 1;
          min-width: 0;
          cursor: pointer;
        }

        .chatmd-item-meta {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-bottom: 3px;
        }

        .chatmd-item-index {
          font-size: 11px;
          font-variant-numeric: tabular-nums;
          color: var(--chatmd-text-muted);
          font-weight: 500;
        }

        .chatmd-role-badge {
          font-size: 10.5px;
          font-weight: 600;
          padding: 1px 7px;
          border-radius: 9999px;
          line-height: 1.45;
        }

        .chatmd-role-user {
          background: var(--chatmd-user-bg);
          color: var(--chatmd-user-fg);
        }

        .chatmd-role-ai {
          background: var(--chatmd-ai-bg);
          color: var(--chatmd-ai-fg);
        }

        .chatmd-item-preview {
          font-size: 12px;
          line-height: 1.45;
          color: var(--chatmd-text);
          word-break: break-word;
        }

        /* Modern centered Empty State */
        .chatmd-empty {
          min-height: 150px;
          padding: 26px 20px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          gap: 6px;
        }

        .chatmd-empty-icon {
          color: var(--chatmd-text-muted);
          opacity: 0.55;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 2px;
        }

        .chatmd-empty-title {
          font-size: 13px;
          font-weight: 500;
          color: var(--chatmd-text);
          line-height: 1.4;
        }

        .chatmd-empty-sub {
          font-size: 11.5px;
          color: var(--chatmd-text-muted);
          line-height: 1.45;
          max-width: 260px;
        }

        .chatmd-spinner {
          width: 22px;
          height: 22px;
          border-radius: 9999px;
          border: 2px solid var(--chatmd-border);
          border-top-color: var(--chatmd-accent);
          animation: chatmd-spin 0.75s linear infinite;
          margin-bottom: 4px;
        }

        @keyframes chatmd-spin {
          to { transform: rotate(360deg); }
        }

        .chatmd-option-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin: -4px 0 12px;
          padding: 7px 10px;
          border-radius: var(--chatmd-radius-control);
          background: var(--chatmd-surface-sub);
          cursor: pointer;
          user-select: none;
          flex-shrink: 0;
        }

        .chatmd-option-left {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }

        .chatmd-option-label {
          font-size: 12px;
          font-weight: 500;
          color: var(--chatmd-text);
          line-height: 1.35;
        }

        .chatmd-option-row .chatmd-item-cb {
          margin: 0;
        }

        .chatmd-primary-btn {
          width: 100%;
          height: 38px;
          border: 1px solid transparent;
          border-radius: var(--chatmd-radius-btn);
          background: var(--chatmd-accent);
          color: var(--chatmd-accent-fg);
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          flex-shrink: 0;
          transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
        }

        .chatmd-primary-btn:hover:not(:disabled) {
          background: var(--chatmd-accent-hover);
        }

        .chatmd-primary-btn:disabled {
          background: var(--chatmd-disabled-bg);
          color: var(--chatmd-disabled-fg);
          border-color: var(--chatmd-disabled-border);
          cursor: not-allowed;
        }

        #${TOAST_ID} {
          position: fixed;
          bottom: 24px;
          left: 50%;
          transform: translate(-50%, 8px);
          z-index: 100000;
          padding: 9px 18px;
          border-radius: 9999px;
          background: var(--chatmd-toast-bg);
          color: var(--chatmd-toast-fg);
          font-size: 12.5px;
          font-weight: 500;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
          opacity: 0;
          pointer-events: none;
          transition: opacity 0.16s ease, transform 0.16s ease;
          white-space: nowrap;
        }

        #${TOAST_ID}.chatmd-toast-visible {
          opacity: 1;
          transform: translate(-50%, 0);
        }

        #${TOAST_ID}.chatmd-toast-interactive {
          pointer-events: auto;
          display: inline-flex;
          align-items: center;
          gap: 10px;
          padding: 7px 10px 7px 16px;
        }

        #${TOAST_ID} .chatmd-toast-action {
          border: none;
          border-radius: 9999px;
          padding: 5px 12px;
          background: var(--chatmd-accent);
          color: var(--chatmd-accent-fg);
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: opacity 0.14s ease;
        }

        #${TOAST_ID} .chatmd-toast-action:hover:not(:disabled) {
          opacity: 0.9;
        }

        #${TOAST_ID} .chatmd-toast-action:disabled {
          opacity: 0.6;
          cursor: wait;
        }

        #${TOAST_ID} .chatmd-toast-dismiss {
          width: 22px;
          height: 22px;
          border: none;
          border-radius: 9999px;
          background: transparent;
          color: var(--chatmd-toast-fg);
          opacity: 0.72;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          padding: 0;
        }

        #${TOAST_ID} .chatmd-toast-dismiss:hover {
          opacity: 1;
          background: rgba(128, 128, 128, 0.22);
        }
      `;
      document.head.appendChild(style);
    }

    create() {
      ScanPanelUI.injectStyles();
      if (this.panel && document.body.contains(this.panel)) return this.panel;

      const existing = document.getElementById(this.panelId);
      if (existing) existing.remove();

      const panel = createEl('div', {
        id: this.panelId,
        className: this.theme === 'gemini' ? 'chatmd-theme-gemini' : 'chatmd-theme-chatgpt'
      });

      const header = createEl(
        'div',
        { className: 'chatmd-header' },
        createEl(
          'div',
          { className: 'chatmd-title-group' },
          createEl('div', { className: 'chatmd-title', text: this.panelTitle }),
          createEl('span', { className: 'chatmd-count-pill', dataset: { role: 'count' }, text: '0 / 0' })
        ),
        createEl(
          'div',
          { className: 'chatmd-header-actions' },
          createEl(
            'button',
            { type: 'button', className: 'chatmd-icon-btn', dataset: { action: 'rescan' }, title: '重新扫描', 'aria-label': '重新扫描' },
            createIcon('REFRESH')
          ),
          createEl(
            'button',
            { type: 'button', className: 'chatmd-icon-btn', dataset: { action: 'close' }, title: '关闭', 'aria-label': '关闭' },
            createIcon('CLOSE')
          )
        )
      );

      const segment = createEl(
        'div',
        { className: 'chatmd-segment', role: 'tablist', 'aria-label': '导出方式' },
        createEl('button', { type: 'button', className: 'chatmd-segment-btn chatmd-selected', dataset: { mode: 'file' }, text: '保存 .md' }),
        createEl('button', { type: 'button', className: 'chatmd-segment-btn', dataset: { mode: 'clipboard' }, text: '复制内容' })
      );

      const filenameRow = createEl(
        'div',
        { className: 'chatmd-section', dataset: { role: 'filename-row' } },
        createEl(
          'div',
          { className: 'chatmd-input-wrap' },
          createEl('input', {
            type: 'text',
            className: 'chatmd-input',
            dataset: { role: 'filename-input' },
            placeholder: '自定义文件名（可选）',
            autocomplete: 'off'
          }),
          createEl(
            'button',
            {
              type: 'button',
              className: 'chatmd-clear-btn',
              dataset: { action: 'clear-filename' },
              title: '清空',
              'aria-label': '清空文件名'
            },
            createIcon('CLEAR')
          ),
          createEl('span', { className: 'chatmd-input-suffix', text: '.md' })
        )
      );

      const scanBanner = createEl(
        'div',
        { className: 'chatmd-scan-banner', dataset: { role: 'scan-banner' } },
        createEl('span', { dataset: { role: 'scan-status' }, text: '正在加载消息...' }),
        createEl('button', { type: 'button', className: 'chatmd-skip-btn', dataset: { action: 'skip-scan' }, text: '跳过' })
      );

      const searchRow = createEl(
        'div',
        { className: 'chatmd-section' },
        createEl(
          'div',
          { className: 'chatmd-input-wrap' },
          createEl('span', { style: { color: 'var(--chatmd-text-muted)', display: 'inline-flex' } }, createIcon('SEARCH')),
          createEl('input', {
            type: 'search',
            className: 'chatmd-input',
            dataset: { role: 'search-input' },
            placeholder: '搜索消息',
            autocomplete: 'off'
          }),
          createEl(
            'button',
            {
              type: 'button',
              className: 'chatmd-clear-btn',
              dataset: { action: 'clear-search' },
              title: '清空',
              'aria-label': '清空搜索'
            },
            createIcon('CLEAR')
          )
        )
      );

      const toolbar = createEl(
        'div',
        { className: 'chatmd-toolbar' },
        createEl(
          'div',
          { className: 'chatmd-chips' },
          createEl('button', { type: 'button', className: 'chatmd-chip', dataset: { preset: 'all' }, text: '全部' }),
          createEl('button', { type: 'button', className: 'chatmd-chip', dataset: { preset: 'ai' }, text: '仅 AI' }),
          createEl('button', { type: 'button', className: 'chatmd-chip', dataset: { preset: 'user' }, text: '仅用户' }),
          createEl('button', { type: 'button', className: 'chatmd-chip', dataset: { preset: 'none' }, text: '清空' })
        )
      );

      const listWrap = createEl('div', { className: 'chatmd-list-wrap', dataset: { role: 'list' } });

      const children = [header, segment, filenameRow, scanBanner, searchRow, toolbar, listWrap];

      if (this.showThoughtsOption) {
        const thoughtsCheckbox = createEl('input', {
          type: 'checkbox',
          className: 'chatmd-item-cb',
          dataset: { role: 'include-thoughts' },
          checked: this.includeThoughts
        });
        const thoughtsRow = createEl(
          'label',
          { className: 'chatmd-option-row' },
          createEl(
            'span',
            { className: 'chatmd-option-left' },
            thoughtsCheckbox,
            createEl('span', { className: 'chatmd-option-label', text: '包含 Gemini 思考过程' })
          )
        );
        children.push(thoughtsRow);
      }

      children.push(
        createEl('button', { type: 'button', className: 'chatmd-primary-btn', dataset: { action: 'export' }, text: '确认导出' })
      );

      panel.replaceChildren(...children);

      document.body.appendChild(panel);
      this.panel = panel;
      this._bindEvents();
      this.syncTheme();
      window.addEventListener('resize', this._onResize);
      return panel;
    }

    _syncClearButton(inputEl, clearBtnEl) {
      if (!inputEl || !clearBtnEl) return;
      clearBtnEl.classList.toggle('chatmd-visible', inputEl.value.length > 0);
    }

    _bindEvents() {
      this.panel.querySelector('[data-action="close"]')?.addEventListener('click', () => {
        this.close();
        this.onClose();
      });

      this.panel.querySelector('[data-action="rescan"]')?.addEventListener('click', () => {
        if (!this.isScanning && !this.isExporting) {
          this.onRescan();
        }
      });

      this.panel.querySelector('[data-action="skip-scan"]')?.addEventListener('click', () => {
        this.onSkipScan();
      });

      this.panel.querySelectorAll('.chatmd-segment-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          this.setExportMode(btn.dataset.mode);
        });
      });

      this.panel.querySelectorAll('.chatmd-chip').forEach(chip => {
        chip.addEventListener('click', () => {
          this.applyPreset(chip.dataset.preset);
        });
      });

      const searchInput = this.panel.querySelector('[data-role="search-input"]');
      const clearSearchBtn = this.panel.querySelector('[data-action="clear-search"]');
      searchInput?.addEventListener('input', e => {
        this.searchQuery = e.target.value.trim().toLowerCase();
        this._syncClearButton(searchInput, clearSearchBtn);
        this.renderList();
      });
      clearSearchBtn?.addEventListener('click', () => {
        if (!searchInput) return;
        searchInput.value = '';
        this.searchQuery = '';
        this._syncClearButton(searchInput, clearSearchBtn);
        this.renderList();
        searchInput.focus();
      });

      const filenameInput = this.panel.querySelector('[data-role="filename-input"]');
      const clearFilenameBtn = this.panel.querySelector('[data-action="clear-filename"]');
      filenameInput?.addEventListener('input', () => {
        this._syncClearButton(filenameInput, clearFilenameBtn);
      });
      filenameInput?.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this._triggerExport();
        }
      });
      clearFilenameBtn?.addEventListener('click', () => {
        if (!filenameInput) return;
        filenameInput.value = '';
        this._syncClearButton(filenameInput, clearFilenameBtn);
        filenameInput.focus();
      });

      const thoughtsCheckbox = this.panel.querySelector('[data-role="include-thoughts"]');
      thoughtsCheckbox?.addEventListener('change', () => {
        this.includeThoughts = Boolean(thoughtsCheckbox.checked);
        this.onIncludeThoughtsChange(this.includeThoughts);
      });

      this.panel.querySelector('[data-action="export"]')?.addEventListener('click', () => {
        this._triggerExport();
      });
    }

    _triggerExport() {
      if (this.isScanning || this.isExporting || this.selectedIds.size === 0) return;
      const filenameInput = this.panel.querySelector('[data-role="filename-input"]');
      const customFilename = this.exportMode === 'file' ? (filenameInput?.value.trim() || '') : '';
      this.onExport({
        mode: this.exportMode,
        customFilename,
        selectedIds: Array.from(this.selectedIds),
        preset: this.currentPreset
      });
    }

    positionPanel() {
      if (!this.panel) return;
      const anchor = typeof this.anchorGetter === 'function' ? this.anchorGetter() : null;
      if (anchor && anchor.isConnected) {
        const rect = anchor.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const top = Math.max(12, Math.min(Math.round(rect.bottom + 8), window.innerHeight - 260));
          const right = Math.max(12, Math.min(Math.round(window.innerWidth - rect.right), window.innerWidth - 320));
          this.panel.style.top = `${top}px`;
          this.panel.style.right = `${right}px`;
          this.panel.style.maxHeight = `calc(100vh - ${top + 20}px)`;
          return;
        }
      }
      this.panel.style.top = '60px';
      this.panel.style.right = '20px';
      this.panel.style.maxHeight = 'calc(100vh - 84px)';
    }

    syncTheme() {
      const isDark = Utils.isDarkMode(this.theme);
      this.panel?.classList.toggle('chatmd-dark', isDark);
      const toast = document.getElementById(TOAST_ID);
      if (toast) toast.classList.toggle('chatmd-dark', isDark);
    }

    open() {
      this.create();
      this.syncTheme();
      this.positionPanel();
      this.isOpen = true;
      this.panel.classList.add('chatmd-open');
    }

    close() {
      this.isOpen = false;
      this.panel?.classList.remove('chatmd-open');
    }

    reset() {
      this.close();
      this.items = [];
      this.selectedIds.clear();
      this.searchQuery = '';
      this.currentPreset = 'all';
      this.isScanning = false;
      this.isExporting = false;
      this.clearFilename();
      const searchInput = this.panel?.querySelector('[data-role="search-input"]');
      const clearSearchBtn = this.panel?.querySelector('[data-action="clear-search"]');
      if (searchInput) searchInput.value = '';
      this._syncClearButton(searchInput, clearSearchBtn);
      const banner = this.panel?.querySelector('[data-role="scan-banner"]');
      if (banner) banner.classList.remove('chatmd-visible');
      this.renderList();
      this._updatePresetUI();
      this._updateCount();
      this._updateActionButton();
    }

    setExportMode(mode) {
      this.exportMode = mode === 'clipboard' ? 'clipboard' : 'file';
      this.panel?.querySelectorAll('.chatmd-segment-btn').forEach(btn => {
        btn.classList.toggle('chatmd-selected', btn.dataset.mode === this.exportMode);
      });
      const filenameRow = this.panel?.querySelector('[data-role="filename-row"]');
      if (filenameRow) {
        filenameRow.style.display = this.exportMode === 'file' ? 'block' : 'none';
      }
      this._updateActionButton();
    }

    setIncludeThoughts(enabled) {
      this.includeThoughts = Boolean(enabled);
      const checkbox = this.panel?.querySelector('[data-role="include-thoughts"]');
      if (checkbox) {
        checkbox.checked = this.includeThoughts;
      }
    }

    setScanning(isScanning, statusText = '正在加载消息...') {
      this.isScanning = isScanning;
      const banner = this.panel?.querySelector('[data-role="scan-banner"]');
      const status = this.panel?.querySelector('[data-role="scan-status"]');
      const rescanBtn = this.panel?.querySelector('[data-action="rescan"]');
      if (banner) banner.classList.toggle('chatmd-visible', isScanning);
      if (status) status.textContent = statusText;
      if (rescanBtn) rescanBtn.disabled = isScanning || this.isExporting;
      if (isScanning) {
        const listEl = this.panel?.querySelector('[data-role="list"]');
        if (listEl && this.items.length === 0) {
          this._renderEmptyState(listEl, {
            spinner: true,
            title: '正在扫描当前对话',
            subtitle: '正在读取消息列表，长对话可点击上方跳过'
          });
        }
      }
      this._updateActionButton();
    }

    setExporting(isExporting) {
      this.isExporting = isExporting;
      const rescanBtn = this.panel?.querySelector('[data-action="rescan"]');
      if (rescanBtn) rescanBtn.disabled = isExporting || this.isScanning;
      this._updateActionButton();
    }

    setItems(items, initialPreset = 'all', customSelectedIds = null) {
      this.items = items;
      this.searchQuery = '';
      const searchInput = this.panel?.querySelector('[data-role="search-input"]');
      const clearSearchBtn = this.panel?.querySelector('[data-action="clear-search"]');
      if (searchInput) searchInput.value = '';
      this._syncClearButton(searchInput, clearSearchBtn);

      if (Array.isArray(customSelectedIds)) {
        const validSet = new Set(items.map(item => item.id));
        this.selectedIds = new Set(customSelectedIds.filter(id => validSet.has(id)));
        this.currentPreset = this._detectPreset();
      } else {
        this.applyPreset(initialPreset, false);
      }

      this.renderList();
      this._updatePresetUI();
      this._updateCount();
      this._updateActionButton();
    }

    applyPreset(preset, rerender = true) {
      this.selectedIds.clear();
      if (preset === 'all') {
        this.items.forEach(item => this.selectedIds.add(item.id));
      } else if (preset === 'ai') {
        this.items.filter(item => item.role === 'ai').forEach(item => this.selectedIds.add(item.id));
      } else if (preset === 'user') {
        this.items.filter(item => item.role === 'user').forEach(item => this.selectedIds.add(item.id));
      }
      this.currentPreset = preset;
      if (rerender) {
        this.renderList();
        this._updatePresetUI();
        this._updateCount();
        this._updateActionButton();
        this.onSelectionChange(this.currentPreset, Array.from(this.selectedIds));
      }
    }

    _detectPreset() {
      if (this.items.length === 0) return 'none';
      const total = this.items.length;
      const count = this.selectedIds.size;
      if (count === 0) return 'none';
      if (count === total) return 'all';

      const allAi = this.items.every(item => (item.role === 'ai' ? this.selectedIds.has(item.id) : !this.selectedIds.has(item.id)));
      if (allAi) return 'ai';

      const allUser = this.items.every(item => (item.role === 'user' ? this.selectedIds.has(item.id) : !this.selectedIds.has(item.id)));
      if (allUser) return 'user';

      return 'custom';
    }

    _updatePresetUI() {
      this.panel?.querySelectorAll('.chatmd-chip').forEach(chip => {
        chip.classList.toggle('chatmd-selected', chip.dataset.preset === this.currentPreset);
      });
    }

    _updateCount() {
      const countEl = this.panel?.querySelector('[data-role="count"]');
      if (!countEl) return;
      countEl.textContent = this.items.length > 0
        ? `已选 ${this.selectedIds.size} / ${this.items.length}`
        : '0 条消息';
    }

    _updateActionButton() {
      const btn = this.panel?.querySelector('[data-action="export"]');
      if (!btn) return;

      if (this.isScanning) {
        btn.disabled = true;
        btn.textContent = '扫描中...';
        return;
      }
      if (this.isExporting) {
        btn.disabled = true;
        btn.textContent = '正在导出...';
        return;
      }

      const count = this.selectedIds.size;
      btn.disabled = count === 0;
      const verb = this.exportMode === 'clipboard' ? '复制内容' : '导出 Markdown';
      btn.textContent = count > 0 ? `${verb} (${count})` : verb;
    }

    _renderEmptyState(listEl, { icon = 'EMPTY_CHAT', spinner = false, title = '暂无可导出的对话消息', subtitle = '' } = {}) {
      const empty = document.createElement('div');
      empty.className = 'chatmd-empty';

      if (spinner) {
        const spin = document.createElement('div');
        spin.className = 'chatmd-spinner';
        empty.appendChild(spin);
      } else if (icon) {
        const svgNode = createIcon(icon);
        if (svgNode) {
          const iconWrap = document.createElement('div');
          iconWrap.className = 'chatmd-empty-icon';
          iconWrap.appendChild(svgNode);
          empty.appendChild(iconWrap);
        }
      }

      const titleEl = document.createElement('div');
      titleEl.className = 'chatmd-empty-title';
      titleEl.textContent = title;
      empty.appendChild(titleEl);

      if (subtitle) {
        const subEl = document.createElement('div');
        subEl.className = 'chatmd-empty-sub';
        subEl.textContent = subtitle;
        empty.appendChild(subEl);
      }

      listEl.replaceChildren(empty);
    }

    renderList(emptyTitle = '', emptySubtitle = '') {
      const listEl = this.panel?.querySelector('[data-role="list"]');
      if (!listEl) return;

      if (this.items.length === 0) {
        this._renderEmptyState(listEl, {
          icon: 'EMPTY_CHAT',
          title: emptyTitle || '暂无可导出的消息',
          subtitle: emptySubtitle || '请先开始对话，或在对话加载完成后点击右上角重新扫描'
        });
        return;
      }

      const filtered = this.searchQuery
        ? this.items.filter(item => {
            const haystack = `${item.preview} ${item.searchText || ''}`.toLowerCase();
            return haystack.includes(this.searchQuery);
          })
        : this.items;

      if (filtered.length === 0) {
        this._renderEmptyState(listEl, {
          icon: 'EMPTY_SEARCH',
          title: '没有匹配的消息',
          subtitle: '试试更换关键词，或点击搜索框右侧清除筛选'
        });
        return;
      }

      const fragment = document.createDocumentFragment();
      filtered.forEach(item => {
        const row = document.createElement('div');
        row.className = 'chatmd-item';

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'chatmd-item-cb';
        cb.checked = this.selectedIds.has(item.id);
        cb.addEventListener('change', () => {
          if (cb.checked) {
            this.selectedIds.add(item.id);
          } else {
            this.selectedIds.delete(item.id);
          }
          this.currentPreset = this._detectPreset();
          this._updatePresetUI();
          this._updateCount();
          this._updateActionButton();
          this.onSelectionChange(this.currentPreset, Array.from(this.selectedIds));
        });

        const body = document.createElement('div');
        body.className = 'chatmd-item-body';
        body.addEventListener('click', () => {
          this.onItemFocus(item);
        });

        const meta = document.createElement('div');
        meta.className = 'chatmd-item-meta';

        const idx = document.createElement('span');
        idx.className = 'chatmd-item-index';
        idx.textContent = `#${item.index}`;

        const badge = document.createElement('span');
        badge.className = `chatmd-role-badge ${item.role === 'user' ? 'chatmd-role-user' : 'chatmd-role-ai'}`;
        badge.textContent = item.role === 'user' ? 'User' : this.aiLabel;

        meta.appendChild(idx);
        meta.appendChild(badge);

        const preview = document.createElement('div');
        preview.className = 'chatmd-item-preview';
        preview.textContent = item.preview;

        body.appendChild(meta);
        body.appendChild(preview);

        row.appendChild(cb);
        row.appendChild(body);
        fragment.appendChild(row);
      });

      listEl.replaceChildren(fragment);
    }

    clearFilename() {
      const input = this.panel?.querySelector('[data-role="filename-input"]');
      const clearBtn = this.panel?.querySelector('[data-action="clear-filename"]');
      if (input) input.value = '';
      this._syncClearButton(input, clearBtn);
    }
  }

  global.ChatMDCommon = {
    STORAGE_KEYS,
    DEFAULT_SETTINGS,
    ICONS,
    createIcon,
    Utils,
    SettingsService,
    RouteWatcher,
    ScanPanelUI
  };
})(window);
