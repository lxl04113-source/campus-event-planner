# 教大校园活动日程助手交接

## 当前版本与打开方式

v5 网页测试版，待用户验收。双击 [index.html](交付/campus-event-planner/index.html) 可在浏览器离线打开。默认演示时间是香港时间 2026 年 11 月 24 日 20:30。

## 回归测试

在项目根目录运行以下命令。

```powershell
node '交付/campus-event-planner/tests/run-tests.js'
node .work/edge-check.js
```

本次复跑结果为单元测试 36 项通过、0 项失败，Edge 回归 20 项通过、0 项失败。Edge 回归需要本机 Microsoft Edge 和支持内置 WebSocket 的 Node.js。完整回归还会读取本地 `archive/2026-11-24_v4交互修正版/` 验证 v4 迁移，验收截图写入 `.work/screenshots/`。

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
- `ended` 已结束，已安排事项到达活动结束时间或申请截止时间，日历显示灰色。

“我的日程”分待处理、已安排、已结束三组，已结束默认收起。多场次活动在列表合并，在日历按场次显示。待处理事项逾期未完成会被移除。

## 隐私

原始邮件只保存在本机的 `参考资料/真实素材_原件/`，交付和 Git 使用处理后的本地 HTML 副本。管樂團海报以文字占位，海报图片禁止收录。

## 待办

- 用户正在试用 v5，等待验收反馈。
- 美术设计尚未开始。
- Gemini 和真实邮箱接入尚未验证。
- GitHub 私有仓库 `https://github.com/lxl04113-source/-.git` 已于 2026-11-25 首次推送，`main` 跟踪 `origin/main`。Codeg 注入的凭据插件会卡住推送，改用 `.work/push-to-github.bat`（绕开该插件，走 Git 自带凭据管理器）。

## 版本管理与协作

每次改动都用 `git commit` 记录，停止向 `archive/` 复制整夹版本。

小改动由用户直接找 Codex，大方向另开 Claude 会话。Claude 只看汇报，验证由 Codex 完成。
