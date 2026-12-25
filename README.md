**简体中文** · [English](README.en.md)

# <img src="src/assets/icon.png" alt="" width="38" height="38"> 橙子日程｜面向工作与学习的 AI 助手（Windows / macOS）

用一句话安排日程，按项目整理待办和笔记。让 AI 根据你选中的计划、用时和笔记生成周报，帮你决定下周先做什么。

免费开源 · 无需注册 · 基础功能可离线使用 · 中英文界面

**下载 1.10.0**　**[Mac · Apple 芯片](https://github.com/OrangeCatzhang/orange-schedule/releases/download/v1.10.0/OrangeSchedule-1.10.0-mac-arm64.dmg)**　·　**[Mac · Intel](https://github.com/OrangeCatzhang/orange-schedule/releases/download/v1.10.0/OrangeSchedule-1.10.0-mac-x64.dmg)**　·　**[Windows 10 / 11 x64](https://github.com/OrangeCatzhang/orange-schedule/releases/download/v1.10.0/OrangeSchedule-Setup-1.10.0.exe)**

需要 macOS 13 或更高版本。Mac 版采用临时签名，未经 Apple 公证，首次打开可能受到系统限制。 [安装说明](docs/handbook.md#下载与安装) · [使用指南](docs/planning.md) · [更新记录](https://github.com/OrangeCatzhang/orange-schedule/releases)

<table>
<tr>
<td width="50%" valign="top">
<h3>小橙 AI 助手</h3>
<blockquote>“明天下午三点安排 45 分钟英语学习，提前十分钟提醒。”</blockquote>
<p>按 ⌘J（Mac）或 Ctrl+J（Windows）打开小橙助手。看到日程草稿后，可以接着说“改到下午四点”，确认后再保存。</p>
<p>也可以搜索、改期或删除计划。批量操作前，你能逐项核对。</p>
</td>
<td width="50%" valign="top">
<h3>AI 周报</h3>
<blockquote>“下周一我只有 90 分钟，哪些任务值得先做？第一步做什么？”</blockquote>
<p>在「每周回顾」里点「AI 总结」，选择要分享的计划、用时和笔记，预览后再发送。</p>
<p>AI 会总结进展、对比预计和实际用时，并给出下一步建议。</p>
</td>
</tr>
<tr>
<td width="50%"><a href="docs/images/assistant.png"><img src="docs/images/assistant.png" alt="小橙助手中的日程、改期和搜索示例"></a></td>
<td width="50%"><a href="docs/images/review-sharing.png"><img src="docs/images/review-sharing.png" alt="AI 周报中选择计划和笔记，预览即将发送的内容"></a></td>
</tr>
</table>

日程和笔记保存在本机。AI 默认关闭，可连接本地模型或使用自己的 API 密钥。使用在线模型时，所选内容会发送给服务商，可能产生费用。[设置 AI](docs/planning.md#选择-ai-模型) · [数据与隐私](docs/handbook.md#数据与隐私)

## 项目、笔记与日常规划

- **日程规划**　在月历或周时间表上安排工作和学习，支持跨天计划、重复任务和定时提醒。
- **项目管理**　把相关计划和笔记归到同一个项目，随时查看进度和待办。
- **知识记录本**　记录项目经验和学习心得，从笔记直接安排跟进或复习。
- **桌面便签**　查看今天或本周的待办清单。勾选完成后，日历同步更新。
- **重要日期**　为考试和项目截止日设置倒计时，给生日和纪念日设置每年提醒。
- **每周回顾**　对照预计用时和实际用时，把未完成的任务移到下周。

<details>
<summary>查看日历和桌面便签截图</summary>

<img src="docs/images/calendar.png" alt="四周日历与当日计划" width="76%"> <img src="docs/images/widget-day.png" alt="桌面便签中的待办和已办清单" width="20%">

</details>

---

Windows 安装包未签名，系统 可能提示“未知发布者”。[校验安装包](https://github.com/OrangeCatzhang/orange-schedule/releases/download/v1.10.0/SHA256SUMS.txt) · [常见问题](docs/handbook.md#常见问题)

[从源码运行](docs/handbook.md#从源码运行) · [反馈问题](https://github.com/OrangeCatzhang/orange-schedule/issues) · [MIT 许可证](LICENSE)
