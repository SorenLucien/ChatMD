<div align="center">
  <img src="icons/icon.svg" alt="ChatMD Logo" width="84" height="84" />
  <h1>ChatMD</h1>
  <p><strong>一键将 Gemini 与 ChatGPT 对话导出为本地 Markdown</strong></p>
  <p>保留 LaTeX 公式、代码块、GFM 表格与 Gemini 思考过程，适配 Obsidian / Notion。</p>
  <p>
    <a href="https://sorenlucien.github.io/ChatMD/"><img alt="访问官网" src="https://img.shields.io/badge/%E8%AE%BF%E9%97%AE%E5%AE%98%E7%BD%91-ChatMD-111318?style=for-the-badge" /></a>&nbsp;<a href="https://github.com/SorenLucien/ChatMD/releases/latest/download/ChatMD.zip"><img alt="立即下载 ChatMD.zip" src="https://img.shields.io/badge/%E7%AB%8B%E5%8D%B3%E4%B8%8B%E8%BD%BD-ChatMD.zip-2563EB?style=for-the-badge&logo=github" /></a>
  </p>
  <p>
    <a href="https://github.com/SorenLucien/ChatMD/releases/latest"><img alt="版本" src="https://img.shields.io/github/v/release/SorenLucien/ChatMD?label=version&color=2563EB&style=flat-square" /></a>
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

## 安装与更新

1. 下载 [ChatMD.zip](https://github.com/SorenLucien/ChatMD/releases/latest/download/ChatMD.zip) 并全部解压缩。
2. 打开 `edge://extensions` 或 `chrome://extensions`，启用右上角 **开发人员模式**。
3. 将解压文件夹拖入扩展页（或点「加载解压缩的扩展」）。

> 更新：下载新版覆盖解压至原目录，在扩展页点「刷新」，原有设置自动保留。版本记录见 [Releases](https://github.com/SorenLucien/ChatMD/releases)。

## 核心能力

- **双平台原生融入**：Gemini 沿用 Material 3，ChatGPT 紧邻「分享」呈极简 Ghost 形态，自动跟随深浅色。
- **结构无损**：直取 LaTeX / KaTeX 源码、代码块语言标识、GFM 表格与 Gemini 思考过程。
- **按需筛选**：扫描面板支持关键词搜索、点击定位原文与快捷筛选（全部 / 仅 AI / 仅用户 / 清空），一键保存 `.md` 或复制内容。
- **纯本地零敏感权限**：零框架零外链，本地解析 DOM，不申请 `clipboardRead`。

## 快捷键与弹窗设置

- **快捷键**：`Enter`（文件名框确认导出）· `Esc`（关闭面板 / 中止扫描）· 点击列表项（定位原文）
- **弹窗配置**：支持配置页面导出按钮显隐、扫描选择面板开关、默认选择模式、默认导出形式、消息预览长度及是否包含 Gemini 思考过程。

## 权限、反馈与协议

- 权限仅限 `storage` 及 `gemini.google.com`、`chatgpt.com`；不上传任何对话，详见 [隐私政策](https://sorenlucien.github.io/ChatMD/privacy.html)。
- 问题反馈：[GitHub Issues](https://github.com/SorenLucien/ChatMD/issues) · 开源协议：[MIT](./LICENSE) · [第三方致谢](./THIRD_PARTY_NOTICES.md)
