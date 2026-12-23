<div align="center">
  <img src="icons/icon.svg" alt="ChatMD Logo" width="88" height="88" />
  <h1>ChatMD</h1>
  <p><strong>将 Gemini 与 ChatGPT 网页版对话一键导出为高质量 Markdown 的轻量浏览器扩展</strong></p>
  <p>
    <a href="https://emrysien.github.io/ChatMD/">
      <img alt="Official Website" src="https://img.shields.io/badge/访问官网-ChatMD_Home-0F172A?style=for-the-badge" />
    </a>
    <a href="https://github.com/Emrysien/ChatMD/releases/latest">
      <img alt="Download Latest Release" src="https://img.shields.io/badge/立即下载_最新版-ChatMD_Release-2563EB?style=for-the-badge&logo=github" />
    </a>
  </p>
  <p>
    <img alt="Version" src="https://img.shields.io/badge/version-1.0.0-2563EB?style=flat-square" />
    <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-0F172A?style=flat-square" />
    <img alt="Zero Build" src="https://img.shields.io/badge/architecture-Vanilla%20JS-16A34A?style=flat-square" />
    <img alt="License" src="https://img.shields.io/badge/license-MIT-64748B?style=flat-square" />
  </p>
</div>

---

## 3 步极速安装（无需任何命令行）

> 👉 **[点击前往 Releases 下载最新安装包 (`ChatMD-v*.zip`)](https://github.com/Emrysien/ChatMD/releases/latest)**

1. **下载并解压**：打开 [最新 Release 页面](https://github.com/Emrysien/ChatMD/releases/latest)，下载 `ChatMD-v*.zip` 并解压成一个文件夹。
2. **开启开发者模式**：在浏览器地址栏打开 `edge://extensions`（Edge）或 `chrome://extensions`（Chrome），打开右上角 **开发人员模式** 开关。
3. **拖入即安装**：**直接将解压后的文件夹拖进该浏览器页面**（或点击「加载解压缩的扩展」选中该文件夹）即可完成安装，无需克隆仓库或任何命令行操作。

> **更新方法**：下载新版压缩包覆盖解压到原文件夹，在浏览器扩展页点一下「刷新」即可。

---

## 核心亮点

- **双平台原生 UI 适配**：不塞突兀的第三方悬浮窗——在 **Gemini** 融入顶部导航栏（Google Material 3 胶囊与蓝灰层级），在 **ChatGPT** 紧邻原生「分享」按钮呈现极简 Ghost 形态，自动跟随页面浅色 / 深色主题。
- **零剪贴板读取权限**：双端均采用 **DOM + Turndown** 直接解析，彻底告别模拟点击复制按钮，不覆盖剪贴板、无需 `clipboardRead` 敏感权限。
- **完整保留 LaTeX 与代码块**：精准还原 Gemini `data-math` 与 ChatGPT KaTeX（`annotation[encoding="application/x-tex"]`）行内 / 块级公式，自动识别围栏代码块语言并过滤界面按钮杂音，支持 GFM 表格与 Gemini 思考过程折叠块。
- **纯原生零构建 & 本地离线**：零框架、零打包器、零外部网络请求，全部处理均在浏览器本地完成；内置扫描选择面板，支持关键词搜索、单条跳转定位、快捷预设筛选与 SPA 切对话自动清理缓存。

---

## 界面预览

| Gemini（Google Material 3 风格） | ChatGPT（OpenAI 极简风格） |
| :---: | :---: |
| ![Gemini 界面预览](docs/assets/preview-gemini.png) | ![ChatGPT 界面预览](docs/assets/preview-chatgpt.png) |

---

## 操作、快捷键与配置说明

### 页面内操作与快捷键
- **点击顶栏「导出 / Export」**：打开（或关闭）当前平台风格的扫描选择面板。
- **`Enter`**（在文件名输入框内）：直接确认并触发导出。
- **`Esc`**：快速关闭扫描选择面板（并中止正在进行的滚动扫描）。
- **点击列表中的任意消息**：页面平滑滚动并定位到对应消息位置，方便核对上下文。
- **快捷筛选**：支持一键切换 `全部`、`仅 AI`、`仅用户`、`清空`，或通过自定义复选框精准勾选。

### 扩展弹窗配置（点击工具栏 ChatMD 图标）
| 配置项 | 说明 | 默认值 |
| :--- | :--- | :--- |
| 隐藏页面导出按钮 | 临时隐藏网页顶栏注入的导出按钮 | 关闭 |
| 导出前显示扫描选择面板 | 关闭后点击顶栏按钮将按默认配置直接一键导出 | 开启 |
| 默认选择模式 | `全部` / `仅 AI` / `仅用户` / `全不选` / `上次选择` | 全部 |
| 默认导出形式 | `保存 .md` 文件或直接 `复制内容` 到剪贴板 | 保存 .md |
| 消息预览长度 | 扫描面板单条消息摘要字数（`80` / `120` / `200` 字） | 120 字 |
| Gemini 包含思考过程 | 导出 Gemini 回复时以 `<details>` 折叠块保留思考过程 | 关闭 |

---

## 权限与隐私

ChatMD 坚持最小权限原则，所有解析与导出均在本地浏览器完成，不收集或上传任何对话数据：

- `storage`：仅用于保存你在扩展弹窗中的偏好设置与上次筛选预设。
- `host_permissions`：仅作用于 `https://gemini.google.com/*` 与 `https://chatgpt.com/*`。

---

## 开源协议与致谢

本项目基于 [MIT License](./LICENSE) 开源。第三方组件与上游致谢详见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
