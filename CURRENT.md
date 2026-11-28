# 教大校园活动日程助手交接

## 当前版本与打开方式

v5 网页测试版，待用户验收。默认演示时间是香港时间 2026 年 11 月 24 日 20:30。可双击本地 [index.html](交付/campus-event-planner/index.html)，或在首次部署完成后打开 [Pages 在线演示](https://lxl04113-source.github.io/campus-event-planner/)。

## 2026-11-28 小组汇报 v3 待用户验收

16 页可编辑 PPT，四位讲者分别负责第 1–5 页（3:45）、第 6–10 页（4:00）、第 11–14 页（3:30）及第 15–16 页（3:45）。总排时 15:00。第 15 页为现场操作（3:35），第 16 页致谢（0:10）。四处姓名留空，每页的备注与逐字稿一致。

- [汇报 PPTX](交付/小组汇报/教大校园活动日程助手_小组汇报_v3.pptx)
- [逐字稿 Word](交付/小组汇报/教大校园活动日程助手_小组汇报逐字稿_v3.docx) · [逐字稿 Markdown](交付/小组汇报/教大校园活动日程助手_小组汇报逐字稿_v3.md)
- [课程指引对照](工作稿/小组汇报/指引对照.md) · [原逐页设计及 Gemini 审阅记录](工作稿/小组汇报/逐页设计.md) · [现场版逐页渲染](.work/screenshots/小组汇报_v3_现场演示)
- [v2 三件交付文件](交付/小组汇报/archive/v2) · [v2 逐页设计](工作稿/小组汇报/archive/逐页设计_v2.md) · [v1 简洁版归档](交付/小组汇报/archive/v1_简洁版)

### 现场演示准备

讲者 4 在 Edge InPrivate 窗口打开第 15 页上的网址，在「设置 → 本地邮件」下载 `seminar-demo.eml`。保持固定演示时间，载入示例课表，勾选「测试模式（手动校对）」后导入邮件，核对活动和报名日期并确认加入日程。点「去报名」切至占位页，再切回助手点「是」，演示从「待处理」到「已安排」。[现场演示二维码](交付/小组汇报/现场演示二维码.png)

离线备份在本机 `交付/小组汇报/现场演示离线备份.zip`，解压后双击 `index.html`，导入解压目录的 `demo/seminar-demo.eml`。合成样例也可在项目中取得。[讲座演示邮件](交付/campus-event-planner/demo/seminar-demo.eml)

## 2026-11-27 交互小修

- 电脑左栏点活动标题会跳到对应日期并高亮日历项目。系列活动定位到列表所显示的场次。只有截止日期的申请完成后，可从左栏打开记录。
- 确认报名或申请完成后，日历、当天列表和活动详情隐藏截止提醒。改回未完成时恢复提醒。
- 月历和手机周条用蓝底白字标出有课的日期。电脑左右两栏各自滚动，时间轴填满右栏剩余高度。
- 报名或申请完成后，项目在列表内显示对应状态。
- 活动详情保留摘要、可查看的邮件图片和原邮件链接。按 Gemini 审稿移除详情的时间轴、无法判断的冲突提示、缺图占位、空的全天栏和设置中不可操作的适配器说明。
- 课程详情保留上课时间、重复周期和地点，移除小时间轴。

## 本地邮件导入

在「设置 → 本地邮件」选择一封不超过 5 MB 的 `.eml`。默认先筛普通通知，时间明确的活动、作业截止和申请截止自动加入。日程集中显示简体短标题、活动时段、截止、报名或申请状态和邮件提供的相关链接。遇到不能可靠判定的资料时，导入窗口会提示结果。勾选「测试模式（手动校对）」可逐封核对和调整，刷新后回到自动模式。

PostalMime 4.2.1 与 OpenCC-js 1.0.5 随网页离线加载。标题使用简体转换与本地规则，英文生词回退为活动类型短标题。只保存日程字段及去重和匹配所需的哈希，原始邮件、正文和附件在本机读取。自动更新仅处理同一发件人、明确引用、时间更新且唯一匹配的现有日程。实际日期按当前演示时钟或设备时钟验证。

## 回归测试

在项目根目录运行以下命令。

```powershell
node '交付/campus-event-planner/tests/run-tests.js'
node --test '交付/campus-event-planner/tests/local-mail.test.js'
node .work/edge-check.js
python -X utf8 -B .work/generate-mail-html.py --check
```

既有单元测试 38 项、邮件单元测试 12 项、Edge 回归 24 项及邮件副本核对全部通过。已在本地 `/campus-event-planner/` 子路径和解压后的 `file://` 跑通演示。[截图目录](.work/screenshots)

Edge 回归需要本机 Microsoft Edge 和支持内置 WebSocket 的 Node.js。完整回归读取本地 `archive/2026-11-24_v4交互修正版/` 验证 v4 迁移，验收截图写入 `.work/screenshots/`。

## 目录与规范

- `交付/campus-event-planner/` 存放网页和测试。邮件 HTML 副本在 `mail/`，处理后的海报在 `assets/mail/`，获准使用的课程表截图在 `assets/timetable/`。[交付说明](交付/campus-event-planner/README.md)
- `工作稿/` 存放各版功能和交互规范。[v2](工作稿/v2_功能结构说明.md)、[v3](工作稿/v3_电脑版与生命周期说明.md)、[v4](工作稿/v4_交互修正说明.md)、[v5](工作稿/v5_分类与原邮件说明.md)
- `参考资料/` 存放原设计文档和仅本地保留的原始素材。[原设计文档](参考资料/教大校园活动日程助手-项目设计文档.md)
- `.work/` 存放验证与素材处理脚本、本地生成的检查产物。[排错记录](.work/排错记录.md)
- `archive/` 在本机保留 v1–v4 旧版，供回退和 v4 迁移测试。

## 状态模型

- `inbox` 新活动，在收件箱等待用户决定。
- `ignored` 已忽略，可从设置恢复到收件箱。
- `pending` 待处理，已加入日程，仍需报名或申请。
- `scheduled` 已安排，已完成报名或申请，或活动无需报名。
- `ended` 已结束，已安排事项到达活动结束时间或申请截止时间。有活动日期的记录在日历显示为灰色。

“我的日程”分待处理、已安排、已结束三组，已结束默认收起。多场次活动在列表合并，在日历按场次显示。待处理事项逾期未完成会被移除。

## 隐私

原始邮件只保存在本机的 `参考资料/真实素材_原件/`，交付和 Git 使用处理后的本地 HTML 副本。管樂團邮件省略含个人照片的海报。

## 待办

- 用户正在试用 v5，等待验收反馈。
- 美术设计尚未开始。
- 本地邮件导入已进入试用。分类依据正文线索，课程归属和适用对象由用户核对。[选型与分类规则](工作稿/真实邮箱接入可行性.md)

## 版本管理与协作

每次改动都用 `git commit` 记录，停止向 `archive/` 复制整夹版本。

公开仓库的 `main` 跟踪 `origin/main`。Pages 工作流从 `交付/campus-event-planner/` 发布站点，排除 `tests/`。[GitHub 仓库](https://github.com/lxl04113-source/campus-event-planner)

1. 启动本机代理后，双击 [.work/push-to-github.bat](.work/push-to-github.bat)，按 Git Credential Manager 弹窗登录，确认脚本显示 `Exit code: 0`。
2. 首次部署在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。[Pages 设置](https://github.com/lxl04113-source/campus-event-planner/settings/pages)
3. 在 **Actions → Deploy GitHub Pages** 确认本次运行显示绿勾。若首次推送发生在配置 Pages 之前，配置后用 **Run workflow** 在 `main` 手动运行。首次发布可能需要约 10 分钟。部署后再打开在线演示。[Actions](https://github.com/lxl04113-source/campus-event-planner/actions/workflows/pages.yml)

小改动由用户直接找 Codex，大方向另开 Claude 会话。Claude 只看汇报，验证由 Codex 完成。
