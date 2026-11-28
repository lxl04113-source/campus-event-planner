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

## 小组汇报 v3 待用户验收

17 页课程案例分析。从同学 A 的邮件处理习惯和同理心地图出发，用一封合成的讲座邮件讲清 v5 的使用步骤，再讲试用反馈、改进计划和现场演示。四位讲者合计 15:00，姓名留空。第 15 页参考文献不计时，第 16 页为程序链接与演示，第 17 页致谢。

- [可编辑 PPTX](交付/小组汇报/教大校园活动日程助手_小组汇报_v3.pptx) · [逐字稿 Word](交付/小组汇报/教大校园活动日程助手_小组汇报逐字稿_v3.docx) · [逐字稿 Markdown](交付/小组汇报/教大校园活动日程助手_小组汇报逐字稿_v3.md)
- [课程指引对照](工作稿/小组汇报/指引对照.md) · [逐页设计和 Gemini 审阅记录](工作稿/小组汇报/逐页设计.md) · [逐页渲染截图](.work/screenshots/小组汇报_v3)
- [v2 归档](交付/小组汇报/archive/v2) · [v1 简洁版归档](交付/小组汇报/archive/v1_简洁版)

已准备[本地网页](交付/campus-event-planner/index.html)和[合成演示邮件](.work/小组汇报/v3重做/讲座演示.eml)。项目内未找到公开程序地址，第 16 页预留「【程序链接待填】」和二维码位置。演示本地文件的准备方式见 [CURRENT](CURRENT.md)。

## 网页测试版验证

双击即可运行。在项目根目录运行单元测试、Edge 回归和邮件副本核对。

```powershell
node '交付/campus-event-planner/tests/run-tests.js'
node .work/edge-check.js
python -X utf8 -B .work/generate-mail-html.py --check
```

Edge 检查使用本机 Microsoft Edge 和支持内建 WebSocket 的 Node.js。测试以 `file://` 离线运行，通过本机回环地址控制浏览器，实际打开本地邮件副本并模拟外部报名跳转。临时浏览器资料在测试结束后自动删除。邮件副本核对使用 Python 标准库。去掉命令中的 `--check` 可从只读原件重新生成副本。
