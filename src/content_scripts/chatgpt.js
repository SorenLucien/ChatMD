/**
 * ChatMD - ChatGPT Content Script
 * OpenAI minimal native styling, Ghost header integration next to Share,
 * dual-era DOM support (2026 App Shell + legacy turns), non-blocking scroll loading,
 * DOM + Turndown Markdown & KaTeX LaTeX export.
 */
(function() {
  'use strict';

  const Common = window.ChatMDCommon;
  if (!Common) return;

  const { STORAGE_KEYS, createIcon, Utils, SettingsService, RouteWatcher, ScanPanelUI } = Common;

  const CONFIG = {
    THEME: 'chatgpt',
    STYLE_ID: 'chatmd-chatgpt-styles',
    BUTTON_ID: 'chatmd-chatgpt-trigger',

    SELECTORS: {
      // Legacy ChatGPT selectors
      CONVERSATION_TURN: '[data-testid^="conversation-turn-"]',
      AUTHOR_ROLE: '[data-message-author-role]',
      DATA_TURN: '[data-turn="user"], [data-turn="assistant"]',
      MESSAGE_ID: '[data-message-id]',
      USER_HEADING: 'h5.sr-only',
      MODEL_HEADING: 'h6.sr-only',
      ASSISTANT_MARKDOWN: '.markdown',

      // 2026 ChatGPT App Shell selectors
      USER_BUBBLE: '[data-user-message-bubble]',
      MARKDOWN_TONE: '[data-markdown-text-tone]',
      USER_MARKDOWN_TONE: '[data-markdown-text-tone="user-message"]',
      MODERN_MARKDOWN: '.markdown, [class*="markdown"], .prose',
      OVERLAY_TARGET: '[data-selected-text-overlay-target]',
      ASSISTANT_GROUP: '[data-assistant-message], [class*="assistant-message"], [class*="agent-turn"]',
      NON_MESSAGE_ANCESTOR: 'form, header, nav, aside, #chatmd-scan-panel, [role="dialog"], #prompt-textarea',

      // Header mount anchors
      SHARE_BUTTON: 'button[data-testid="share-chat-button"]',
      HEADER_OPTIONS_BUTTON: 'button[data-testid="conversation-options-button"]',
      HEADER_ACTIONS: '#conversation-header-actions',
      APP_SHELL_HEADER: '[data-testid="app-shell-header-context-menu-surface"]'
    },

    TIMING: {
      SCROLL_DELAY: 750,
      MAX_SCROLL_ATTEMPTS: 50,
      MAX_STABLE_SCROLLS: 2,
      MOUNT_DEBOUNCE: 350
    },

    DEFAULT_FILENAME: 'chatgpt_chat',
    MARKDOWN_HEADER: 'ChatGPT 对话导出',
    EXPORT_TIMESTAMP_FORMAT: '导出时间：'
  };

  class StringUtils {
    static cleanMarkdown(text) {
      return String(text || '')
        .replace(/\u200B/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }
  }

  class FilenameService {
    static getConversationTitle() {
      const activeSidebarItem = document.querySelector('nav a[aria-current="page"]');
      const sidebarTitle = activeSidebarItem?.textContent?.trim();
      if (sidebarTitle && sidebarTitle !== 'ChatGPT') {
        return sidebarTitle;
      }

      const rawDocTitle = (document.title || '')
        .replace(/\s*[-|–]\s*ChatGPT$/i, '')
        .replace(/^ChatGPT\s*[-|–]\s*/i, '')
        .trim();
      if (rawDocTitle && rawDocTitle.toLowerCase() !== 'chatgpt') {
        return rawDocTitle;
      }

      const heading = document.querySelector('main h1');
      const headingText = heading?.textContent?.trim();
      if (headingText && headingText.toLowerCase() !== 'chatgpt') {
        return headingText;
      }

      return '';
    }

    static generate(customFilename, conversationTitle) {
      if (customFilename && customFilename.trim()) {
        const base = customFilename.trim().replace(/\.[^/.]+$/, '');
        const safe = Utils.sanitizeFilename(base);
        return safe || `${CONFIG.DEFAULT_FILENAME}_${Utils.getDateString()}`;
      }

      if (conversationTitle) {
        const safeTitle = Utils.sanitizeFilename(conversationTitle);
        if (safeTitle) return `${safeTitle}_${Utils.getDateString()}`;
      }

      return `${CONFIG.DEFAULT_FILENAME}_${Utils.getDateString()}`;
    }
  }

  class ScrollService {
    static _isIgnoredNode(node) {
      return Boolean(!node || node.closest?.(CONFIG.SELECTORS.NON_MESSAGE_ANCESTOR));
    }

    static findMessageAnchor() {
      const root = document.querySelector('main') || document;
      const candidates = root.querySelectorAll([
        CONFIG.SELECTORS.CONVERSATION_TURN,
        CONFIG.SELECTORS.AUTHOR_ROLE,
        CONFIG.SELECTORS.DATA_TURN,
        CONFIG.SELECTORS.USER_BUBBLE,
        CONFIG.SELECTORS.MARKDOWN_TONE,
        CONFIG.SELECTORS.MODERN_MARKDOWN,
        CONFIG.SELECTORS.OVERLAY_TARGET,
        CONFIG.SELECTORS.MESSAGE_ID
      ].join(', '));

      for (const node of candidates) {
        if (!this._isIgnoredNode(node)) {
          return node;
        }
      }
      return null;
    }

    static countCandidateNodes() {
      const root = document.querySelector('main') || document;
      const checks = [
        CONFIG.SELECTORS.CONVERSATION_TURN,
        CONFIG.SELECTORS.AUTHOR_ROLE,
        CONFIG.SELECTORS.DATA_TURN,
        CONFIG.SELECTORS.MODERN_MARKDOWN,
        CONFIG.SELECTORS.OVERLAY_TARGET,
        CONFIG.SELECTORS.USER_BUBBLE,
        CONFIG.SELECTORS.MESSAGE_ID
      ];
      for (const selector of checks) {
        const list = Array.from(root.querySelectorAll(selector)).filter(n => !this._isIgnoredNode(n));
        if (list.length > 0) return list.length;
      }
      return 0;
    }

    /**
     * Walk up from a message node to locate the nearest scrollable ancestor.
     * Always falls back safely to document.scrollingElement (never blocks scanning).
     */
    static getChatContainer(anchor) {
      const target = anchor || this.findMessageAnchor();
      if (target) {
        let firstScrollStyleAncestor = null;
        let cur = target.parentElement;

        while (cur && cur !== document.documentElement) {
          const style = window.getComputedStyle(cur);
          const overflowY = style.overflowY;
          const isScrollableStyle = overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';

          if (isScrollableStyle) {
            if (!firstScrollStyleAncestor) {
              firstScrollStyleAncestor = cur;
            }
            if (cur.scrollHeight > cur.clientHeight + 4) {
              return cur;
            }
          }
          cur = cur.parentElement;
        }

        if (firstScrollStyleAncestor) {
          return firstScrollStyleAncestor;
        }
      }

      return document.scrollingElement || document.documentElement || null;
    }

    static async loadAllMessages({ shouldAbort, onProgress } = {}) {
      const anchor = this.findMessageAnchor();
      const initialCount = this.countCandidateNodes();
      onProgress?.(initialCount);

      // Even if anchor is absent or no dedicated scroll container exists,
      // never throw — let MessageScanner inspect the live DOM directly.
      const container = this.getChatContainer(anchor);
      if (!anchor || !container) {
        return { skipped: false, empty: !anchor };
      }

      // Fast path: everything fits in the viewport and is already at the top
      if (container.scrollHeight <= container.clientHeight + 24 && container.scrollTop <= 2) {
        return { skipped: false, empty: false };
      }

      let stableScrolls = 0;
      let attempts = 0;
      let lastScrollTop = null;

      while (
        stableScrolls < CONFIG.TIMING.MAX_STABLE_SCROLLS &&
        attempts < CONFIG.TIMING.MAX_SCROLL_ATTEMPTS
      ) {
        if (shouldAbort?.()) {
          return { skipped: true, empty: false };
        }

        const currentCount = this.countCandidateNodes();
        onProgress?.(currentCount);
        container.scrollTop = 0;
        await Utils.sleep(CONFIG.TIMING.SCROLL_DELAY);

        if (shouldAbort?.()) {
          return { skipped: true, empty: false };
        }

        const newCount = this.countCandidateNodes();
        const currentTop = container.scrollTop;
        onProgress?.(newCount);

        if (newCount === currentCount && (lastScrollTop === currentTop || currentTop === 0)) {
          stableScrolls++;
        } else {
          stableScrolls = 0;
        }

        lastScrollTop = currentTop;
        attempts++;
      }

      return { skipped: false, empty: false };
    }
  }

  class MarkdownConverter {
    constructor() {
      this.turndownService = this._createTurndownService();
    }

    _extractKatexLatex(node) {
      const dataMath = node.getAttribute?.('data-math');
      if (dataMath && dataMath.trim()) return dataMath.trim();
      const annotation = node.querySelector?.('annotation[encoding="application/x-tex"]');
      return (annotation?.textContent || '').trim();
    }

    _extractCodeLanguage(preNode, codeEl) {
      const classMatch = codeEl?.className?.match(/(?:^|\s)language-([\w+#.-]+)/i);
      if (classMatch?.[1]) {
        return classMatch[1].toLowerCase();
      }

      const headerCandidates = preNode.querySelectorAll('div > span, div > div');
      for (const el of headerCandidates) {
        if (el.closest('code') || el.querySelector('button, svg')) continue;
        const text = (el.textContent || '').trim();
        if (text && text.length <= 24 && /^[a-z0-9_+#.-]+$/i.test(text)) {
          return text.toLowerCase();
        }
      }

      return '';
    }

    _createTurndownService() {
      if (typeof window.TurndownService !== 'function') {
        console.warn('[ChatMD] TurndownService is unavailable; falling back to plain text extraction.');
        return null;
      }

      const service = new window.TurndownService({
        codeBlockStyle: 'fenced',
        emDelimiter: '*',
        strongDelimiter: '**',
        headingStyle: 'atx',
        hr: '---',
        bulletListMarker: '-',
        codeBlockFence: '```'
      });

      service.addRule('stripUiControls', {
        filter: node => {
          if (node.nodeType !== 1) return false;
          const tag = node.tagName.toLowerCase();
          if (tag === 'button' || tag === 'svg' || tag === 'style' || tag === 'script') {
            return true;
          }
          return Boolean(node.classList?.contains('sr-only'));
        },
        replacement: () => ''
      });

      service.addRule('katexDisplay', {
        filter: node => node.nodeType === 1 && (
          node.classList?.contains('katex-display') ||
          node.matches?.('.math-block[data-math]')
        ),
        replacement: (content, node) => {
          const latex = this._extractKatexLatex(node);
          return latex ? `\n\n$$\n${latex}\n$$\n\n` : content;
        }
      });

      service.addRule('katexInline', {
        filter: node => (
          node.nodeType === 1 &&
          (
            (node.classList?.contains('katex') && !node.closest('.katex-display')) ||
            node.matches?.('.math-inline[data-math]')
          )
        ),
        replacement: (content, node) => {
          const latex = this._extractKatexLatex(node);
          return latex ? `$${latex}$` : content;
        }
      });

      service.addRule('chatgptCodeBlock', {
        filter: node => node.nodeType === 1 && node.tagName.toLowerCase() === 'pre',
        replacement: (content, node) => {
          const codeEl = node.querySelector('code');
          if (!codeEl) {
            const raw = (node.textContent || '').replace(/\n$/, '');
            return `\n\n\`\`\`\n${raw}\n\`\`\`\n\n`;
          }
          const lang = this._extractCodeLanguage(node, codeEl);
          const rawCode = (codeEl.textContent || '').replace(/\n$/, '');
          const fence = rawCode.includes('```') ? '~~~~' : '```';
          return `\n\n${fence}${lang}\n${rawCode}\n${fence}\n\n`;
        }
      });

      service.addRule('table', {
        filter: 'table',
        replacement: (content, node) => {
          const rows = Array.from(node.querySelectorAll('tr'));
          if (!rows.length) return '';

          const getCells = row => Array.from(row.querySelectorAll('th, td')).map(cell => {
            const cellContent = service.turndown(cell);
            return cellContent.replace(/\n+/g, ' ').replace(/\|/g, '\\|').trim();
          });

          const headers = getCells(rows[0]);
          if (!headers.length) return '';
          const separator = headers.map(() => '---');
          const bodyRows = rows.slice(1).map(getCells);

          const lines = [
            `| ${headers.join(' | ')} |`,
            `| ${separator.join(' | ')} |`,
            ...bodyRows.map(cells => `| ${cells.join(' | ')} |`)
          ];

          return `\n${lines.join('\n')}\n\n`;
        }
      });

      service.addRule('lineBreak', {
        filter: 'br',
        replacement: () => '  \n'
      });

      return service;
    }

    _convertElement(el) {
      if (!el) return '';
      try {
        if (this.turndownService) {
          return StringUtils.cleanMarkdown(this.turndownService.turndown(el));
        }
      } catch (err) {
        console.warn('[ChatMD]', err);
      }
      return StringUtils.cleanMarkdown(el.innerText || el.textContent || '');
    }

    extractUserMessage(element) {
      if (!element) return '';
      try {
        // 2026 App Shell: prompt lives inside [data-markdown-text-tone="user-message"]
        const userToneNode = element.matches?.(CONFIG.SELECTORS.USER_MARKDOWN_TONE)
          ? element
          : element.querySelector(CONFIG.SELECTORS.USER_MARKDOWN_TONE);
        if (userToneNode) {
          const converted = this._convertElement(userToneNode);
          if (converted) return converted;
        }

        const preWrap = element.matches?.('.whitespace-pre-wrap')
          ? element
          : element.querySelector('.whitespace-pre-wrap');
        if (preWrap) {
          return StringUtils.cleanMarkdown(preWrap.innerText || preWrap.textContent || '');
        }

        const userHeading = element.querySelector(CONFIG.SELECTORS.USER_HEADING);
        if (userHeading?.nextElementSibling) {
          return StringUtils.cleanMarkdown(
            userHeading.nextElementSibling.innerText || userHeading.nextElementSibling.textContent || ''
          );
        }

        return StringUtils.cleanMarkdown(element.innerText || element.textContent || '');
      } catch (err) {
        console.warn('[ChatMD]', err);
        return StringUtils.cleanMarkdown(element.textContent || '');
      }
    }

    extractAssistantMessage(element) {
      if (!element) return '';
      try {
        const contentSelector = `${CONFIG.SELECTORS.MARKDOWN_TONE}, ${CONFIG.SELECTORS.MODERN_MARKDOWN}, ${CONFIG.SELECTORS.OVERLAY_TARGET}`;

        // Direct markdown/content node (2026 App Shell or standalone .markdown)
        if (element.matches?.(contentSelector)) {
          return this._convertElement(element);
        }

        // Container holding one or more markdown blocks (legacy or grouped assistant wrapper)
        const markdownBlocks = Array.from(
          element.querySelectorAll(contentSelector)
        ).filter(block => !block.closest(CONFIG.SELECTORS.USER_BUBBLE) && block.getAttribute('data-markdown-text-tone') !== 'user-message');

        // Keep only outermost blocks to avoid duplicating nested containers
        const topBlocks = markdownBlocks.filter(
          block => !markdownBlocks.some(other => other !== block && other.contains(block))
        );

        if (topBlocks.length > 0) {
          const parts = topBlocks
            .map(block => this._convertElement(block))
            .filter(Boolean);
          if (parts.length > 0) {
            return StringUtils.cleanMarkdown(parts.join('\n\n'));
          }
        }

        return this._convertElement(element);
      } catch (err) {
        console.warn('[ChatMD]', err);
        return StringUtils.cleanMarkdown(element.innerText || element.textContent || '');
      }
    }

    getPreviewText(role, element) {
      if (!element) return '';
      try {
        if (role === 'user') {
          const target =
            (element.matches?.(CONFIG.SELECTORS.USER_MARKDOWN_TONE) ? element : element.querySelector(CONFIG.SELECTORS.USER_MARKDOWN_TONE)) ||
            (element.matches?.('.whitespace-pre-wrap') ? element : element.querySelector('.whitespace-pre-wrap')) ||
            element;
          return StringUtils.cleanMarkdown(target.innerText || target.textContent || '');
        }
        const contentSelector = `${CONFIG.SELECTORS.MARKDOWN_TONE}, ${CONFIG.SELECTORS.MODERN_MARKDOWN}, ${CONFIG.SELECTORS.OVERLAY_TARGET}`;
        const target = element.matches?.(contentSelector)
          ? element
          : (element.querySelector(contentSelector) || element);
        return StringUtils.cleanMarkdown(target.innerText || target.textContent || '');
      } catch (err) {
        console.warn('[ChatMD]', err);
        return (element.textContent || '').trim();
      }
    }
  }

  class MessageScanner {
    constructor(markdownConverter) {
      this.markdownConverter = markdownConverter;
    }

    _normalizeRole(attr) {
      if (attr === 'user' || attr === 'user-message') return 'user';
      if (attr === 'assistant' || attr === 'model' || attr === 'assistant-message') return 'ai';
      return null;
    }

    _isIgnoredNode(node) {
      if (!node || node.nodeType !== 1) return true;
      if (node.closest(CONFIG.SELECTORS.NON_MESSAGE_ANCESTOR)) return true;
      if (node.getAttribute('aria-hidden') === 'true') return true;
      return false;
    }

    scan(previewLength = 120) {
      const items = [];
      const acceptedElements = [];

      const isDuplicateOrNested = el => acceptedElements.some(
        existing => existing === el || existing.contains(el) || el.contains(existing)
      );

      const pushItem = (role, element) => {
        if (!role || !element || this._isIgnoredNode(element)) return;
        if (isDuplicateOrNested(element)) return;

        try {
          const rawText = this.markdownConverter.getPreviewText(role, element);
          if (!rawText) return;

          acceptedElements.push(element);
          const index = items.length + 1;
          items.push({
            id: `${role}-${index}`,
            index,
            role,
            element,
            preview: Utils.buildPreview(rawText, previewLength),
            searchText: rawText
          });
        } catch (err) {
          console.warn('[ChatMD]', err);
        }
      };

      const root = document.querySelector('main') || document;

      // Strategy 1: Legacy semantic conversation-turn elements
      const turns = Array.from(root.querySelectorAll(CONFIG.SELECTORS.CONVERSATION_TURN));
      if (turns.length > 0) {
        turns.forEach(turn => {
          const selfRole = this._normalizeRole(
            turn.getAttribute('data-message-author-role') || turn.getAttribute('data-turn')
          );
          const roleNodes = Array.from(turn.querySelectorAll(CONFIG.SELECTORS.AUTHOR_ROLE));

          if (roleNodes.length > 0) {
            roleNodes.forEach(node => {
              const role = this._normalizeRole(node.getAttribute('data-message-author-role'));
              if (role) pushItem(role, node);
            });
            return;
          }

          if (selfRole) {
            pushItem(selfRole, turn);
            return;
          }

          if (turn.querySelector(CONFIG.SELECTORS.USER_HEADING)) {
            pushItem('user', turn);
          } else if (turn.querySelector(CONFIG.SELECTORS.MODEL_HEADING) || turn.querySelector(CONFIG.SELECTORS.ASSISTANT_MARKDOWN)) {
            pushItem('ai', turn);
          }
        });
        if (items.length > 0) return items;
      }

      // Strategy 2: Legacy direct data-message-author-role / data-turn attributes
      root.querySelectorAll(CONFIG.SELECTORS.AUTHOR_ROLE).forEach(node => {
        const role = this._normalizeRole(node.getAttribute('data-message-author-role'));
        if (role) pushItem(role, node);
      });
      if (items.length > 0) return items;

      root.querySelectorAll(CONFIG.SELECTORS.DATA_TURN).forEach(node => {
        const role = this._normalizeRole(node.getAttribute('data-turn'));
        if (role) pushItem(role, node);
      });
      if (items.length > 0) return items;

      // Strategy 3: 2026 ChatGPT App Shell DOM
      // User messages carry [data-user-message-bubble] / [data-markdown-text-tone="user-message"];
      // Assistant messages use default tone (often omitting data-markdown-text-tone) and render
      // with [class*="markdown"] / .prose / [data-selected-text-overlay-target] outside user bubbles.
      const modernNodes = Array.from(
        root.querySelectorAll([
          CONFIG.SELECTORS.USER_BUBBLE,
          CONFIG.SELECTORS.MARKDOWN_TONE,
          CONFIG.SELECTORS.MODERN_MARKDOWN,
          CONFIG.SELECTORS.OVERLAY_TARGET
        ].join(', '))
      );
      if (modernNodes.length > 0) {
        modernNodes.forEach(node => {
          if (this._isIgnoredNode(node)) return;

          const userBubble = node.matches(CONFIG.SELECTORS.USER_BUBBLE)
            ? node
            : node.closest(CONFIG.SELECTORS.USER_BUBBLE);
          const tone = (node.getAttribute('data-markdown-text-tone') || '').trim().toLowerCase();

          if (userBubble || tone === 'user-message') {
            pushItem('user', userBubble || node);
            return;
          }

          const assistantGroup = node.closest(CONFIG.SELECTORS.ASSISTANT_GROUP);
          pushItem('ai', assistantGroup || node);
        });
        if (items.length > 0) return items;
      }

      // Strategy 4: Legacy [data-message-id] fallback
      const fallbackNodes = Array.from(root.querySelectorAll(CONFIG.SELECTORS.MESSAGE_ID));
      fallbackNodes.forEach(node => {
        if (this._isIgnoredNode(node)) return;
        const userBubble = node.closest(CONFIG.SELECTORS.USER_BUBBLE) || node.closest('[class*="user-message"]');
        if (userBubble) {
          pushItem('user', userBubble);
        } else {
          pushItem('ai', node);
        }
      });

      return items;
    }
  }

  class ExportService {
    constructor(markdownConverter) {
      this.markdownConverter = markdownConverter;
    }

    _buildMarkdownHeader(conversationTitle) {
      const title = conversationTitle || CONFIG.MARKDOWN_HEADER;
      const timestamp = new Date().toLocaleString();
      return `# ${title}\n\n> ${CONFIG.EXPORT_TIMESTAMP_FORMAT}${timestamp}\n\n---\n\n`;
    }

    buildMarkdown(selectedItems, conversationTitle) {
      let markdown = this._buildMarkdownHeader(conversationTitle);
      let failedCount = 0;

      for (let i = 0; i < selectedItems.length; i++) {
        const item = selectedItems[i];
        Utils.showToast(`正在处理第 ${i + 1} / ${selectedItems.length} 条消息...`, 0, CONFIG.THEME);

        if (item.role === 'user') {
          const content = this.markdownConverter.extractUserMessage(item.element);
          if (content) {
            markdown += `## 👤 用户\n\n${content}\n\n---\n\n`;
          } else {
            failedCount++;
            markdown += `## 👤 用户\n\n[提示：无法提取第 ${item.index} 条用户消息。]\n\n---\n\n`;
          }
        } else {
          const content = this.markdownConverter.extractAssistantMessage(item.element);
          if (content) {
            markdown += `## 🤖 ChatGPT\n\n${content}\n\n---\n\n`;
          } else {
            failedCount++;
            markdown += `## 🤖 ChatGPT\n\n[提示：无法提取第 ${item.index} 条模型回复。]\n\n---\n\n`;
          }
        }
      }

      return { markdown, failedCount };
    }

    async execute(selectedItems, exportMode, customFilename) {
      const conversationTitle = FilenameService.getConversationTitle();
      const { markdown, failedCount } = this.buildMarkdown(selectedItems, conversationTitle);
      const failSuffix = failedCount > 0 ? `（有 ${failedCount} 条消息提取失败）` : '';
      const duration = failedCount > 0 ? 3800 : 2400;

      if (exportMode === 'clipboard') {
        return await Utils.exportToClipboard(
          markdown,
          CONFIG.THEME,
          `对话内容已复制到剪贴板${failSuffix}`,
          duration
        );
      } else {
        const filename = FilenameService.generate(customFilename, conversationTitle);
        Utils.downloadMarkdown(
          markdown,
          filename,
          CONFIG.THEME,
          `已导出 ${filename}.md${failSuffix}`,
          duration
        );
        return { copied: false, pendingUserGesture: false };
      }
    }
  }

  class ExportController {
    constructor() {
      this.markdownConverter = new MarkdownConverter();
      this.scanner = new MessageScanner(this.markdownConverter);
      this.exportService = new ExportService(this.markdownConverter);
      this.button = null;
      this.buttonLabelEl = null;
      this.panelUI = null;
      this.routeWatcher = null;
      this.skipRequested = false;
      this.skipScrollRequested = false;
      this.isBusy = false;
      this.isHidden = false;
      this.mountTimer = null;
      this.currentSettings = { ...Common.DEFAULT_SETTINGS };
    }

    init() {
      this.injectButtonStyles();
      this.createUI();
      this.mountTrigger();
      this.syncTheme();
      this.attachEventListeners();
      this.observeThemeChanges();
      this.observeStorageChanges();
      this.observeMountPoint();
      this.startRouteWatcher();
    }

    injectButtonStyles() {
      if (document.getElementById(CONFIG.STYLE_ID)) return;

      const style = document.createElement('style');
      style.id = CONFIG.STYLE_ID;
      style.textContent = `
        #${CONFIG.BUTTON_ID} {
          --chatmd-btn-font: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
          --chatmd-btn-fg: #383838;
          --chatmd-btn-fg-hover: #0d0d0d;
          --chatmd-btn-hover-bg: #f4f4f4;
          --chatmd-btn-active-bg: #ececec;
          --chatmd-btn-float-bg: rgba(255, 255, 255, 0.92);
          --chatmd-btn-float-border: rgba(0, 0, 0, 0.08);
          --chatmd-btn-focus: rgba(13, 13, 13, 0.28);
          font-family: var(--chatmd-btn-font);
          box-sizing: border-box;
          height: 36px;
          padding: 0 12px;
          border-radius: 9999px;
          border: none;
          background: transparent;
          box-shadow: none;
          color: var(--chatmd-btn-fg);
          font-size: 14px;
          font-weight: 500;
          line-height: 1;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          align-self: center;
          gap: 6px;
          flex-shrink: 0;
          white-space: nowrap;
          cursor: pointer;
          user-select: none;
          transition: background-color 0.14s ease, color 0.14s ease, opacity 0.14s ease;
          outline: none;
        }

        #${CONFIG.BUTTON_ID}.chatmd-dark {
          --chatmd-btn-fg: #ececec;
          --chatmd-btn-fg-hover: #ffffff;
          --chatmd-btn-hover-bg: #2f2f2f;
          --chatmd-btn-active-bg: #2f2f2f;
          --chatmd-btn-float-bg: rgba(47, 47, 47, 0.92);
          --chatmd-btn-float-border: rgba(255, 255, 255, 0.1);
          --chatmd-btn-focus: rgba(255, 255, 255, 0.35);
        }

        #${CONFIG.BUTTON_ID}.chatmd-floating {
          position: fixed;
          top: 10px;
          right: 16px;
          z-index: 9999;
          background: var(--chatmd-btn-float-bg);
          border: 1px solid var(--chatmd-btn-float-border);
          backdrop-filter: blur(8px);
        }

        #${CONFIG.BUTTON_ID}:hover:not(:disabled) {
          background: var(--chatmd-btn-hover-bg);
          color: var(--chatmd-btn-fg-hover);
        }

        #${CONFIG.BUTTON_ID}.chatmd-active {
          background: var(--chatmd-btn-active-bg);
          color: var(--chatmd-btn-fg-hover);
        }

        #${CONFIG.BUTTON_ID}:disabled {
          cursor: wait;
          opacity: 0.65;
        }

        #${CONFIG.BUTTON_ID}:focus-visible {
          box-shadow: 0 0 0 2px var(--chatmd-btn-focus);
        }

        #${CONFIG.BUTTON_ID} svg {
          flex-shrink: 0;
        }
      `;
      document.head.appendChild(style);
    }

    createUI() {
      const existing = document.getElementById(CONFIG.BUTTON_ID);
      if (existing) existing.remove();

      const label = Utils.getTriggerLabel();
      const btn = document.createElement('button');
      btn.id = CONFIG.BUTTON_ID;
      btn.type = 'button';
      btn.title = Utils.isChineseLocale() ? '导出对话为 Markdown' : 'Export conversation as Markdown';
      btn.setAttribute('aria-label', btn.title);
      const labelSpan = document.createElement('span');
      labelSpan.className = 'chatmd-trigger-label';
      labelSpan.textContent = label;
      const iconEl = createIcon('EXPORT_CHATGPT');
      btn.replaceChildren(...(iconEl ? [iconEl, labelSpan] : [labelSpan]));
      this.button = btn;
      this.buttonLabelEl = labelSpan;

      this.panelUI = new ScanPanelUI({
        theme: CONFIG.THEME,
        aiLabel: 'ChatGPT',
        anchorGetter: () => this.button,
        onClose: () => {
          this.skipRequested = true;
          this.button.classList.remove('chatmd-active');
        },
        onRescan: () => {
          this.startScanFlow({ showPanel: true });
        },
        onSkipScan: () => {
          this.skipScrollRequested = true;
        },
        onItemFocus: item => {
          item.element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        },
        onExport: async ({ mode, customFilename, selectedIds, preset }) => {
          await this.handleConfirmedExport(mode, customFilename, selectedIds, preset);
        }
      });
    }

    _getHeaderElement() {
      return document.querySelector(`#page-header, header, ${CONFIG.SELECTORS.APP_SHELL_HEADER}`);
    }

    _findShareAnchor(header) {
      const scope = header || document;
      const byTestId = scope.querySelector(CONFIG.SELECTORS.SHARE_BUTTON);
      if (byTestId) return byTestId;

      const headerButtons = Array.from(scope.querySelectorAll('button'));
      for (const btn of headerButtons) {
        if (btn.id === CONFIG.BUTTON_ID) continue;
        const aria = (btn.getAttribute('aria-label') || '').trim();
        const text = (btn.textContent || '').trim();
        if (/\bshare\b|共享|分享/i.test(aria) || /^(share|共享|分享)$/i.test(text)) {
          return btn;
        }
      }

      return scope.querySelector(CONFIG.SELECTORS.HEADER_OPTIONS_BUTTON) || null;
    }

    _findNativeMount() {
      const header = this._getHeaderElement();

      // Strategy 1: Directly to the left of ChatGPT's native Share / Options button
      const shareAnchor = this._findShareAnchor(header);
      if (shareAnchor && shareAnchor.parentElement) {
        const rect = shareAnchor.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.top < 100) {
          return { container: shareAnchor.parentElement, before: shareAnchor };
        }
      }

      // Strategy 2: Header right actions container
      const actionsContainer = document.querySelector(CONFIG.SELECTORS.HEADER_ACTIONS);
      if (actionsContainer) {
        const rect = actionsContainer.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.top < 100) {
          return { container: actionsContainer, before: actionsContainer.firstElementChild || null };
        }
      }

      if (header) {
        const rightGroup = header.lastElementChild;
        const rect = rightGroup?.getBoundingClientRect();
        if (rightGroup && rect && rect.width > 0 && rect.height > 0 && rect.top < 100) {
          return { container: rightGroup, before: rightGroup.firstElementChild || null };
        }
      }

      return null;
    }

    mountTrigger() {
      if (!this.button) return;

      const mount = this._findNativeMount();
      if (mount && mount.container) {
        const alreadyPlaced =
          this.button.parentElement === mount.container &&
          !this.button.classList.contains('chatmd-floating') &&
          (!mount.before || this.button.nextElementSibling === mount.before);

        if (!alreadyPlaced) {
          this.button.classList.remove('chatmd-floating');
          if (mount.before && mount.before.parentElement === mount.container && mount.before !== this.button) {
            mount.container.insertBefore(this.button, mount.before);
          } else {
            mount.container.prepend(this.button);
          }
        }
      } else if (!this.button.isConnected) {
        this.button.classList.add('chatmd-floating');
        document.body.appendChild(this.button);
      }

      this.button.style.display = this.isHidden ? 'none' : '';
    }

    setButtonLabel(text) {
      if (this.buttonLabelEl) {
        this.buttonLabelEl.textContent = text;
      }
    }

    syncTheme() {
      const isDark = Utils.isDarkMode(CONFIG.THEME);
      this.button?.classList.toggle('chatmd-dark', isDark);
      this.panelUI?.syncTheme();
    }

    attachEventListeners() {
      this.button.addEventListener('click', () => {
        if (this.isBusy) return;
        if (this.panelUI.isOpen) {
          this.skipRequested = true;
          this.panelUI.close();
          this.button.classList.remove('chatmd-active');
        } else {
          this.handleTriggerClick();
        }
      });

      document.addEventListener('mousedown', e => {
        if (!this.panelUI.isOpen || this.panelUI.isScanning || this.panelUI.isExporting) return;
        const target = e.target;
        if (this.panelUI.panel?.contains(target) || this.button.contains(target)) {
          return;
        }
        this.panelUI.close();
        this.button.classList.remove('chatmd-active');
      });

      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && this.panelUI.isOpen && !this.panelUI.isExporting) {
          this.skipRequested = true;
          this.panelUI.close();
          this.button.classList.remove('chatmd-active');
        }
      });
    }

    async _resolveInitialSelection(settings) {
      let preset = settings[STORAGE_KEYS.DEFAULT_SELECTION] || 'all';
      let customIds = null;

      if (preset === 'last') {
        const lastPreset = settings[STORAGE_KEYS.LAST_PRESET] || 'all';
        if (lastPreset === 'custom') {
          const savedIds = await SettingsService.getLastCustomSelection(location.pathname);
          if (savedIds) {
            customIds = savedIds;
          } else {
            preset = 'all';
          }
        } else {
          preset = lastPreset;
        }
      }

      return { preset, customIds };
    }

    _isAborted(startPathname) {
      return this.skipRequested || location.pathname !== startPathname;
    }

    _cleanupAbortedFlow(startPathname) {
      this.panelUI?.setScanning(false);
      this.panelUI?.setExporting(false);
      if (location.pathname !== startPathname) {
        this.panelUI?.reset();
        this.button?.classList.remove('chatmd-active');
      }
      Utils.hideToast();
    }

    async _scrollWithFallback(startPathname, onProgress) {
      try {
        return await ScrollService.loadAllMessages({
          shouldAbort: () => this.skipRequested || this.skipScrollRequested || location.pathname !== startPathname,
          onProgress
        });
      } catch (err) {
        console.warn('[ChatMD]', err);
        return { skipped: false, empty: false, warning: true };
      }
    }

    async handleTriggerClick() {
      const startPathname = location.pathname;
      this.currentSettings = await SettingsService.getSettings();
      if (location.pathname !== startPathname) return;

      if (this.currentSettings[STORAGE_KEYS.FORCE_SCAN_PANEL]) {
        await this.startScanFlow({ showPanel: true });
      } else {
        await this.startDirectFlow();
      }
    }

    async startScanFlow({ showPanel = true } = {}) {
      if (this.isBusy) return;
      const startPathname = location.pathname;
      this.isBusy = true;
      this.skipRequested = false;
      this.skipScrollRequested = false;

      try {
        this.currentSettings = await SettingsService.getSettings();
        if (this._isAborted(startPathname)) {
          this._cleanupAbortedFlow(startPathname);
          return;
        }

        if (showPanel) {
          this.panelUI.open();
          this.panelUI.setExportMode(this.currentSettings[STORAGE_KEYS.DEFAULT_EXPORT_MODE]);
          this.panelUI.setScanning(true, '正在加载消息...');
          this.button.classList.add('chatmd-active');
        }

        const scrollResult = await this._scrollWithFallback(startPathname, count => {
          if (!this._isAborted(startPathname) && this.panelUI.isOpen && this.panelUI.isScanning) {
            this.panelUI.setScanning(true, `正在加载 (${count})...`);
          }
        });
        if (this._isAborted(startPathname)) {
          this._cleanupAbortedFlow(startPathname);
          return;
        }

        const items = this.scanner.scan(this.currentSettings[STORAGE_KEYS.PREVIEW_LENGTH]);
        const { preset, customIds } = await this._resolveInitialSelection(this.currentSettings);
        if (this._isAborted(startPathname)) {
          this._cleanupAbortedFlow(startPathname);
          return;
        }

        this.panelUI.setScanning(false);
        this.panelUI.setItems(items, preset, customIds);

        if (items.length === 0) {
          this.panelUI.renderList(
            '当前页面暂无对话消息',
            scrollResult?.empty
              ? '发送一条消息开始对话，或打开已有历史对话后再导出'
              : '请等待对话内容加载完成后，点击右上角重新扫描'
          );
        }
      } catch (err) {
        console.warn('[ChatMD]', err);
        if (!this._isAborted(startPathname)) {
          this.panelUI.renderList('扫描消息时出现异常', '请刷新页面或点击右上角重新扫描');
        }
      } finally {
        this.panelUI.setScanning(false);
        this.isBusy = false;
      }
    }

    async startDirectFlow() {
      const startPathname = location.pathname;
      this.isBusy = true;
      this.skipRequested = false;
      this.skipScrollRequested = false;
      this.button.disabled = true;
      this.setButtonLabel(Utils.isChineseLocale() ? '扫描中...' : 'Scanning...');

      try {
        Utils.showToast('正在加载全部对话消息...', 0, CONFIG.THEME);
        const scrollResult = await this._scrollWithFallback(startPathname);
        if (this._isAborted(startPathname)) {
          this._cleanupAbortedFlow(startPathname);
          return;
        }

        const items = this.scanner.scan(this.currentSettings[STORAGE_KEYS.PREVIEW_LENGTH]);

        if (items.length === 0) {
          this.panelUI.open();
          this.panelUI.setExportMode(this.currentSettings[STORAGE_KEYS.DEFAULT_EXPORT_MODE]);
          this.panelUI.setItems([], 'none');
          this.panelUI.renderList(
            '当前页面暂无对话消息',
            scrollResult?.empty
              ? '发送一条消息开始对话，或打开已有历史对话后再导出'
              : '请等待对话内容加载完成后，点击右上角重新扫描'
          );
          this.button.classList.add('chatmd-active');
          Utils.showToast('当前页面暂无可导出的消息', 2400, CONFIG.THEME);
          return;
        }

        const { preset, customIds } = await this._resolveInitialSelection(this.currentSettings);
        if (this._isAborted(startPathname)) {
          this._cleanupAbortedFlow(startPathname);
          return;
        }

        const selectedSet = new Set();

        if (Array.isArray(customIds)) {
          customIds.forEach(id => selectedSet.add(id));
        } else if (preset === 'all') {
          items.forEach(item => selectedSet.add(item.id));
        } else if (preset === 'ai') {
          items.filter(item => item.role === 'ai').forEach(item => selectedSet.add(item.id));
        } else if (preset === 'user') {
          items.filter(item => item.role === 'user').forEach(item => selectedSet.add(item.id));
        }

        const selectedItems = items.filter(item => selectedSet.has(item.id));
        if (selectedItems.length === 0) {
          this.panelUI.open();
          this.panelUI.setExportMode(this.currentSettings[STORAGE_KEYS.DEFAULT_EXPORT_MODE]);
          this.panelUI.setItems(items, preset, customIds);
          this.button.classList.add('chatmd-active');
          Utils.showToast('请先选择消息', 2400, CONFIG.THEME);
          return;
        }

        this.setButtonLabel(Utils.isChineseLocale() ? '导出中...' : 'Exporting...');
        await this.exportService.execute(
          selectedItems,
          this.currentSettings[STORAGE_KEYS.DEFAULT_EXPORT_MODE],
          ''
        );
      } catch (error) {
        if (!this._isAborted(startPathname)) {
          console.warn('[ChatMD]', error);
          Utils.showToast(`导出失败：${error.message}`, 3500, CONFIG.THEME);
        }
      } finally {
        this.isBusy = false;
        this.button.disabled = false;
        this.setButtonLabel(Utils.getTriggerLabel());
      }
    }

    async handleConfirmedExport(mode, customFilename, selectedIds, preset) {
      if (this.isBusy) return;
      const startPathname = location.pathname;
      const selectedSet = new Set(selectedIds);
      const selectedItems = this.panelUI.items.filter(item => selectedSet.has(item.id));
      if (selectedItems.length === 0) {
        Utils.showToast('请先选择消息', 2400, CONFIG.THEME);
        return;
      }

      this.isBusy = true;
      this.skipRequested = false;
      this.panelUI.setExporting(true);
      this.button.disabled = true;
      this.setButtonLabel(Utils.isChineseLocale() ? '导出中...' : 'Exporting...');

      try {
        if (this._isAborted(startPathname)) {
          this._cleanupAbortedFlow(startPathname);
          return;
        }

        SettingsService.saveSettings({ [STORAGE_KEYS.LAST_PRESET]: preset });
        if (preset === 'custom') {
          SettingsService.saveLastCustomSelection(startPathname, selectedIds);
        }

        await this.exportService.execute(selectedItems, mode, customFilename);
        if (this._isAborted(startPathname)) {
          this._cleanupAbortedFlow(startPathname);
          return;
        }

        this.panelUI.clearFilename();
        this.panelUI.close();
        this.button.classList.remove('chatmd-active');
      } catch (error) {
        if (!this._isAborted(startPathname)) {
          console.warn('[ChatMD]', error);
          Utils.showToast(`导出失败：${error.message}`, 3500, CONFIG.THEME);
        }
      } finally {
        this.isBusy = false;
        this.panelUI.setExporting(false);
        this.button.disabled = false;
        this.setButtonLabel(Utils.getTriggerLabel());
      }
    }

    observeThemeChanges() {
      const themeObserver = new MutationObserver(() => this.syncTheme());
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
      if (document.body) {
        themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
      }
      if (window.matchMedia) {
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.syncTheme());
      }
    }

    observeStorageChanges() {
      const applyVisibility = hidden => {
        this.isHidden = Boolean(hidden);
        if (this.button) {
          this.button.style.display = this.isHidden ? 'none' : '';
        }
        if (this.isHidden && this.panelUI?.isOpen) {
          this.skipRequested = true;
          this.panelUI.close();
          this.button?.classList.remove('chatmd-active');
        }
      };

      SettingsService.getSettings().then(settings => {
        this.currentSettings = settings;
        applyVisibility(settings[STORAGE_KEYS.HIDE_EXPORT_BTN]);
      });

      if (chrome?.storage?.onChanged) {
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area !== 'sync') return;
          if (STORAGE_KEYS.HIDE_EXPORT_BTN in changes) {
            applyVisibility(changes[STORAGE_KEYS.HIDE_EXPORT_BTN].newValue);
          }
          for (const key of Object.keys(changes)) {
            if (key.startsWith('chatmd_')) {
              this.currentSettings[key] = changes[key].newValue;
            }
          }
        });
      }
    }

    observeMountPoint() {
      const needsMountUpdate = () => {
        if (!this.button?.isConnected || this.button.classList.contains('chatmd-floating')) {
          return true;
        }
        const header = this._getHeaderElement();
        const shareAnchor = header ? this._findShareAnchor(header) : null;
        return Boolean(shareAnchor && this.button.nextElementSibling !== shareAnchor);
      };

      const scheduleMount = () => {
        if (this.mountTimer) return;
        this.mountTimer = window.setTimeout(() => {
          this.mountTimer = null;
          if (needsMountUpdate()) {
            this.mountTrigger();
          }
        }, CONFIG.TIMING.MOUNT_DEBOUNCE);
      };

      const observer = new MutationObserver(mutations => {
        if (this.mountTimer) return;
        if (!this.button?.isConnected || this.button.classList.contains('chatmd-floating')) {
          scheduleMount();
          return;
        }

        const header = this.button.closest('#page-header, header');
        const touchedHeader = mutations.some(m => {
          const target = m.target;
          if (!target || target.nodeType !== 1) return false;
          return header ? header.contains(target) || target.contains(header) : target === document.body;
        });
        if (touchedHeader) {
          scheduleMount();
        }
      });

      observer.observe(document.body, { childList: true, subtree: true });
    }

    startRouteWatcher() {
      this.routeWatcher = new RouteWatcher(() => {
        this.skipRequested = true;
        this.skipScrollRequested = true;
        Utils.hideToast();
        this.panelUI?.reset();
        this.button?.classList.remove('chatmd-active');
        window.setTimeout(() => this.mountTrigger(), 200);
        window.setTimeout(() => this.mountTrigger(), 1000);
      });
      this.routeWatcher.start();
    }
  }

  const controller = new ExportController();
  controller.init();
})();
