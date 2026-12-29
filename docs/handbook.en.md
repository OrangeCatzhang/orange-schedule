[Project home](../README.en.md) · [简体中文](handbook.md)

# Orange Schedule handbook

[Setup](#download-and-install) · [Features](#features) · [Projects](#organize-tasks-and-notes-by-project) · [AI guide](planning.en.md#choose-an-ai-model) · [FAQ](#frequently-asked-questions) · [Privacy](#data-and-privacy) · [Build](#run-from-source)

## Download and Install

**Download 1.11.0**　**[Mac · Apple silicon](https://github.com/OrangeCatzhang/orange-schedule/releases/download/v1.11.0/OrangeSchedule-1.11.0-mac-arm64.dmg)**　·　**[Mac · Intel](https://github.com/OrangeCatzhang/orange-schedule/releases/download/v1.11.0/OrangeSchedule-1.11.0-mac-x64.dmg)**　·　**[Windows 10 / 11 x64](https://github.com/OrangeCatzhang/orange-schedule/releases/download/v1.11.0/OrangeSchedule-Setup-1.11.0.exe)**

### macOS

In **Apple menu → About This Mac**, look for **Chip** (Apple silicon) or **Processor** (Intel). Open the matching DMG, drag 橙子日程 to Applications and open it from there. The app uses your system language on first launch and supports English and Simplified Chinese.

Requires macOS 13 or later. The Mac apps are ad hoc signed and have not been notarized by Apple. macOS may block the first launch. Check the source and checksum before following [Apple’s guidance](https://support.apple.com/guide/mac-help/mh40616/mac). System notifications and login items may require permission. You can also enable the app’s own reminder window.

Use ⌘J for the assistant, ⌘K for search, ⌘N for a new task and ⌘, for settings. Closing the calendar keeps reminders active. Use the menu bar or Dock to reopen it, and ⌘Q to quit. To move from Windows, export a JSON backup and import it in **Settings & backup**. This is a one-time transfer. Configure AI keys separately.

### Windows

The source code is hosted on GitHub. Windows installers are distributed publicly through GitHub Releases and are not stored in the source repository.

Run the downloaded installer, choose **English** or **简体中文**, then choose an installation location when prompted. End users do not need Node.js or build tools. The installer can create desktop and Start menu shortcuts, and the installed app can be configured to start with Windows.

The current stable version is **1.11.0**. This installer is unsigned. Windows may show an unknown publisher warning. Check the source and [SHA-256 checksum](https://github.com/OrangeCatzhang/orange-schedule/releases/download/v1.11.0/SHA256SUMS.txt).

## New in 1.11.0

- **Today** brings your agenda, remarks, progress, journal and latest study note together.
- **Journal** saves by date and rotates seven illustrations offline. Choose a cover for a single date or restore daily rotation. [Journal guide](planning.en.md#write-in-your-journal)
- **Study log** shows the last seven days of actual study time. Log past sessions or schedule a review from a note. [Study guide](planning.en.md#log-study-time-and-schedule-a-review)
- **Updates** can send one silent system notification for each new stable version. Select it to read the notes and decide whether to download.

## New in 1.10.0

Both Apple silicon and Intel builds are available. The app selects updates for the current operating system and architecture.

## New in 1.9.1

Choose **45 minutes** under **Estimated effort** when creating or editing a task. New tasks still default to 1 hour.

## New in 1.9.0

Open **Weekly review → AI summary** to ask for advice based on specific tasks. Include task titles and time records, then ask “Which tasks took longer than I expected? How much time should I set aside for them next week?” You can also include task descriptions, project names and notes. Preview the entries and remove individual items before sending. [See an example and what gets shared](planning.en.md#get-advice-on-specific-tasks).

Each review starts with just the week’s dates and totals. Your selections and question apply only to that request. Automatic reviews still send only dates and totals.

## Upgrading and getting started

Check for updates under **Settings & backup**. Before upgrading, save your edits, quit from the tray and install in the same location.

- **Important dates and desktop countdowns** help you track deadlines, milestones, birthdays and anniversaries. Choose multiple reminder days. The widget follows the system date unless you pin a date.
- **Assistant** opens with **⌘J / Ctrl+J**. Try “Schedule English class tomorrow at 3 pm”, then “Move it to 4 pm”. Review the draft before saving. Search across tasks and notes, reschedule, or explicitly select and confirm a batch of tasks to complete or delete.
- **Weekly review** shows due tasks, progress, estimates and manually logged time. Reschedule unfinished tasks, save a report to your notebook or export Markdown.
- **Poetry and quotations** are available under **Reminders**. Choose **Another quote** to read on without sending a notification or opening another window.

These features work offline. For **AI scheduling and weekly summaries**, go to **Settings & backup → Model settings**. Select OpenAI (GPT), DeepSeek, Qwen (Beijing), Zhipu GLM or SiliconFlow, choose a model and paste an API key. Custom endpoints and local models are also supported. [Setup and privacy guide](planning.en.md#choose-an-ai-model).

## Features

- **English and Chinese interfaces:** choose a language during installation or switch in Settings without restarting. Your task titles and notes stay exactly as written.
- **Month calendar, four-week view and weekly planning:** view a full calendar month and navigate month by month, or switch to a four-week calendar, a weekly timetable or a task list. The app remembers your last view.
- **Tasks spanning multiple days:** choose an end date or enter the number of days; the fields stay in sync and count both endpoints. A task spanning several days has one completion state and one reminder based on its start time.
- **To-do and completed lists:** organize tasks by their scheduled date, mark them complete or incomplete, and filter by status.
- **Daily and weekly desktop sticky notes:** view today's or this week's tasks in a separate desktop window, add tasks quickly and keep changes synchronized with the main calendar.
- **Bottom placement by default, with an always-on-top option:** the sticky note returns below ordinary windows when opened, unpinned or unfocused. Use the pin button to keep it on top; text input and task checkboxes remain available.
- **Categories, search and rescheduling:** organize tasks into work, study and life categories, search titles and notes with ⌘K / Ctrl+K, and drag calendar tasks to change their date or time slot.
- **Daily, weekday and weekly recurring tasks:** repeat daily or on weekdays (Monday–Friday) through a chosen end date, or repeat weekly for 4, 8 or 12 weeks. Edit each occurrence separately, or mark the selected occurrence and subsequent ones complete, restore them to the to-do list or delete them together.
- **Scheduled reminders:** get reminders at the scheduled time or in advance through system notifications and a separate reminder window, with a 10-minute snooze and catch-up reminders after resuming.
- **366 classical quotations and verses:** Chinese classics on nature, friendship, learning and reflection, in a non-repeating rotation that resumes after a restart.
- **In-app update notices:** check GitHub for the latest stable release after startup and every six hours while running. Settings include manual checks, release notes and an installer download link. Automatic checks can be disabled.
- **System tray and startup with Windows:** reminders continue in the background after the main window closes. The installed app can be set to start with Windows.
- **Sticky note appearance and position:** choose from three color themes, control whether completed tasks are shown, move or resize the window, and retain its position, size and view settings.
- **Local storage and JSON backups:** plan offline, export backups and merge imported data. Saving uses temporary-file replacement and retains the previous saved copy.

## Organize Tasks and Notes by Project

Open **Projects** in the sidebar and create a project. For example, you can create an “English exam” project now and add existing tasks and study notes later. Open the project to see them together. A note can belong to several projects.

In **Today**, select **Add a note** under a task to record what you learned. Select a linked note title to read it. You can also write directly in **Knowledge notebook** and link the note to an existing task or project afterwards.

To revisit a note, schedule a review or a follow-up task from its detail pane. Choose a date, time and reminder, then save. The new task appears in the calendar and links back to the note. JSON backups include projects, notes and their links.

## Use Cases

- **Study plans and exam preparation:** schedule revision, reading, assignments and classes, and reserve study time in a weekly planner.
- **Work schedules and task management:** organize meetings, project milestones and daily work, and keep track of tasks after rescheduling them.
- **Desktop to-do lists and sticky notes:** keep today's or this week's tasks visible, check them off directly and pin the window on top when needed.
- **Personal time management:** plan the coming weeks in a desktop calendar and set reminders for exercise, classes and everyday activities.

## Getting Started with the Calendar and Desktop To-Do List

Click **New task** or press **N**. Click a date to view its plans, double-click an empty date area to create a plan, or click an existing plan to edit it. Use **⌘K / Ctrl+K** to search titles and notes.

### View a Calendar Month

Choose **Month** at the top right of the calendar to see a full month, such as **November 2026**. The arrows move to the previous or next month, **Today** returns to the current month, and the date field jumps to the month containing your chosen date. Adjacent-month dates appear in a lighter shade to complete the week rows. Four-week, week and list views remain available, and the app remembers your last choice.

### Set One Task to Span Several Days

After choosing a **Start date**, select **End date (inclusive)** or enter **Number of days**. Changing either field updates the other. For example, **November 16–30, 2026** is **15 days**, including both endpoints; entering 15 days from November 16 produces the same end date. Use 1 day for a task that starts and ends on the same date.

This creates **one task**. The month and four-week calendars show it on each covered date, and the weekly timetable shows it in the area for tasks spanning several days above the timed slots. Today, the selected-date panel and daily or weekly desktop notes include tasks overlapping their date range. Its reminder fires once based on the start date and time. Completing or deleting it affects the whole task, and all appearances share the same state. Dragging it to another date preserves its number of days.

If you also select **Repeat**, each occurrence becomes a separate task with the same number of days. For example, a three-day task repeated weekly creates one three-day task each week. **Repeat until** limits the start date of the last occurrence; that occurrence's end date can be later.

### Lists, Notes and Recurring Tasks

In **Today**, tasks with notes show a single line of smaller gray text beneath their details, so short notes can be read without opening the editor. Longer notes end with an ellipsis; hover over the preview to see the note text. Line breaks are collapsed only in the preview, leaving the saved notes unchanged. Tasks without notes do not gain an extra row.

In the **List** view, click **+ Add task** beside a date heading to add another task for that day. The date is filled in automatically, and the button remains available after saving. Multiple independent plans can share the same date and time.

When creating a plan, set **Repeat** to **Every day**, then choose **Repeat until (inclusive)**. The default range covers 30 days starting from the start date; you can change the end date. For example, October 9 through November 8 creates 31 occurrences with the same start time and reminder settings. Editing an occurrence affects only that day. When completing, restoring or deleting a task, choose **This task only** or **This and following tasks**. The series ends on the selected date; create another series if you want to continue it.

For a weekday schedule, choose **Weekdays (Monday–Friday)** and set the end date. Saturdays and Sundays within the range are skipped. For example, October 16, 2026 (Friday) through October 20 (Tuesday) creates three occurrences: October 16, 19 and 20. The app shows the actual count before saving and asks you to adjust the dates if the range contains only a weekend. Weekdays mean Monday–Friday; public holidays and substituted working days are not detected automatically. Existing plans remain unchanged, including any weekend tasks created earlier.

Open sticky notes with **Desktop widget** at the top right of the main window or from the tray menu. The day/week buttons change the date range; arrows move between dates, and the date field lets you jump to a date. **Today** restores tracking of the current date. Drag the header to move the window or its edges to resize it. Use **⋯** to change the color and visibility of completed tasks.

Closing the main window keeps the tray and reminders running. To stop the app completely, choose **Quit Orange Schedule** from the tray menu or use the quit button in Settings. Closing a sticky note only hides that window.

![Windows desktop sticky note showing daily plans, to-do tasks and completed tasks](images/widget-day-en.png)

### Batch Actions for Recurring Tasks

New daily, weekday and weekly series store group information. When later occurrences exist, clicking a completion button or deleting a task in the editor opens a scope selector. It defaults to **This task only**. Choose **This and following tasks** to review the count and full list before confirming. The main calendar, desktop sticky notes and reminder window share this workflow. Completed tasks can be restored to the to-do list using the same scope choices.

For grouped series, “subsequent” follows the original recurrence order. Rescheduling or renaming an individual occurrence does not change its group or original position in the series; the preview shows its actual date. Batch completion does not toggle already completed tasks back to incomplete. Batch deletion also removes the corresponding reminder records.

Older versions did not store recurrence groups. For those tasks, the app proposes candidates only when **the creation timestamp, title, start time, estimated duration, number of days, category, reminder, priority and notes all match**, then lists subsequent candidates by their current scheduled date and time. It explicitly asks you to review the list before choosing a batch action; matching titles alone do not merge tasks. Older tasks without a creation timestamp, or with an individually changed title or other matching field, may need to be handled separately.

If another window changes a task while you are confirming a batch action, the operation stops and asks you to review the list again. Single-task deletion also checks the selected task, but changes to later occurrences do not block deletion of that one task.

### In-App Update Notices

Enable **Settings & backup → Automatically check for updates** to check once after startup and every six hours while the app remains open. A notice appears above the calendar when a new stable release is available. You can also click **Check for updates** manually or **Later** to temporarily hide the notice.

Choose **View update** to read the release notes. Choosing **Download installer** opens the Windows EXE or the appropriate Mac DMG in your browser. Quit the old version before installing in the same location. The app never installs an update automatically.

**System notifications for updates**　With automatic checks enabled, turn this option on or off in **Settings & backup**. A new stable release for your device triggers one silent system notification. Click it to read the notes. The in-app banner remains available if you turn off system notifications. Manual checks do not trigger a system notification.

The app needs to be running, including in the background, with access to the release information and permission to show notifications. The last notified version number stays on your device. There is no list of installations. Version 1.10.0 announces this release in the app. Installing 1.11.0 enables native notifications for subsequent releases.

Since 1.1.11, update checks first read a public version file in the repository and make one fallback attempt through the GitHub Releases API only if that fails. This reduces reliance on the shared anonymous API quota. The public file is still subject to network and access restrictions. If both sources fail, Settings shows the reason and keeps **Open official downloads** available. Plans and reminders continue to work, and failed checks do not modify local plans.

**Versions 1.1.8 and earlier do not have update checks and require a manual installation of the current version. If 1.1.9 or 1.1.10 reports a GitHub rate limit, download from this page and manually upgrade to 1.11.0 once to use the public version file.**

### Classical Quotations in Reminders

Open **Reminders** to read a quotation even when there are no pending tasks. **Another quote** advances the selection without sending a notification, opening another window or changing a task. When a task is due, its Windows notification and reminder window share the same quotation.

The collection includes 366 selections, including the original 120. Each cycle uses every entry once, and the first entry of a new cycle differs from the last one shown. The rotation survives restarts. Changing language keeps the same selection. The [Chinese catalog](../src/reminder-classics.json) links to the source texts. The [English catalog](../src/reminder-classics.en.json) contains original English renderings prepared for this app.

To preview a scheduled alert, enable **Reminder window** in **Settings & backup** and choose **Send a test reminder**. You can also read the [complete English selection and original source links](reminder-copy.en.md).

![Reminder window with a quotation, its source and task actions](images/reminder-en.png)

### Operating Limitations

Reminders cannot appear while the computer is shut down or hibernating, or while the app is not running. After the app starts again or the computer resumes, it sends catch-up reminders for incomplete tasks for which a reminder has not already been sent. Windows notification permissions and Focus Assist may affect system notifications. The separate reminder window can be enabled or disabled in Settings.

Sticky notes are separate windows and are not embedded in the Explorer desktop. **Win+D / Show desktop may hide them too**; reopen them from the main window or tray. To-do and completed tasks are grouped by scheduled date. Recurring tasks support individual editing and scoped completion or deletion.

## Frequently Asked Questions

### How do I switch between English and Chinese?

The same installer includes both languages. On first installation, the app uses the selected installer language. Upgrading a Chinese-only profile without a saved language preference also uses the installer's selection. Once you save a language preference, subsequent upgrades preserve it. Change it anytime under **Settings & backup → App language**; no restart is required.

Switching language preserves your plans, notes, backups and quotation rotation. To keep existing installations and Windows startup entries compatible, the executable and shortcut names remain **橙子日程**, and the data directory remains `weeklight`.

### Which uses are free?

The calendar, to-do lists, desktop sticky notes and reminders are free for personal, educational and other noncommercial uses.

### Do desktop sticky notes stay in sync with the calendar?

Sticky notes show the same plan data for the selected day or week. Completing, reopening or adding a task updates the main calendar as well, so you can manage today's or this week's tasks directly from the desktop window.

### Do I need an account to plan offline?

No account is required. Tasks, projects, journal entries, study time, notebook content, reminders and settings stay on your device. Use a JSON backup to move your data to another computer.

Backups include journal entries and cover choices. If entries differ for one date, choose whether to keep local entries or use the backup for conflicts. Protect the backup file because JSON is readable text. Use 1.11.0 or later on both devices when moving journals.

AI reports exclude text written in Journal. Earlier notes tagged as journals remain ordinary notebook records. Check the preview before sharing details.

### Why does the “Start with Windows” checkbox clear itself?

Upgrade to 1.1.4 or later. Version 1.1.3 could display an outdated checkbox state when a state notification was delayed. Later versions use the latest state returned by the save operation and verify that Windows accepted the change. If Windows does not save it, Settings shows a specific error so you can check permissions or security software as appropriate.

### Why does checking for updates report a GitHub rate limit?

GitHub supports anonymous access, but its REST API normally shares a quota of 60 requests per hour per public IP address. Other applications using the same network connection may consume that quota, so a single check can encounter a limit. See [GitHub's official rate-limit documentation](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).

Upgrade to 1.1.11 or later. Newer versions read the public version file first and do not use the Releases API during a successful normal check. No login or token is required. If online checking is unavailable, open the official download page from Settings. Public files remain subject to network and service access restrictions; they are not an unlimited service.

### Why does the taskbar still show Electron or an old icon?

Version 1.1.12 uses consistent window and taskbar icons and separates development and production taskbar identities. After upgrading, quit the old version from the tray and restart the app. If you manually pinned an old shortcut, unpin it and pin the app again from the Start menu.

### Is the downloaded EXE an installer or a standalone program?

Run `OrangeSchedule-Setup-1.11.0.exe` to install Orange Schedule, then launch it from the desktop or Start menu. No separate Node.js installation is needed. If you build the unpacked version from source, keep the entire `win-unpacked` folder together. The executable depends on the other files in that folder.

## Data and Privacy

AI is off by default. After setup in **Settings & backup → Model settings**, the assistant sends your current message and local date only when you select **Use AI for this message**. Manual AI reviews start with the week’s dates and totals by category. From 1.9.0 onward, you can add details and a question before confirming. Automatic weekly summaries require a separate opt-in and send only dates and totals.

Your provider may retain what you send. Check the preview carefully, especially task descriptions and note text. The app saves model settings in `model-settings.json` with an OS-encrypted key. JSON backups exclude this file and the key.

The app was renamed from 周光 Weeklight to 橙子日程 (Orange Schedule) in 1.1.3. Public releases retain the original `weeklight` data directory, installation identity and JSON backup format. Upgrading from 1.1.2 in the same installation location preserves access to existing plans. The GitHub repository is now `orange-schedule`, and the old repository URL redirects automatically. Historical releases and backups under the old name remain available.

By default, the app uses Electron's application data directory for the current user, usually `%APPDATA%\weeklight` on Windows. View or open the actual path from **Settings & backup**. Plans are stored in `plans.json`; the previous saved copy is `plans.json.bak`. App upgrades normally retain this directory. Export a backup before uninstalling or moving to another computer.

Version 1.3.0 continues to read existing single-day tasks and older backups. Tasks spanning several days store an additional end date; exporting, importing and restarting preserve that date range and the task's shared completion state.

Use the `WEEKLIGHT_DATA_DIR` environment variable to select another directory. The app does not automatically search for or migrate data from other paths. Users of early test versions can export JSON from the old version and import it into the current one.

The app has no account service, cloud sync or telemetry. Automatic and manual update checks request only the repository's public version file or GitHub's public release information; they do not upload plans, notes or backups. Automatic checks can be disabled in Settings. Source code and public installers do not include personal plans, backups, browser caches or local verification reports.

## Run from Source

On a Mac, install Node.js 24 and npm, then run `npm ci`, `npm start` or `npm run dist:mac` from the repository root. The DMG targets the host architecture. Run `bash scripts/verify-mac.sh` to verify it on the same Mac. The steps below cover Windows.

Requirements: **Windows x64, Node.js 22.12 or later, and npm**. The project has been verified with Node.js 24. The native window-layer helper is built with the system's .NET Framework C# compiler, using the .NET Framework 4.x environment on Windows 10 / 11.

```powershell
git clone https://github.com/OrangeCatzhang/orange-schedule.git
cd orange-schedule
npm ci
npm start
```

`npm start` builds the native helper first. End users can use the installer instead.

### Verify and Build

```powershell
npm test
npm run test:widget
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build.ps1
npm run test:packaged
npm run test:reminder
npm run test:list
npm run test:daily
npm run test:weekdays
npm run test:series
npm run test:updates
npm run test:language
npm run test:month
npm run test:knowledge
npm run test:journal
npm run test:dates
npm run test:assistant
npm run test:models
npm run test:review
npm run test:ui
```

Routine Windows UI tests use isolated profiles, keep the main window, widget and alerts hidden, and check for unexpected window displays or focus changes. The current source builds to `outputs/weeklight-1.11.0/`. Run `OrangeSchedule-Setup-1.11.0.exe` to install the app or start `win-unpacked/橙子日程.exe` directly with the entire `win-unpacked` folder in place.

Native window layering, taskbar branding and startup tests require an interactive Windows desktop and may show windows. To opt in, set `$env:WEEKLIGHT_VISIBLE_TESTS='1'` in a separate PowerShell session and run `npm run test:layer`, `npm run test:branding` or `npm run test:startup`. Close that session to restore the default.

The optional `scripts/prepare-runtime.cjs` prepares Electron for offline use and requires Python and an official Electron ZIP with a matching checksum. It is not needed for a normal `npm ci` installation.

## Project Structure

- `src/journal*` and `src/diary-model.cjs` handle the daily view, study totals and journal storage. Illustrations are bundled in `src/assets/diary/`.
- `src/ai-providers.js`, `src/model-settings.js`, `src/ai-service.cjs` handle provider presets, model selection, local credentials and connection tests.
- `src/assistant*`, `src/important-*`, `src/weekly-*` implement the assistant, important dates and weekly reviews.
- `src/main.cjs`: desktop windows, tray, data and reminders.
- `src/reminder-copy.cjs`, `src/reminder-*.json`: 366 reminder quotations and their persistent rotation.
- `src/core.cjs`, `src/task-series.cjs`, `src/data-path.cjs`: plan validation, recurrence groups, batch actions and data directory handling.
- `src/task-dates.js`: shared date-range, calendar-day and rescheduling rules for the main calendar, desktop notes and data layer.
- `src/task-actions.*`: shared action-scope selection for the three window types.
- `src/update-*`, `src/updates.*`: stable-release checks, update notices and download links.
- `src/renderer.js`, `src/style.css`: main calendar interface.
- `src/i18n.js`, `src/locale-*.js`, `src/installation-language.cjs`: translations, live language switching and initial language selection.
- `scripts/installer.nsh`: installer language selection and first-launch preference.
- `src/widget-*`: desktop sticky note model, window and interface.
- `src/native/WindowLayer.cs`: Windows native helper that only adjusts application window layering.
- `docs/updates/latest.json`: update manifest for the verified public release.
- `scripts/write-update-manifest.cjs`: version-manifest generation. The [release procedure](releasing.md) requires verification of the public installer before updating the manifest (in Chinese).
- `tests/`: data-boundary, interaction, native window-layer and package verification.

## License and Feedback

This repository is offered under the [Orange Schedule Noncommercial License](../LICENSE) from this license change onward. Noncommercial use, study, modification and free redistribution are subject to its terms. Paid distribution, commercial integration, internal business use by for-profit companies and commercial hosting require prior written permission.

[v1.11.0 and material previously provided under MIT](https://github.com/OrangeCatzhang/orange-schedule/blob/v1.11.0/LICENSE) retain the original permissions, including commercial use. Third-party components retain their own licenses.

Report problems through [Issues](https://github.com/OrangeCatzhang/orange-schedule/issues). Remove personal plan details before sharing screenshots or logs.

The interface organization draws inspiration from [TickTick](https://www.ticktick.com/windows), [Notion Calendar](https://www.notion.com/product/calendar) and [Apple's Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/). The code and interface are independently implemented, and this project is not affiliated with those products.
