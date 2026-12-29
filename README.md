**简体中文** · [English](README.en.md)

# <img src="src/assets/icon.png" alt="" width="38" height="38"> 橙子日程｜AI 日程助手与知识记录本

告诉小橙 AI 助手你想做什么，它会起草日程和提醒。在「今天」查看待办、写日记、记学习时长。周末选出计划和笔记，生成 AI 周报，安排下一周。

Windows / macOS · [非商业使用免费](LICENSE) · 无需注册 · 日历、提醒和笔记可离线使用 · 中英文界面

**下载 1.11.0**　**[Mac · Apple 芯片](https://github.com/OrangeCatzhang/orange-schedule/releases/download/v1.11.0/OrangeSchedule-1.11.0-mac-arm64.dmg)**　·　**[Mac · Intel](https://github.com/OrangeCatzhang/orange-schedule/releases/download/v1.11.0/OrangeSchedule-1.11.0-mac-x64.dmg)**　·　**[Windows 10 / 11 x64](https://github.com/OrangeCatzhang/orange-schedule/releases/download/v1.11.0/OrangeSchedule-Setup-1.11.0.exe)**

Mac 版需要 macOS 13 或更高版本，采用临时签名，未经 Apple 公证，首次打开可能受限。[安装说明](docs/handbook.md#下载与安装) · [使用指南](docs/planning.md) · [更新记录](https://github.com/OrangeCatzhang/orange-schedule/releases)

![橙子日程的今天页面，左侧是时间表和计划备注，右侧是今日日记、七天学习记录和学习笔记](docs/images/today.png)

## 小橙 AI 助手与 AI 周报

> 明天下午三点安排 45 分钟英语听力，提前十分钟提醒。

按 **⌘J**（Mac）或 **Ctrl+J**（Windows）打开小橙助手。看到草稿后，可以接着说“改到下午四点”，确认后再保存。小橙也能查找、改期或删除计划，批量修改前可以逐项核对。

在「每周回顾」点「AI 总结」，选择计划、用时和笔记，预览后再发送。可以请小橙根据这周的听力笔记，给出下周每天练习 20 分钟的建议。

日程、日记和笔记保存在本机。「日记」正文不参与 AI 周报。AI 默认关闭，可连接本地模型或使用自己的 API 密钥。在线服务商会收到你选择发送的内容，并可能收取费用。[设置 AI](docs/planning.md#选择-ai-模型) · [数据与隐私](docs/handbook.md#数据与隐私)

<details>
<summary>查看小橙助手和 AI 周报截图</summary>

<img src="docs/images/assistant.png" alt="在小橙助手中创建、改期和搜索日程" width="48%"> <img src="docs/images/review-sharing.png" alt="选择要发给 AI 的计划和笔记，发送前预览" width="48%">

</details>

## 日记、学习记录与提醒

- **写日记**　在「今天」点「写日记」，内容按日期自动保存。七幅风景插图每天轮换，点「换插图」可以为某一天单独选图。
- **学习记录**　填入实际学习用时，查看近七天的变化。没有提前做计划，也可以点「记学习用时」补录。
- **学习笔记**　在「今天」把鼠标移到计划上，点「记一条」。保存为学习笔记后，点「安排复习」设置日期和提醒时间。
- **定时提醒**　可提前或到点提醒，忙时点「10 分钟后提醒」。关闭主窗口后，应用在后台运行就能继续提醒。
- **诗词名句**　提醒窗口会显示诗词名句。即使没有待办到期，也可以在「提醒中心」点「换一句」。

<details>
<summary>查看七幅日记插图、学习记录和复习提醒</summary>

<img src="docs/images/covers.png" alt="七幅离线日记插图，支持指定当天插图或恢复自动轮换" width="49%"> <img src="docs/images/study.png" alt="按日期填写学习的实际用时并查看最近七天的学习时长" width="49%">

<img src="docs/images/notebook.png" alt="学习笔记与英语听力计划相关联，底部可以安排复习，左侧列出日记和项目经验" width="66%"> <img src="docs/images/study-reminder.png" alt="复习提醒里可以查看诗词、完成任务或推迟十分钟" width="31%">

</details>

## 桌面日历、待办清单与项目

- **计划日历**　可切换月历、四周、周和清单视图。支持跨天计划，也能让任务每天、每个工作日或每周重复。
- **桌面便签**　查看今天或本周的待办和已办。勾选完成后，日历同步更新。
- **项目与工作记录**　把计划和笔记放在同一个项目里。从「项目经验」点「创建跟进计划」，把下一步排进日历。
- **重要日期**　给考试和截止日设倒计时，给生日和纪念日设每年提醒。
- **每周回顾**　把未完成的计划移到下周，将周报存入知识记录本，或导出为 Markdown 文件。

<details>
<summary>查看日历和桌面便签截图</summary>

<img src="docs/images/calendar.png" alt="月历与当日计划" width="76%"> <img src="docs/images/widget-day.png" alt="桌面便签中的待办和已办清单" width="20%">

</details>

---

可在「设置与备份」检查更新。1.11.0 起，开启自动检查和新版系统通知后，应用在运行时会为后续新版本静默提醒一次。

Windows 安装包未签名，系统可能提示“未知发布者”。[校验安装包](https://github.com/OrangeCatzhang/orange-schedule/releases/download/v1.11.0/SHA256SUMS.txt) · [常见问题](docs/handbook.md#常见问题)

[从源码运行](docs/handbook.md#从源码运行) · [反馈问题](https://github.com/OrangeCatzhang/orange-schedule/issues)

## 使用许可

本仓库自本次许可变更起采用[橙子日程非商业许可](LICENSE)。非商业使用、学习、修改和免费再分发须遵守许可条款。未经权利人事先书面许可，禁止收费分发、商业集成、营利企业内部业务使用及商业托管。

[v1.11.0 及此前按 MIT 提供的内容](https://github.com/OrangeCatzhang/orange-schedule/blob/v1.11.0/LICENSE)保留原有授权，包括商用权。第三方组件遵循各自许可。
