/**
 * ChatMD - Gemini Content Script
 * Material 3 native styling, top-bar integration, DOM + Turndown Markdown export.
 */
(function() {
  'use strict';

  const Common = window.ChatMDCommon;
  if (!Common) return;

  const { STORAGE_KEYS, createIcon, Utils, SettingsService, RouteWatcher, ScanPanelUI } = Common;

  const CONFIG = {
    THEME: 'gemini',
    STYLE_ID: 'chatmd-gemini-styles',
    BUTTON_ID: 'chatmd-gemini-trigger',

    SELECTORS: {
      CHAT_CONTAINER: '[data-test-id="chat-history-container"], infinite-scroller.chat-history',
      CONVERSATION_TURN: 'div.conversation-container',
      USER_QUERY: 'user-query',
      USER_QUERY_TEXT: '.query-text .query-text-line',
      MODEL_RESPONSE: 'model-response',
      MODEL_RESPONSE_CONTENT: 'message-content .markdown',
      MODEL_THOUGHTS: 'model-thoughts, [data-test-id="model-thoughts"], .thoughts-container',
      CONVERSATION_TITLE: '.conversation-title, [data-test-id="conversation-title"]'
    },

    TIMING: {
      SCROLL_DELAY: 900,
      MAX_SCROLL_ATTEMPTS: 60,
      MAX_STABLE_SCROLLS: 2,
      MOUNT_DEBOUNCE: 350
    },

    MATH_BLOCK_SELECTOR: '.math-block[data-math]',
    MATH_INLINE_SELECTOR: '.math-inline[data-math]',

    DEFAULT_FILENAME: 'gemini_chat',
    MARKDOWN_HEADER: 'Gemini 对话导出',
    EXPORT_TIMESTAMP_FORMAT: '导出时间：'
  };

  class StringUtils {
    static cleanMarkdown(text) {
      return String(text || '')
        .replace(/\[cite_start\]/g, '')
        .replace(/\[cite:[\d,\s]+\]/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }
  }

  class FilenameService {
    static getConversationTitle() {
      const titleEl = document.querySelector(CONFIG.SELECTORS.CONVERSATION_TITLE);
      const titleText = titleEl?.textContent?.trim();
      if (titleText && titleText !== 'Gemini') return titleText;

      const docTitle = document.title?.replace(/\s*[-|–]\s*Google Gemini$/i, '').replace(/^Gemini\s*[-|–]\s*/i, '').trim();
      if (docTitle && docTitle !== 'Gemini' && docTitle !== 'Google Gemini') {
        return docTitle;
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
    static async loadAllMessages({ shouldAbort, onProgress } = {}) {
      const scrollContainer = document.querySelector(CONFIG.SELECTORS.CHAT_CONTAINER);
      const initialCount = document.querySelectorAll(CONFIG.SELECTORS.CONVERSATION_TURN).length;
      if (!scrollContainer) {
        return { skipped: false, empty: initialCount === 0 };
      }

      onProgress?.(initialCount);

      // Fast path: conversation fits within viewport, no upward lazy-loading needed
      if (scrollContainer.scrollHeight <= scrollContainer.clientHeight + 24 && scrollContainer.scrollTop <= 2) {
        return { skipped: false, empty: initialCount === 0 };
      }

      let stableScrolls = 0;
      let scrollAttempts = 0;
      let lastScrollTop = null;

      while (
        stableScrolls < CONFIG.TIMING.MAX_STABLE_SCROLLS &&
        scrollAttempts < CONFIG.TIMING.MAX_SCROLL_ATTEMPTS
      ) {
        if (shouldAbort?.()) {
          return { skipped: true };
        }

        const currentTurnCount = document.querySelectorAll(CONFIG.SELECTORS.CONVERSATION_TURN).length;
        onProgress?.(currentTurnCount);
        scrollContainer.scrollTop = 0;
        await Utils.sleep(CONFIG.TIMING.SCROLL_DELAY);

        if (shouldAbort?.()) {
          return { skipped: true };
        }

        const scrollTop = scrollContainer.scrollTop;
        const newTurnCount = document.querySelectorAll(CONFIG.SELECTORS.CONVERSATION_TURN).length;
        onProgress?.(newTurnCount);

        if (newTurnCount === currentTurnCount && (lastScrollTop === scrollTop || scrollTop === 0)) {
          stableScrolls++;
        } else {
          stableScrolls = 0;
        }

        lastScrollTop = scrollTop;
        scrollAttempts++;
      }

      return { skipped: false };
    }
  }

  class FallbackConverter {
    static convertToMarkdown(container) {
      return Array.from(container.childNodes).map(node => this._blockText(node)).join('');
    }

    static _inlineText(node) {
      if (!node) return '';
      if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
      if (node.nodeType !== Node.ELEMENT_NODE) return '';

      const el = node;
      if (el.matches?.(CONFIG.MATH_INLINE_SELECTOR)) {
        const latex = (el.getAttribute('data-math') || '').trim();
        return `$${latex}$`;
      }

      const tag = el.tagName.toLowerCase();
      if (tag === 'button' || tag === 'mat-icon') return '';
      if (tag === 'br') return '\n';
      if (tag === 'b' || tag === 'strong') {
        return `**${Array.from(el.childNodes).map(n => this._inlineText(n)).join('')}**`;
      }
      if (tag === 'i' || tag === 'em') {
        return `*${Array.from(el.childNodes).map(n => this._inlineText(n)).join('')}*`;
      }
      if (tag === 'code') {
        return `\`${el.textContent || ''}\``;
      }

      return Array.from(el.childNodes).map(n => this._inlineText(n)).join('');
    }

    static _blockText(el) {
      if (!el) return '';
      if (el.nodeType === Node.TEXT_NODE) return (el.textContent || '').trim();
      if (el.nodeType !== Node.ELEMENT_NODE) return '';

      const tag = el.tagName.toLowerCase();
      if (tag === 'button' || tag === 'mat-icon') return '';

      if (el.matches?.(CONFIG.MATH_BLOCK_SELECTOR)) {
        const latex = (el.getAttribute('data-math') || '').trim();
        return `\n$$\n${latex}\n$$\n\n`;
      }

      if (tag === 'code-block') {
        const lang = el.querySelector('.code-block-decoration span')?.textContent?.trim() || '';
        const code = el.querySelector('code, pre')?.textContent || '';
        return `\n\`\`\`${lang}\n${code.replace(/\n$/, '')}\n\`\`\`\n\n`;
      }

      const handlers = {
        h1: () => `# ${this._inlineText(el)}\n\n`,
        h2: () => `## ${this._inlineText(el)}\n\n`,
        h3: () => `### ${this._inlineText(el)}\n\n`,
        h4: () => `#### ${this._inlineText(el)}\n\n`,
        h5: () => `##### ${this._inlineText(el)}\n\n`,
        h6: () => `###### ${this._inlineText(el)}\n\n`,
        p: () => `${this._inlineText(el)}\n\n`,
        hr: () => `---\n\n`,
        blockquote: () => this._convertBlockquote(el),
        pre: () => `\n\`\`\`\n${(el.textContent || '').replace(/\n$/, '')}\n\`\`\`\n\n`,
        ul: () => this._convertList(el, false),
        ol: () => this._convertList(el, true),
        table: () => this._convertTable(el)
      };

      if (handlers[tag]) return handlers[tag]();
      return Array.from(el.childNodes).map(n => this._blockText(n)).join('');
    }

    static _convertBlockquote(el) {
      const lines = Array.from(el.childNodes).map(n => this._blockText(n)).join('').trim().split('\n');
      return lines.map(line => (line ? `> ${line}` : '>')).join('\n') + '\n\n';
    }

    static _convertList(el, isOrdered) {
      const items = Array.from(el.querySelectorAll(':scope > li'));
      const converted = items.map((li, i) => {
        const marker = isOrdered ? `${i + 1}.` : '-';
        return `${marker} ${this._inlineText(li).trim()}`;
      }).join('\n');
      return `${converted}\n\n`;
    }

    static _convertTable(el) {
      const rows = Array.from(el.querySelectorAll('tr'));
      if (!rows.length) return '';

      const getCells = row => Array.from(row.querySelectorAll('th,td'))
        .map(cell => this._inlineText(cell).replace(/\n/g, ' ').replace(/\|/g, '\\|').trim());

      const header = getCells(rows[0]);
      const separator = header.map(() => '---');
      const body = rows.slice(1).map(getCells);

      return [
        `| ${header.join(' | ')} |`,
        `| ${separator.join(' | ')} |`,
        ...body.map(r => `| ${r.join(' | ')} |`)
      ].join('\n') + '\n\n';
    }
  }

  class MarkdownConverter {
    constructor() {
      this.turndownService = this._createTurndownService();
    }

    _createTurndownService() {
      if (typeof window.TurndownService !== 'function') {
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

      // Strip non-content Gemini UI controls inside responses
      service.addRule('stripUiControls', {
        filter: node => {
          if (node.nodeType !== 1) return false;
          const tag = node.tagName.toLowerCase();
          if (tag === 'button' || tag === 'mat-icon' || tag === 'source-footnote' || tag === 'sources-carousel-inline') {
            return true;
          }
          return Boolean(node.matches?.('.code-block-decoration, .citation-marker, .sr-only'));
        },
        replacement: () => ''
      });

      // Preserve fenced code blocks with clean language detection
      service.addRule('geminiCodeBlock', {
        filter: node => node.nodeType === 1 && node.tagName.toLowerCase() === 'code-block',
        replacement: (content, node) => {
          const langLabel = node.querySelector('.code-block-decoration span')?.textContent?.trim() || '';
          const codeEl = node.querySelector('code') || node.querySelector('pre');
          const langFromClass = codeEl?.className?.match(/language-([\w+-]+)/i)?.[1] || '';
          const lang = (langFromClass || langLabel).replace(/\s+/g, '').toLowerCase();
          const rawCode = (codeEl?.textContent || '').replace(/\n$/, '');
          const fence = rawCode.includes('```') ? '~~~~' : '```';
          return `\n\n${fence}${lang}\n${rawCode}\n${fence}\n\n`;
        }
      });

      // Block math (data-math or KaTeX display)
      service.addRule('mathBlock', {
        filter: node => node.nodeType === 1 && (
          node.matches?.(CONFIG.MATH_BLOCK_SELECTOR) ||
          node.classList?.contains('katex-display')
        ),
        replacement: (content, node) => {
          const latex = (
            node.getAttribute('data-math') ||
            node.querySelector('annotation[encoding="application/x-tex"]')?.textContent ||
            ''
          ).trim();
          return latex ? `\n\n$$\n${latex}\n$$\n\n` : content;
        }
      });

      // Inline math (data-math or KaTeX inline)
      service.addRule('mathInline', {
        filter: node => node.nodeType === 1 && (
          node.matches?.(CONFIG.MATH_INLINE_SELECTOR) ||
          (node.classList?.contains('katex') && !node.closest('.katex-display'))
        ),
        replacement: (content, node) => {
          const latex = (
            node.getAttribute('data-math') ||
            node.querySelector('annotation[encoding="application/x-tex"]')?.textContent ||
            ''
          ).trim();
          return latex ? `$${latex}$` : content;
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

    _convertContainer(container) {
      if (!container) return '';
      const raw = this.turndownService
        ? this.turndownService.turndown(container)
        : FallbackConverter.convertToMarkdown(container);
      return StringUtils.cleanMarkdown(raw);
    }

    _findMainMarkdownContainer(modelResponseElement) {
      const candidates = Array.from(modelResponseElement.querySelectorAll(CONFIG.SELECTORS.MODEL_RESPONSE_CONTENT));
      const nonThought = candidates.find(el => !el.closest(CONFIG.SELECTORS.MODEL_THOUGHTS));
      return nonThought || candidates[0] || null;
    }

    extractUserQuery(userQueryElement) {
      if (!userQueryElement) return '';

      const queryLines = userQueryElement.querySelectorAll(CONFIG.SELECTORS.USER_QUERY_TEXT);
      if (queryLines.length === 0) {
        const queryText = userQueryElement.querySelector('.query-text, .user-query-container');
        return queryText ? queryText.textContent.trim() : '';
      }

      return Array.from(queryLines)
        .map(line => line.textContent.trim())
        .filter(text => text.length > 0)
        .join('\n');
    }

    extractModelThoughts(modelResponseElement) {
      if (!modelResponseElement) return '';
      try {
        const thoughtsRoot = modelResponseElement.querySelector(CONFIG.SELECTORS.MODEL_THOUGHTS);
        if (!thoughtsRoot) return '';

        const contentNode =
          thoughtsRoot.querySelector('.markdown, .thoughts-content, message-content') ||
          thoughtsRoot;
        const converted = this._convertContainer(contentNode);
        if (converted) return converted;

        return StringUtils.cleanMarkdown(thoughtsRoot.textContent || '');
      } catch (e) {
        return '';
      }
    }

    extractModelResponse(modelResponseElement, { includeThoughts = false } = {}) {
      if (!modelResponseElement) return '';

      const markdownContainer = this._findMainMarkdownContainer(modelResponseElement);
      const mainBody = markdownContainer ? this._convertContainer(markdownContainer) : '';

      if (!includeThoughts) {
        return mainBody;
      }

      const thoughts = this.extractModelThoughts(modelResponseElement);
      if (!thoughts) {
        return mainBody;
      }

      const thoughtBlock = `<details>\n<summary>思考过程</summary>\n\n${thoughts}\n\n</details>`;
      return mainBody ? `${thoughtBlock}\n\n${mainBody}` : thoughtBlock;
    }

    getModelPreviewText(modelResponseElement) {
      if (!modelResponseElement) return '';
      const markdownContainer = this._findMainMarkdownContainer(modelResponseElement);
      if (markdownContainer) {
        return markdownContainer.textContent || '';
      }
      return modelResponseElement.textContent || '';
    }
  }

  class MessageScanner {
    constructor(markdownConverter) {
      this.markdownConverter = markdownConverter;
    }

    scan(previewLength = 120) {
      const items = [];
      const turns = Array.from(document.querySelectorAll(CONFIG.SELECTORS.CONVERSATION_TURN));

      const pushItem = (role, element, rawText) => {
        const index = items.length + 1;
        items.push({
          id: `${role}-${index}`,
          index,
          role,
          element,
          preview: Utils.buildPreview(rawText, previewLength),
          searchText: rawText || ''
        });
      };

      if (turns.length > 0) {
        turns.forEach(turn => {
          const userQueryElem = turn.querySelector(CONFIG.SELECTORS.USER_QUERY);
          if (userQueryElem) {
            const text = this.markdownConverter.extractUserQuery(userQueryElem);
            pushItem('user', userQueryElem, text);
          }

          const modelRespElem = turn.querySelector(CONFIG.SELECTORS.MODEL_RESPONSE);
          if (modelRespElem) {
            const text = this.markdownConverter.getModelPreviewText(modelRespElem);
            pushItem('ai', modelRespElem, text);
          }
        });
        return items;
      }

      const fallbackNodes = document.querySelectorAll(`${CONFIG.SELECTORS.USER_QUERY}, ${CONFIG.SELECTORS.MODEL_RESPONSE}`);
      fallbackNodes.forEach(node => {
        const isUser = node.matches(CONFIG.SELECTORS.USER_QUERY);
        const text = isUser
          ? this.markdownConverter.extractUserQuery(node)
          : this.markdownConverter.getModelPreviewText(node);
        pushItem(isUser ? 'user' : 'ai', node, text);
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

    buildMarkdown(selectedItems, conversationTitle, { includeThoughts = false } = {}) {
      let markdown = this._buildMarkdownHeader(conversationTitle);
      let failedCount = 0;

      for (let i = 0; i < selectedItems.length; i++) {
        const item = selectedItems[i];
        Utils.showToast(`正在处理第 ${i + 1} / ${selectedItems.length} 条消息...`, 0, CONFIG.THEME);

        if (item.role === 'user') {
          const userQuery = this.markdownConverter.extractUserQuery(item.element);
          if (userQuery) {
            markdown += `## 👤 用户\n\n${userQuery}\n\n---\n\n`;
          } else {
            failedCount++;
            markdown += `## 👤 用户\n\n[提示：无法提取第 ${item.index} 条用户消息。]\n\n---\n\n`;
          }
        } else {
          const modelResponse = this.markdownConverter.extractModelResponse(item.element, { includeThoughts });
          if (modelResponse) {
            markdown += `## 🤖 Gemini\n\n${modelResponse}\n\n---\n\n`;
          } else {
            failedCount++;
            markdown += `## 🤖 Gemini\n\n[提示：无法提取第 ${item.index} 条模型回复。]\n\n---\n\n`;
          }
        }
      }

      return { markdown, failedCount };
    }

    async execute(selectedItems, exportMode, customFilename, options = {}) {
      const conversationTitle = FilenameService.getConversationTitle();
      const { markdown, failedCount } = this.buildMarkdown(selectedItems, conversationTitle, options);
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
          --chatmd-btn-font: "Google Sans", "Google Sans Text", Roboto, "PingFang SC", "Microsoft YaHei", -apple-system, sans-serif;
          --chatmd-btn-fg: #1f1f1f;
          --chatmd-btn-fg-hover: #1f1f1f;
          --chatmd-btn-hover-bg: rgba(68, 71, 70, 0.08);
          --chatmd-btn-active-bg: #d3e3fd;
          --chatmd-btn-active-fg: #041e49;
          --chatmd-btn-float-bg: #f0f4f9;
          --chatmd-btn-float-border: #dde3ea;
          --chatmd-btn-focus: #0b57d0;
          font-family: var(--chatmd-btn-font);
          box-sizing: border-box;
          height: 36px;
          padding: 0 12px;
          margin: 0 4px;
          border-radius: 9999px;
          border: none;
          background: transparent;
          box-shadow: none;
          color: var(--chatmd-btn-fg);
          font-size: 14px;
          font-weight: 500;
          line-height: 1;
          letter-spacing: 0.01em;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          align-self: center;
          gap: 6px;
          flex-shrink: 0;
          white-space: nowrap;
          cursor: pointer;
          user-select: none;
          vertical-align: middle;
          transition: background-color 0.16s ease, color 0.16s ease, opacity 0.16s ease;
          outline: none;
        }

        #${CONFIG.BUTTON_ID}.chatmd-dark {
          --chatmd-btn-fg: #e3e3e3;
          --chatmd-btn-fg-hover: #e3e3e3;
          --chatmd-btn-hover-bg: rgba(227, 227, 227, 0.08);
          --chatmd-btn-active-bg: #004a77;
          --chatmd-btn-active-fg: #c2e7ff;
          --chatmd-btn-float-bg: #282a2c;
          --chatmd-btn-float-border: rgba(255, 255, 255, 0.12);
          --chatmd-btn-focus: #a8c7fa;
        }

        #${CONFIG.BUTTON_ID}.chatmd-floating {
          position: fixed;
          top: 14px;
          right: 20px;
          z-index: 9999;
          margin: 0;
          background: var(--chatmd-btn-float-bg);
          border: 1px solid var(--chatmd-btn-float-border);
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.1);
        }

        #${CONFIG.BUTTON_ID}:hover:not(:disabled) {
          background: var(--chatmd-btn-hover-bg);
          color: var(--chatmd-btn-fg-hover);
        }

        #${CONFIG.BUTTON_ID}.chatmd-active {
          background: var(--chatmd-btn-active-bg);
          color: var(--chatmd-btn-active-fg);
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
      const iconEl = createIcon('EXPORT_GEMINI');
      btn.replaceChildren(...(iconEl ? [iconEl, labelSpan] : [labelSpan]));
      this.button = btn;
      this.buttonLabelEl = labelSpan;

      this.panelUI = new ScanPanelUI({
        theme: CONFIG.THEME,
        aiLabel: 'Gemini',
        showThoughtsOption: true,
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
        onIncludeThoughtsChange: checked => {
          this.currentSettings[STORAGE_KEYS.INCLUDE_THOUGHTS] = Boolean(checked);
          SettingsService.saveSettings({ [STORAGE_KEYS.INCLUDE_THOUGHTS]: Boolean(checked) });
        },
        onItemFocus: item => {
          item.element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        },
        onExport: async ({ mode, customFilename, selectedIds, preset }) => {
          await this.handleConfirmedExport(mode, customFilename, selectedIds, preset);
        }
      });
    }

    _findNativeMount() {
      // Strategy 1: Gemini top-bar-actions right section / buttons container
      const rightContainers = [
        'top-bar-actions .right-section',
        'top-bar-actions .buttons-container',
        '[data-test-id="top-bar-actions"] .right-section',
        'top-bar-actions'
      ];

      for (const selector of rightContainers) {
        const container = document.querySelector(selector);
        if (!container) continue;
        const rect = container.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.top < 100) {
          const anchor = container.firstElementChild;
          return { container, before: anchor || null };
        }
      }

      // Strategy 2: Top bar containing Google Account avatar / upgrade button
      const accountEl = document.querySelector(
        'header a[aria-label*="Google"], header button[aria-label*="Google"], [data-ogsr-up]'
      );
      if (accountEl) {
        const parent = accountEl.parentElement;
        const rect = parent?.getBoundingClientRect();
        if (parent && rect && rect.top < 90 && rect.height <= 88) {
          return { container: parent, before: accountEl };
        }
      }

      return null;
    }

    mountTrigger() {
      if (!this.button) return;

      const mount = this._findNativeMount();
      if (mount && mount.container) {
        const alreadyMounted = this.button.parentElement === mount.container && !this.button.classList.contains('chatmd-floating');
        if (!alreadyMounted) {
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
      let scrollWarning = '';
      try {
        await ScrollService.loadAllMessages({
          shouldAbort: () => this.skipRequested || this.skipScrollRequested || location.pathname !== startPathname,
          onProgress
        });
      } catch (err) {
        scrollWarning = err.message || '滚动加载失败';
      }
      return scrollWarning;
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
          this.panelUI.setIncludeThoughts(Boolean(this.currentSettings[STORAGE_KEYS.INCLUDE_THOUGHTS]));
          this.panelUI.setScanning(true, '正在加载消息...');
          this.button.classList.add('chatmd-active');
        }

        const scrollWarning = await this._scrollWithFallback(startPathname, count => {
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
            '请先开始对话，或在已有对话加载完成后点击右上角重新扫描'
          );
        } else if (scrollWarning) {
          Utils.showToast('已扫描当前消息', 2400, CONFIG.THEME);
        }
      } catch (err) {
        console.error('ChatMD Gemini scan error:', err);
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
        const scrollWarning = await this._scrollWithFallback(startPathname);
        if (this._isAborted(startPathname)) {
          this._cleanupAbortedFlow(startPathname);
          return;
        }

        const items = this.scanner.scan(this.currentSettings[STORAGE_KEYS.PREVIEW_LENGTH]);

        if (items.length === 0) {
          this.panelUI.open();
          this.panelUI.setExportMode(this.currentSettings[STORAGE_KEYS.DEFAULT_EXPORT_MODE]);
          this.panelUI.setIncludeThoughts(Boolean(this.currentSettings[STORAGE_KEYS.INCLUDE_THOUGHTS]));
          this.panelUI.setItems([], 'none');
          this.panelUI.renderList(
            '当前页面暂无对话消息',
            '请先开始对话，或在已有对话加载完成后点击右上角重新扫描'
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
          this.panelUI.setIncludeThoughts(Boolean(this.currentSettings[STORAGE_KEYS.INCLUDE_THOUGHTS]));
          this.panelUI.setItems(items, preset, customIds);
          this.button.classList.add('chatmd-active');
          Utils.showToast('请先选择消息', 2600, CONFIG.THEME);
          return;
        }

        if (scrollWarning) {
          Utils.showToast('将导出当前消息', 2400, CONFIG.THEME);
        }

        this.setButtonLabel(Utils.isChineseLocale() ? '导出中...' : 'Exporting...');
        await this.exportService.execute(
          selectedItems,
          this.currentSettings[STORAGE_KEYS.DEFAULT_EXPORT_MODE],
          '',
          { includeThoughts: Boolean(this.currentSettings[STORAGE_KEYS.INCLUDE_THOUGHTS]) }
        );
      } catch (error) {
        if (!this._isAborted(startPathname)) {
          console.error('ChatMD Gemini export error:', error);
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

        await this.exportService.execute(selectedItems, mode, customFilename, {
          includeThoughts: Boolean(this.currentSettings[STORAGE_KEYS.INCLUDE_THOUGHTS])
        });
        if (this._isAborted(startPathname)) {
          this._cleanupAbortedFlow(startPathname);
          return;
        }

        this.panelUI.clearFilename();
        this.panelUI.close();
        this.button.classList.remove('chatmd-active');
      } catch (error) {
        if (!this._isAborted(startPathname)) {
          console.error('ChatMD Gemini export error:', error);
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
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'dark', 'data-theme'] });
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
        this.panelUI?.setIncludeThoughts(Boolean(settings[STORAGE_KEYS.INCLUDE_THOUGHTS]));
      });

      if (chrome?.storage?.onChanged) {
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area !== 'sync') return;
          if (STORAGE_KEYS.HIDE_EXPORT_BTN in changes) {
            applyVisibility(changes[STORAGE_KEYS.HIDE_EXPORT_BTN].newValue);
          }
          if (STORAGE_KEYS.INCLUDE_THOUGHTS in changes) {
            this.panelUI?.setIncludeThoughts(Boolean(changes[STORAGE_KEYS.INCLUDE_THOUGHTS].newValue));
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
      const scheduleMount = () => {
        if (this.mountTimer) return;
        this.mountTimer = window.setTimeout(() => {
          this.mountTimer = null;
          if (!this.button?.isConnected || this.button.classList.contains('chatmd-floating')) {
            this.mountTrigger();
          }
        }, CONFIG.TIMING.MOUNT_DEBOUNCE);
      };

      const observer = new MutationObserver(() => {
        if (!this.button?.isConnected || this.button.classList.contains('chatmd-floating')) {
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
        this.mountTrigger();
      });
      this.routeWatcher.start();
    }
  }

  const controller = new ExportController();
  controller.init();
})();
