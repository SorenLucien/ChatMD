<div align="center">
  <img src="icons/icon.svg" alt="ChatMD Logo" width="84" height="84" />
  <h1>ChatMD</h1>
  <p><strong>一键把 Gemini 和 ChatGPT 对话，变成清爽的 Markdown 笔记</strong></p>
  <p>完整保留 LaTeX 公式与代码块，直接存入 Obsidian、Notion 或本地笔记。</p>
  <p>
    <a href="https://sorenlucien.github.io/ChatMD/"><img alt="访问官网" src="https://img.shields.io/badge/%E8%AE%BF%E9%97%AE%E5%AE%98%E7%BD%91-ChatMD-111318?style=for-the-badge" /></a>&nbsp;<a href="https://github.com/SorenLucien/ChatMD/releases/latest/download/ChatMD.zip"><img alt="立即下载 ChatMD.zip" src="https://img.shields.io/badge/%E7%AB%8B%E5%8D%B3%E4%B8%8B%E8%BD%BD-ChatMD.zip-2563EB?style=for-the-badge&logo=github" /></a>
  </p>
  <p>
    <a href="https://github.com/SorenLucien/ChatMD/releases/latest"><img alt="Version" src="https://img.shields.io/github/v/release/SorenLucien/ChatMD?label=version&color=2563EB&style=flat-square" /></a>
    <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-111318?style=flat-square" />
    <img alt="Vanilla JS" src="https://img.shields.io/badge/Vanilla-JS-16A34A?style=flat-square" />
    <img alt="MIT License" src="https://img.shields.io/badge/license-MIT-64748B?style=flat-square" />
  </p>
</div>

---

## 界面预览

| Gemini（Material 3） | ChatGPT（极简顶栏） |
| :---: | :---: |
| ![Gemini 界面预览](docs/assets/preview-gemini.png) | ![ChatGPT 界面预览](docs/assets/preview-chatgpt.png) |

---

## 3 步安装

1. **下载解压**：点击直接下载 [ChatMD.zip](https://github.com/SorenLucien/ChatMD/releases/latest/download/ChatMD.zip)（或访问 [Releases](https://github.com/SorenLucien/ChatMD/releases)），右键「全部解压缩」。
2. **开启开发者模式**：浏览器打开 `edge://extensions`（Edge）或 `chrome://extensions`（Chrome），打开右上角 **开发人员模式**。
3. **拖入即用**：将解压后的文件夹直接拖进扩展页（或点「加载解压缩的扩展」选中该文件夹）。

> **更新**：下载新版 [ChatMD.zip](https://github.com/SorenLucien/ChatMD/releases/latest/download/ChatMD.zip) 覆盖解压到原目录，在扩展页点「刷新」即可。

---

## 核心特性

- **双平台原生融入**：Gemini 沿用 Material 3，ChatGPT 紧邻「分享」呈极简 Ghost 形态，自动跟随深浅色。
- **公式与代码不走样**：直接提取 LaTeX / KaTeX 源码、代码块语言、GFM 表格与 Gemini 思考过程。
- **按需勾选，保存或复制**：支持关键词搜索、点击定位原文、快捷预设筛选，保存 `.md` 或一键复制。
- **纯原生离线，零敏感权限**：零框架零外链，本地解析 DOM，不申请 `clipboardRead` 剪贴板读取权限。

---

## 快捷键与设置

- **快捷键**：`Enter`（文件名框内确认导出）· `Esc`（关闭面板 / 中止扫描）· 点击列表项（定位原文）
- **弹窗设置**：支持隐藏页面按钮、开关扫描面板、预设默认筛选（全部 / 仅 AI / 仅用户 / 上次选择）、默认导出方式（保存 `.md` / 复制）、预览字数（80 / 120 / 200）及是否包含 Gemini 思考过程。

---

## 权限、隐私与协议

- 仅申请 `storage`（本地保存偏好）与 `gemini.google.com` / `chatgpt.com` 两个站点权限，不上传任何对话。详见 [隐私政策](https://sorenlucien.github.io/ChatMD/privacy.html)。
- 基于 [MIT License](./LICENSE) 开源，第三方致谢见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
