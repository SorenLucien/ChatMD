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
    version: document.getElementById('chatmd-version'),
    hideExportBtn: document.getElementById('chatmd-hide-export-btn'),
    forceScanPanel: document.getElementById('chatmd-force-scan-panel'),
    defaultSelection: document.getElementById('chatmd-default-selection'),
    defaultExportMode: document.getElementById('chatmd-default-export-mode'),
    previewLength: document.getElementById('chatmd-preview-length'),
    includeThoughts: document.getElementById('chatmd-include-thoughts')
  };

  const manifestVersion = chrome.runtime?.getManifest?.()?.version;
  if (elements.version && manifestVersion) {
    elements.version.textContent = `v${manifestVersion}`;
  }

  function applySettingsToUI(settings) {
    elements.hideExportBtn.checked = Boolean(settings[STORAGE_KEYS.HIDE_EXPORT_BTN]);
    elements.forceScanPanel.checked = Boolean(settings[STORAGE_KEYS.FORCE_SCAN_PANEL]);
    elements.defaultSelection.value = settings[STORAGE_KEYS.DEFAULT_SELECTION];
    elements.defaultExportMode.value = settings[STORAGE_KEYS.DEFAULT_EXPORT_MODE];
    elements.previewLength.value = String(settings[STORAGE_KEYS.PREVIEW_LENGTH]);
    elements.includeThoughts.checked = Boolean(settings[STORAGE_KEYS.INCLUDE_THOUGHTS]);
  }

  function saveSetting(partial) {
    chrome.storage.sync.set(partial, () => {
      if (chrome.runtime?.lastError) {
        console.warn('[ChatMD] Failed to save popup setting:', chrome.runtime.lastError.message);
      }
    });
  }

  chrome.storage.sync.get(DEFAULT_SETTINGS, result => {
    if (chrome.runtime?.lastError) {
      console.warn('[ChatMD] Failed to load popup settings:', chrome.runtime.lastError.message);
      applySettingsToUI(DEFAULT_SETTINGS);
      return;
    }
    const settings = { ...DEFAULT_SETTINGS, ...(result || {}) };
    applySettingsToUI(settings);
  });

  elements.hideExportBtn.addEventListener('change', () => {
    saveSetting({ [STORAGE_KEYS.HIDE_EXPORT_BTN]: elements.hideExportBtn.checked });
  });

  elements.forceScanPanel.addEventListener('change', () => {
    saveSetting({ [STORAGE_KEYS.FORCE_SCAN_PANEL]: elements.forceScanPanel.checked });
  });

  elements.defaultSelection.addEventListener('change', () => {
    saveSetting({ [STORAGE_KEYS.DEFAULT_SELECTION]: elements.defaultSelection.value });
  });

  elements.defaultExportMode.addEventListener('change', () => {
    saveSetting({ [STORAGE_KEYS.DEFAULT_EXPORT_MODE]: elements.defaultExportMode.value });
  });

  elements.previewLength.addEventListener('change', () => {
    saveSetting({ [STORAGE_KEYS.PREVIEW_LENGTH]: Number(elements.previewLength.value) });
  });

  elements.includeThoughts.addEventListener('change', () => {
    saveSetting({ [STORAGE_KEYS.INCLUDE_THOUGHTS]: elements.includeThoughts.checked });
  });
})();
