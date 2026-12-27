# Edge Add-ons Partner Center 提交填写稿

- 扩展：安全上网（Safe Web Guard）
- 版本：`0.6.3`
- 上传包：`safe-web-guard-0.6.3-store.zip`
- 商店：Microsoft Edge Add-ons
- 注意：字段名称以上传当天 Partner Center 页面实际显示为准；隐私相关回答必须与 `PRIVACY.md` 和实际代码保持一致。

## 1. 基本信息

- **Name / 名称**：`安全上网`
- **Short description / 简短描述**：
  `本地检查网页表单、外部资源、跟踪脚本与网络环境，给出绿/黄/红/紫四级风险提示；默认不上传网页内容。`
- **Long description / 详细描述（中文）**：

  安全上网是一个默认纯本地运行的浏览器风险提示扩展。它帮助你在当前网页快速查看几类常见隐私与安全特征：

  - 当前网页是否要求填写邮箱、手机号、验证码或密码（只检查字段结构，不读取输入内容）。
  - 表单是否会提交到其他网站，HTTPS 页面是否加载不加密资源。
  - 页面加载了哪些外部域名、常见统计/广告脚本，以及网络请求数量。
  - 当前网站是否经过代理、WebRTC 是否可能绕过代理暴露真实 IP。
  - 可输入网址做域名预检：本地规则检查，或在你主动开启后查询公开注册信息、公开安全记录和证书，并探测 HTTPS 首页。

  插件用绿（低）/ 黄（中）/ 红（高）/ 紫（严重）四级显示结果，并提供分项风险、没发现的问题、详细建议和免责声明。

  默认只在本机分析，不上传网页内容、不读取输入框内容、不读取密码或键盘输入，也没有账号、广告或遥测。首次使用点击“同意并开启扫描”后才会申请网页权限；可随时在侧边栏清除授权与本地数据。

  说明：这是风险提示工具，不是杀毒软件，也不是网站安全认证；结果可能存在误报或漏报。

- **Long description (English)**:

  Safe Web Guard is a privacy-first, local-first browser extension for Edge and Chromium (Manifest V3). It helps you review common privacy and security signals on the page you are visiting:

  - Form fields for email, phone, verification codes and passwords (structure only; input values are never read).
  - External form targets, mixed content, third-party domains and known tracker/ad scripts.
  - Proxy/VPN-related WebRTC IP exposure and basic network quality checks.
  - Optional URL pre-check using local rules, and — only when explicitly enabled — public registration, public security record, certificate and HTTPS homepage checks.

  Results use a four-level green/yellow/red/purple scale with a five-part breakdown, positive signals, plain-language advice and a detailed disclaimer. By default nothing is uploaded to the developer, and there is no account, advertising or telemetry. Web permissions are requested only after clicking the consent button; local data can be cleared at any time. This extension is a risk hint tool, not antivirus software or a security certification; false positives and false negatives are possible.

- **Category / 分类**：Privacy & security（隐私与安全）
- **Languages / 语言**：Chinese (Simplified), English
- **Pricing / 定价**：Free
- **Age rating / 年龄分级**：适合所有年龄 / 3+；无成人内容、无用户生成内容、无社交功能
- **Privacy policy URL**：`https://github.com/Xenoir-Evan/safe-web-guard/blob/main/PRIVACY.md`
- **Support URL**：`https://github.com/Xenoir-Evan/safe-web-guard/issues`
- **Website / 可选官网**：`https://github.com/Xenoir-Evan/safe-web-guard`
- **Publisher / 发布者**：按你的 Partner Center 账号信息填写

## 2. 权限说明（Permissions justification）

- `storage`：保存本机设置、最近 20 条检查摘要、网络环境报告、预检缓存（最多 30 个域名、24 小时）和本地黑名单。
- `sidePanel`：显示扩展侧边栏界面。
- `activeTab`：用户点击扩展图标时读取当前标签页。
- `scripting`：在用户同意并授权后，注入只读页面扫描脚本和 WebRTC 防护脚本。
- `declarativeNetRequest`：仅用于默认关闭的已知追踪/广告域名拦截，以及可关闭的 GPC 请求头；规则都在本机生成，不使用远程规则。
- 可选 `tabs`：显示当前标签页地址、标题，以及“尝试打开 HTTPS 版本”按钮。
- 可选 `webRequest`：只记录页面请求的域名与次数，不读取请求/响应正文。
- 可选 `http://*/*`、`https://*/*`：用户点击“同意并开启扫描”后才申请；用于读取当前网页结构、观察域名请求和做本机 WebRTC 检查。不扫描 `edge://`、`chrome://` 或扩展内部页面。

## 3. 隐私 practices 表单建议口径

按页面实际字段选择最接近项；核心事实如下：

- **是否向开发者或第三方出售数据**：否（No）。
- **是否用于广告、画像、信贷或与核心功能无关的用途**：否（No）。
- **是否创建账号、记录键盘、读取输入框值、密码、Cookie 或剪贴板**：否（No）。
- **本机保存的数据**：
  - 设置、白名单、分流域名、本地黑名单；
  - 最近 20 条网页检查摘要（含 URL、标题、域名、分数、等级、时间、最多 3 条发现摘要）；
  - 网络环境报告（出口 IP、地区、WARP 标记、延迟、抖动、失败次数、WebRTC 候选 IP、测速结果）；
  - 网址预检缓存（主域名、预检结果、时间，24 小时，最多 30 个域名）。
- **会向第三方发起的网络请求**：
  - 点击“检测网络 / VPN”：`https://www.cloudflare.com/cdn-cgi/trace` 和 STUN `stun.l.google.com:19302`；
  - 点击“测速”：`https://speed.cloudflare.com/__down`（约 2 MB）和 `/__up`（约 512 KB）；
  - 主动开启“在线补充查询”后：`rdap.org`、`urlscan.io`、`crt.sh`（仅发送主域名）和 `https://<主域名>/` 首页 HTTPS 探测；
  - 默认开启的 GPC：向 HTTP/HTTPS 请求添加 `Sec-GPC: 1` 请求头，网站可能忽略。
- **数据传输**：上述外部请求使用 HTTPS；开发者没有自建服务器，无法访问你本机的扫描记录。
- **数据删除**：侧边栏“清除授权与本地数据”可清空本机存储；卸载扩展由浏览器删除本机存储；预检缓存另有“清空预查询缓存”按钮。

不要把回答写成“绝对不联网”：默认本地模式不联网，但手动检测网络、测速和开启在线补充查询会访问第三方服务；按页面字段如实披露。

## 4. 审核/testing notes（认证说明）

建议粘贴：

> 本扩展是默认本地运行的网页风险提示工具。不要求账号或登录；不包含远程代码，不使用 eval，不读取输入框已输入内容、密码、键盘输入或 Cookie。
>
> 测试步骤：
> 1. 在 Edge 加载 `manifest.json`（版本 0.6.3）。
> 2. 点击工具栏“安全上网”图标，侧边栏会先显示权限说明；点击“同意并开启扫描”，批准可选权限。
> 3. 打开任意 HTTPS 网页，查看“当前网页”检查结果、分项风险、没发现的问题和风险详情。
> 4. 切到“网址预检”，输入 `example.com` 测试本地规则；开启设置里的“在线补充查询”后会查询公开注册信息、公开安全记录和证书，并探测 `https://example.com/`，只发送主域名。
> 5. 设置中可测试“检测网络 / VPN”和“测速”；测速约消耗 2–3 MB 流量。
> 6. “拦截已知跟踪和广告脚本”默认关闭；GPC 请求头默认开启；白名单站点会自动允许加载。
>
> 默认关闭在线补充查询时，不会请求 rdap.org、urlscan.io 或 crt.sh。扩展没有账号、广告、遥测或自建数据服务器。结果只是风险提示，不是安全认证。详见隐私政策。

## 5. 商店素材

目录：`store-assets/`

- 截图（1280×800）：
  - `screenshots/01-current-scan.png`
  - `screenshots/02-url-precheck.png`
  - `screenshots/03-settings.png`
  - `screenshots/04-disclaimer.png`
- 商店图标：`icon-300.png`（300×300）
- 图标提示词：`ICON_PROMPT.md`
- 说明：截图为真实侧边栏 HTML/CSS 界面配合演示数据合成，示例域名 `shop.example.com`、`example.com` 为演示数据。

## 6. Edge 扩展登录问题（截图排查）

截图里的网址是：

`https://microsoftedge.microsoft.com/addons/Microsoft-Edge-Extensions-Home`

这是 Edge 扩展商店首页，不是发布后台。发布插件请直接用：

`https://partner.microsoft.com/dashboard/microsoftedge/overview`

控制台里 `microsoftedge.microsoft.com:194` 的 CSP `inline script` 报错和 `UHF: URL telemetry redaction...` 是网页自身的报错，不是本扩展造成的；本扩展没有修改该网站的 CSP 或脚本。仍可按下面顺序排除：

1. 直接打开 Partner Center 地址，用 Microsoft 账号登录；不要在商店首页里找发布入口。
2. 用 Edge 的 **InPrivate 窗口**或一个干净的 Edge 配置登录 Partner Center，先不加载扩展；登录成功后再回正常窗口/uploads。
3. 关闭可能拦截脚本/弹窗的扩展（包括广告拦截器、脚本拦截器），清掉 `microsoftedge.microsoft.com`、`login.live.com`、`login.microsoftonline.com` 的站点数据后重试。
4. 允许登录相关站点使用 Cookie / 第三方 Cookie；检查是否开启了严格跟踪防护。
5. 换网络（直连/其他节点）或改用 Chrome 登录 Partner Center 上传；如果控制台仍报同样 CSP，基本是微软页面/缓存问题，不是扩展问题。
6. 登录 Partner Center 后按页面完成开发者注册/身份信息，再选择创建 Edge 扩展提交。

## 7. 发布范围提醒

**只提交“安全上网”扩展。** 不要把 `google-risk-monitor/` 的“自动养号器”打包进去：自动访问、模拟养号可能违反 Google 服务条款，也可能不符合 Edge 商店对自动化/误导行为的要求。
