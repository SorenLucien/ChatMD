# Third-Party & Upstream Notices

ChatMD is released under the MIT License (see [LICENSE](./LICENSE)).
This project includes or derives inspiration from the following open-source works:

---

## 1. Turndown (`src/lib/turndown.js`)

- **Project**: [mixmark-io/turndown](https://github.com/mixmark-io/turndown)
- **License**: MIT License
- **Copyright**: Copyright (c) 2017 Dom Christie

---

## 2. Upstream Lineage (`gemini-chat-exporter`)

- **Project**: [amazingpaddy/gemini-chat-exporter](https://github.com/amazingpaddy/gemini-chat-exporter)
- **License**: Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0)
- **Modification Notice** (per Apache License 2.0 Section 4(b)):
  ChatMD substantially refactored and rewrote the extension architecture, including a new unified `ChatMDCommon` core, dual-platform Material 3 / OpenAI native UI themes, top-bar DOM integration, a complete rewrite of `src/content_scripts/chatgpt.js` (replacing clipboard simulation with direct DOM + Turndown + KaTeX parsing and removing `clipboardRead`), SPA route handling, custom vector icons, and refreshed popup settings.
