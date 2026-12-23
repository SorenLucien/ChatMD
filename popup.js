(function() {
  'use strict';

  const STORAGE_KEYS = {
    HIDE_EXPORT_BTN: 'chatmd_hide_export_btn',
    FORCE_SCAN_PANEL: 'chatmd_force_scan_panel',
    DEFAULT_SELECTION: 'chatmd_default_selection',
    DEFAULT_EXPORT_MODE: 'chatmd_default_export_mode',
    PREVIEW_LENGTH: 'chatmd_preview_length',
    INCLUDE_THOUGHTS: 'chatmd_include_thoughts'
  };

  const DEFAULT_SETTINGS = {
    [STORAGE_KEYS.HIDE_EXPORT_BTN]: false,
    [STORAGE_KEYS.FORCE_SCAN_PANEL]: true,
    [STORAGE_KEYS.DEFAULT_SELECTION]: 'all',
    [STORAGE_KEYS.DEFAULT_EXPORT_MODE]: 'file',
    [STORAGE_KEYS.PREVIEW_LENGTH]: 120,
    [STORAGE_KEYS.INCLUDE_THOUGHTS]: false
  };

  const elements = {
    hideExportBtn: document.getElementById('chatmd-hide-export-btn'),
    forceScanPanel: document.getElementById('chatmd-force-scan-panel'),
    defaultSelection: document.getElementById('chatmd-default-selection'),
    defaultExportMode: document.getElementById('chatmd-default-export-mode'),
    previewLength: document.getElementById('chatmd-preview-length'),
    includeThoughts: document.getElementById('chatmd-include-thoughts')
  };

  chrome.storage.sync.get(DEFAULT_SETTINGS, result => {
    const settings = { ...DEFAULT_SETTINGS, ...(result || {}) };
    elements.hideExportBtn.checked = Boolean(settings[STORAGE_KEYS.HIDE_EXPORT_BTN]);
    elements.forceScanPanel.checked = Boolean(settings[STORAGE_KEYS.FORCE_SCAN_PANEL]);
    elements.defaultSelection.value = settings[STORAGE_KEYS.DEFAULT_SELECTION];
    elements.defaultExportMode.value = settings[STORAGE_KEYS.DEFAULT_EXPORT_MODE];
    elements.previewLength.value = String(settings[STORAGE_KEYS.PREVIEW_LENGTH]);
    elements.includeThoughts.checked = Boolean(settings[STORAGE_KEYS.INCLUDE_THOUGHTS]);
  });

  elements.hideExportBtn.addEventListener('change', () => {
    chrome.storage.sync.set({ [STORAGE_KEYS.HIDE_EXPORT_BTN]: elements.hideExportBtn.checked });
  });

  elements.forceScanPanel.addEventListener('change', () => {
    chrome.storage.sync.set({ [STORAGE_KEYS.FORCE_SCAN_PANEL]: elements.forceScanPanel.checked });
  });

  elements.defaultSelection.addEventListener('change', () => {
    chrome.storage.sync.set({ [STORAGE_KEYS.DEFAULT_SELECTION]: elements.defaultSelection.value });
  });

  elements.defaultExportMode.addEventListener('change', () => {
    chrome.storage.sync.set({ [STORAGE_KEYS.DEFAULT_EXPORT_MODE]: elements.defaultExportMode.value });
  });

  elements.previewLength.addEventListener('change', () => {
    chrome.storage.sync.set({ [STORAGE_KEYS.PREVIEW_LENGTH]: Number(elements.previewLength.value) });
  });

  elements.includeThoughts.addEventListener('change', () => {
    chrome.storage.sync.set({ [STORAGE_KEYS.INCLUDE_THOUGHTS]: elements.includeThoughts.checked });
  });
})();
