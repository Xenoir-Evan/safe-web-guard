# 插件市场上架前检查清单

目标：Microsoft Edge Add-ons（Chromium/Edge Manifest V3）。Chrome Web Store 也可使用同一包，但需按 Chrome 的隐私表单重新填写。

## 1. 发布包

- 包内根目录必须直接有 `manifest.json`，不能再套一层文件夹。
- 生成命令见仓库根目录的打包流程；交付包名：`safe-web-guard-0.6.1-store.zip`。
- 包内不包含 `.git`、`.tmp`、本地测试文件、历史 zip、个人配置或任何密钥。
- 确认 `manifest.json` 的 `version` 为 `0.6.1`，名称和描述与实际功能一致。

## 2. 隐私与权限披露

- 隐私政策 URL：`https://github.com/Xenoir-Evan/safe-web-guard/blob/main/PRIVACY.md`
- 无需账号；不收集、不出售用户个人数据；无自建服务器。
- 权限说明：
  - `storage`：本机设置、历史摘要、环境报告、预检缓存。
  - `sidePanel`：显示侧边栏。
  - `activeTab`：用户点击扩展时读取当前标签页。
  - `scripting`：在授权后注入扫描/WebRTC 防护/链接提示脚本。
  - `declarativeNetRequest`：可选跟踪域名拦截和 GPC 请求头。
  - 可选 `tabs`、`webRequest`、`http://*/*`、`https://*/*`：首次点击“同意并开启扫描”时再进行权限申请，用于读取当前网页结构和请求域名；不读取请求正文。
- 商店隐私表单应如实写明：
  - 本机保存最近检查摘要（含 URL/标题/域名/分数/时间）、环境报告、设置、预检缓存；
  - 手动触发网络检测时会访问 `cloudflare.com`、`speed.cloudflare.com`、`stun.l.google.com`；
  - 开启在线补充查询后会将主域名发送给 `rdap.org`、`urlscan.io`、`crt.sh` 并访问 HTTPS 首页；
  - 默认开启 GPC 请求头；不收集遥测、不出售数据。
- 确认隐私政策中“不读取输入框内容/密码/键盘输入/Cookie”和实际代码一致。

## 3. 功能与文案

- 名称：安全上网（Safe Web Guard）。
- 分类建议：Privacy & security（隐私与安全）。
- 简介避免“100% 安全”“杀毒软件”“安全认证”等夸大表述；使用“本地风险提示/辅助检查”。
- 免责声明已在侧边栏、README、PRIVACY.md 中提供。
- 页面文案使用简体中文；英文商店页面可补充英文描述，但不要作出功能之外的安全承诺。
- 不包含自动养号、自动登录或绕过验证码等与风险扫描无关的功能（这些不在本仓库发布范围）。

## 4. 打包前技术验证

- [ ] `node --check` 通过：background、domain、scoring、sidepanel、content scripts。
- [ ] `manifest.json` 可被 JSON 解析，version 正确。
- [ ] headless Edge 加载扩展后 service worker 能启动，无未捕获异常。
- [ ] 当前网页扫描、网址预检、网络检测、测速、链接悬停、WebRTC 防护、开关设置各跑一遍。
- [ ] 默认关闭在线补充查询时，不产生外部 RDAP/URLScan/crt.sh 请求。
- [ ] 开启“拦截已知跟踪和广告脚本”后，白名单站点能恢复加载；关闭开关后规则被移除。
- [ ] `git status` 干净；提交中不包含 `.tmp`、zip、密钥、本地路径或个人资料。
- [ ] 本地提交已推送到 `https://github.com/Xenoir-Evan/safe-web-guard`（注意 Git 凭据必须是 Xenoir-Evan 账号）。

## 5. 商店素材（提交前补）

- 至少 1 张截图（建议 1280×800 或商店要求尺寸）：
  1. 当前网页扫描结果（含风险分、五维评分、正面信号）；
  2. 网址预检结果；
  3. 设置/免责声明页面。
- 商店图标：16/32/48/128 已在 `icons/`；另需准备商店 300×300 图标（可用 128 放大或重绘）。
- 商店描述中写清：默认本地规则、可选在线查询、无账号/遥测。
- 支持链接：GitHub Issues `https://github.com/Xenoir-Evan/safe-web-guard/issues`；隐私政策使用上面的 GitHub 链接。

## 6. 认证说明可写的一段话

> 本扩展的核心功能是在本机分析当前网页结构和网络环境，不上传页面内容、不读取输入框内容或密码。主机权限使用可选权限，只有用户点击“同意并开启扫描”后才申请。在线补充查询默认关闭，开启后也只发送主域名，不发送完整 URL 路径、查询参数或用户输入。扩展不包含远程代码，不使用 eval，也没有自建数据服务器。

## 7. 注意

- **不要将 `google-risk-monitor/` 的自动养号功能打包进商店发布物**：自动访问、模拟养号可能违反 Google 服务条款，也可能不符合商店对误导/自动化行为的要求。
- 商店收录和审核标准会变化，以上传时 Edge Partner Center 的当前要求为准。
