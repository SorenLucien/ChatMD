<div align="center">
  <img src="icons/icon.svg" alt="ChatMD Logo" width="80" height="80" />
  <h1>ChatMD</h1>
  <p><strong>一键把 Gemini 和 ChatGPT 对话，变成清爽的 Markdown 笔记</strong></p>
  <p>完整保留 LaTeX 公式与代码块，直接存入 Obsidian、Notion 或本地笔记。</p>
  <p>
    <a href="https://emrysien.github.io/ChatMD/"><strong>官网</strong></a>
    &nbsp;·&nbsp;
    <a href="https://github.com/Emrysien/ChatMD/releases/latest/download/ChatMD.zip"><strong>直接下载 ChatMD.zip</strong></a>
    &nbsp;·&nbsp;
    <a href="https://github.com/Emrysien/ChatMD/releases">Releases</a>
    &nbsp;·&nbsp;
    <a href="https://emrysien.github.io/ChatMD/privacy.html">隐私政策</a>
  </p>
  <p>
    <a href="https://github.com/Emrysien/ChatMD/releases/latest">
      <img alt="Latest Release" src="https://img.shields.io/github/v/release/Emrysien/ChatMD?color=2563EB&style=flat-square" />
    </a>
    <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-111318?style=flat-square" />
    <img alt="License MIT" src="https://img.shields.io/badge/License-MIT-64748B?style=flat-square" />
  </p>
</div>

---

## 界面预览

| Gemini（Material 3 原生外观） | ChatGPT（极简顶栏外观） |
| :---: | :---: |
| ![Gemini 界面预览](docs/assets/preview-gemini.png) | ![ChatGPT 界面预览](docs/assets/preview-chatgpt.png) |

---

## 3 步安装

1. **下载并解压**：点击直接下载 [ChatMD.zip](https://github.com/Emrysien/ChatMD/releases/latest/download/ChatMD.zip)（或前往 [Releases](https://github.com/Emrysien/ChatMD/releases/latest)），右键「全部解压缩」得到一个文件夹。
2. **开启开发人员模式**：在地址栏打开 `edge://extensions`（Edge）或 `chrome://extensions`（Chrome），打开右上角 **开发人员模式** 开关。
3. **拖入即安装**：直接将解压后的文件夹拖进扩展管理页面（或点击「加载解压缩的扩展」选中该文件夹）即可完成。

> **更新方式**：下载新版 [ChatMD.zip](https://github.com/Emrysien/ChatMD/releases/latest/download/ChatMD.zip) 覆盖解压到原文件夹，在扩展管理页点击「刷新」即可保留原有设置。

---

## 核心特性

- **融入原站界面**：Gemini 沿用 Material 3 浅蓝灰与胶囊芯片，ChatGPT 紧邻原生「分享」按钮呈现透明 Ghost 形态，自动跟随页面深浅色切换。
- **公式与代码不走样**：直接提取页面 LaTeX / KaTeX 源码还原行内与块级公式，自动保留围栏代码块语言并清理界面按钮杂音，支持 GFM 表格与 Gemini 思考过程折叠块。
- **按需勾选，保存或复制**：内置扫描选择面板，支持关键词搜索、点击定位原文与快捷筛选（全部 / 仅 AI / 仅用户 / 清空 / 上次选择），支持自定义文件名导出 `.md` 或一键复制。
- **纯原生离线，零敏感权限**：零构建框架、零外部请求，全流程本地 DOM 解析，不申请 `clipboardRead` 权限，SPA 切换对话自动重置旧缓存。

---

## 操作与配置

### 页面快捷键
- **点击顶栏「导出 / Export」**：展开或收起扫描选择面板
- **`Enter`**（文件名输入框内）：直接确认导出
- **`Esc`**：关闭面板并中止正在进行的滚动扫描
- **点击列表中的任意消息**：页面平滑滚动并定位至原文

### 弹窗偏好设置
| 配置项 | 说明 | 默认值 |
| :--- | :--- | :--- |
| 隐藏页面导出按钮 | 临时隐藏网页顶栏的导出按钮 | 关闭 |
| 导出前显示扫描选择面板 | 关闭后点击顶栏按钮直接按默认配置一键导出 | 开启 |
| 默认选择模式 | `全部` / `仅 AI` / `仅用户` / `全不选` / `上次选择` | 全部 |
| 默认导出形式 | `保存 .md` 或 `复制内容` | 保存 .md |
| 消息预览长度 | 面板摘要截断长度（`80` / `120` / `200` 字） | 120 字 |
| Gemini 包含思考过程 | 以 `<details>` 折叠块保留 Gemini 思考过程 | 关闭 |

---

## 权限与隐私

ChatMD 100% 在本地浏览器运行，不收集、不存储也不上传任何对话数据，详见 [隐私政策](https://emrysien.github.io/ChatMD/privacy.html)：

- `storage`：仅保存你的扩展弹窗偏好与上次筛选预设。
- `host_permissions`：仅作用于 `https://gemini.google.com/*` 与 `https://chatgpt.com/*`。

---

## 开源协议与致谢

基于 [MIT License](./LICENSE) 开源。第三方库与上游致谢详见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
