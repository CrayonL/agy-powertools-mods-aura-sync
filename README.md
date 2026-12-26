# Aura Sync for Powertools (`agy-powertools-mods-aura-sync`)

一款专为 **Antigravity + `agy-powertools`** 打造的伴生插件：无黑框后台自动随 Antigravity 启停，支持 **Powertools 输入框流光与华硕 Aura Sync RGB 设备的双向实时光效同步**，并在左侧栏提供原生风格常驻设置入口。

## 核心特性

- **三种同步方向（向下兼容原有单向模式）**
  - **流光 → 键盘（默认 `ui-to-aura`）**：Agent 工作时键盘实时复刻 `agy-powertools` 的周长旋转流光（`gemini` / `aurora` / `colorful` / `neon` / `accent` / `quota` / `waiting` 审批琥珀色）、转速与淡入淡出节奏；空闲 2 秒后自动归还控制权恢复原灯效，或切换为顶部剩余额度进度条。
  - **奥创 → 输入框（`aura-to-ui`）**：自动归还键盘控制权让奥创自由发光，实时解析奥创当前生效的灯效配置（`LastScript.xml` / `LastProfile.xml` 与 Windows 动态光效回退），将同款色带与动画速率反向同步到 Antigravity 输入框流光边框。
  - **智能双向（`bidirectional`）**：空闲时将奥创/键盘当前灯效同步为 Antigravity 输入框柔和微光；Agent 开始工作后无缝切为正向流光点亮键盘，结束后自动归还。
- **全系华硕 Aura Sync 通用适配**
  - 使用向下兼容的 64 位 `IAuraSdk2` + 可选 `IAuraSdk3` 控制权核验接口；
  - 支持 ROG/TUF 笔记本单键、四区与单区 RGB 键盘、外接 ROG 键盘、鼠标、主板、显卡、内存、机身灯带与 A 面光显矩阵（AniMe Vision / AniMe Matrix），自动排除 Aura 壁纸；
  - 内置失权自动重连与奥创「游戏内光效」关闭告警。
- **常驻入口与美化面板**
  - 左侧栏 `Powertools` 下方常驻 `Aura Sync` 按钮（含实时彩色状态光点），点击即可打开深浅主题自适应的悬浮设置卡片；同时兼容 Antigravity 右侧辅助栏面板。
- **零外部依赖、源码透明编译**
  - 仓库不附带预编译 `.exe`，首次运行或执行 `install.ps1` 时直接调用 Windows 内置 64 位 `.NET Framework` 编译器（`csc.exe`）从开源 `.cs` 文件现场编译。

## 环境要求与华硕前置设置

1. **Windows 10/11 x64**，已安装 **ASUS Armoury Crate / Aura Sync**（运行 `LightingService` 并注册 `AuraSdk_x64.dll`）。
2. 在 **Armoury Crate（奥创中心）** 中确认两项设置：
   - **灯效 & Aura Sync → 同步设备**：勾选需要同步的键盘/设备；
   - **灯效 & Aura Sync → Aura 灯效**：打开 **「游戏内光效」（In-Game Lighting Effects）** 开关（否则 `LightingService` 会拒绝所有 Aura SDK 接管请求）。
3. **Windows 11 动态光效优先级**：若开启了 Windows 动态光效，请在 **Windows 设置 → 个性化 → 动态光效 → 背景光控制** 中将 **ASUS / Armoury Crate** 拖至最上方（或关闭键盘的 Windows 动态光效开关）。

> 说明：仅支持纯白背光的轻薄本，或彻底卸载 `LightingService`、仅安装 G-Helper 的机型无法通过 Aura SDK 接口控制。

## 安装与卸载

### 一键安装（Windows PowerShell）

```powershell
git clone https://github.com/CrayonL/agy-powertools-mods-aura-sync.git
cd agy-powertools-mods-aura-sync
.\install.ps1
```

安装完成后重启一次 Antigravity（或在「插件」页启用），即可在左侧栏看到 **Aura Sync** 按钮。

### 卸载

```powershell
.\uninstall.ps1           # 仅移除插件
.\uninstall.ps1 -PurgeData # 移除插件并清理配置文件
```

## 隐私、安全与运行时范围说明

- **零外网请求**：仅连接本机 `127.0.0.1` Antigravity 本地调试端口（CDP）与本地令牌鉴权的 Sidecar HTTP 服务。
- **零侵入**：绝不修改 `app.asar`、`agy-powertools` 本体文件或 Windows 注册表/系统钥匙串；页面注入严格采用纯 DOM API（无 `innerHTML` / `eval`）与独立 `.ptmod-aura-sync-*` 命名空间。
- **只读来源**：只读访问 `agy-powertools/settings.json` 中的流光样式参数、奥创 `LastProfile.xml` / `LastScript.xml` 与 `HKCU\Software\Microsoft\Lighting`；自身配置隔离存放于 `~/.gemini/antigravity/plugin_data/agy-powertools-mods-aura-sync/settings.json`。

## 开发与测试

```powershell
node --test test/plugin.test.mjs
```

## License

[MIT](./LICENSE)
