# 发布与版本流程

版本号由维护者手工决定，禁止自动改版号。维护者规则：

- 小改动：末尾加 1（`1.0.0 → 1.0.1`）
- 稍大改动：中间加 1（`1.0.1 → 1.1.0`）
- 首位是否加 1 也由维护者决定
- 每次更新前必须先得到维护者同意

## 发布前步骤

1. 得到维护者明确同意的版本号和改动范围。
2. 手工修改 `manifest.json` 的 `version`。
3. 在同一提交/改动的 `CHANGELOG.md` 顶部增加对应版本说明。
4. 更新 `README.md`、`PRIVACY.md`（如数据做法变化）和 `STORE_CHECKLIST.md`。
5. 跑测试：

   ```powershell
   $node='C:\Users\Administrator\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
  & $node --test 'tests\scoring.test.mjs' 'tests\domain.test.mjs' 'tests\version.test.mjs' 'tests\i18n.test.mjs' 'tests\rulefile.test.mjs' 'tests\exit-profile.test.mjs'
   ```

6. 检查 JavaScript 语法（PowerShell 示例）：

   ```powershell
  Get-ChildItem background.js, scoring.js, domain.js, rules.js, sidepanel.js, i18n.js, exit-profile.js, content\*.js |
     ForEach-Object { & $node --check $_.FullName }
   ```

7. 构建商店 ZIP，只包含运行所需文件：
   - `manifest.json`
  - `background.js`、`scoring.js`、`domain.js`、`rules.js`、`i18n.js`、`rulefile.js`、`exit-profile.js`
   - `sidepanel.html`、`sidepanel.css`、`sidepanel.js`
   - `content/scanner.js`、`content/webrtc-guard.js`、`content/warning.js`
   - `icons/icon16.png`、`icon32.png`、`icon48.png`、`icon128.png`
   - 不要包含 `tests/`、`scripts/`、`README.md`、`PRIVACY.md`、`CHANGELOG.md`、`RELEASE.md`。
8. 更新 4 张 1280×800 商店截图，至少有一张展示新的安全/隐私双评分、一张展示追踪器清单或警告页。
9. 在 Microsoft Partner Center → Packages 上传 ZIP，检查包版本显示正确。
10. 更新 Store listing 描述、隐私说明和截图；在最终点击 Publish 前再次核对维护者同意的版本号。
