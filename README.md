# 教大校园活动日程助手

[当前版本与交接（CURRENT.md）](CURRENT.md)

课程作业的 v5 网页测试版，默认演示时间为香港时间 2026 年 11 月 24 日 20:30。900px 起显示电脑双栏，左栏“我的日程”分为待处理、已安排和已结束。手机日视图显示当天项目，完整列表可从设置打开。新邮件显示关键信息，原邮件副本可离线查看。课程表初始为空，可载入示例截图对应的课程数据。待用户验收。

- [打开测试版](交付/campus-event-planner/index.html)
- [交付与运行说明](交付/campus-event-planner/README.md)
- [v5 分类与原邮件说明](工作稿/v5_分类与原邮件说明.md)
- [v4 交互修正说明](工作稿/v4_交互修正说明.md)
- [v3 电脑版与日程生命周期说明](工作稿/v3_电脑版与生命周期说明.md)
- [v2 功能结构](工作稿/v2_功能结构说明.md)
- [v4 回退版本](archive/2026-11-24_v4交互修正版/index.html)
- [v3 回退版本](archive/2026-11-24_v3电脑版/index.html)
- [v2 回退版本](archive/2026-11-24_v2手机版/index.html)
- [v1 回退版本](archive/2026-11-24_v1基础测试版/index.html)
- [v5 验收截图](.work/screenshots)
- [v4 归档截图](archive/2026-11-24_v4截图)
- [v4 归档 SHA-256](.work/v4-archive-sha256.txt)
- [v3 归档截图](archive/2026-11-24_v3截图)
- [v2 归档截图](archive/2026-11-24_v2截图)

## 小组汇报（待用户验收）

14 页课堂汇报，逐页安排约 15 分钟。[PPT](交付/小组汇报/教大校园活动日程助手v5_小组汇报.pptx) · [逐字稿 Word](交付/小组汇报/教大校园活动日程助手v5_逐字稿.docx) · [逐字稿 Markdown](交付/小组汇报/教大校园活动日程助手v5_逐字稿.md)

## 网页测试版验证

双击即可运行。在项目根目录运行单元测试、Edge 回归和邮件副本核对。

```powershell
node '交付/campus-event-planner/tests/run-tests.js'
node .work/edge-check.js
python -X utf8 -B .work/generate-mail-html.py --check
```

Edge 检查使用本机 Microsoft Edge 和支持内建 WebSocket 的 Node.js。测试以 `file://` 离线运行，通过本机回环地址控制浏览器，实际打开本地邮件副本并模拟外部报名跳转。临时浏览器资料在测试结束后自动删除。邮件副本核对使用 Python 标准库。去掉命令中的 `--check` 可从只读原件重新生成副本。
