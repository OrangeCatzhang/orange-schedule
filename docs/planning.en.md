[Project home](../README.en.md) · [简体中文](planning.md)

# Orange Schedule 1.11.0 guide

Use **Important dates** for countdowns and recurring dates. **Weekly review** brings task progress and logged time together. **Assistant** opens from the top right or with **⌘J** on Mac or **Ctrl+J** on Windows. All three features work offline.

## See your day

Open **Today**. Select a day in the strip or use the arrows to change weeks. A task shows its remarks and linked notes. Select the circle to mark it complete or the title to edit it. On the right, write a journal entry, check seven days of study time or schedule a review of your latest study note.

![Tasks, journal and study time in Today](images/today-en.png)

## Write in your journal

Select the journal card in **Today** or open **Journal**. Pick a date to write an entry for that day. Each date has one entry. Text saves locally when you pause typing or leave the editor. Choose **Done** to return to that day. Search by text or date. Deleting an entry requires confirmation.

![Search and edit journal entries](images/journal-en.png)

Seven illustrations rotate by local calendar date and work offline. Select **Cover** to pick a picture for one day, or **Restore daily rotation** to undo your choice.

![Seven journal covers](images/covers-en.png)

Notes tagged “Journal”, “Diary” or “日记” remain in the notebook, with their task and project links intact. You can also open them from **Journal**. Journal entries are excluded from AI reports. Tagged notebook entries still follow your note sharing choices, so check the preview before sending.

## Log study time and schedule a review

Open **Study log** and choose a date. Enter actual minutes for a study task that ends on that day, then select **Save**. To clear a value, empty the field and save. The seven-day chart uses only recorded minutes. Each multi-day task counts once, on its end date.

Use **Log study time** to add an unplanned session to your calendar as a completed study task. Choose a future date to plan a session instead.

![Study time and recent notes](images/study-en.png)

In **Today**, hover over a task and select **Add a note**. Save it as a study note or open **Study notes** from the sidebar. From a note select **Schedule a review**, choose a date, time and reminder, and save. The task links back to the note.

## Plan a 45-minute task

Create or edit a task, choose **45 minutes** under **Estimated effort** and save. New tasks still default to 1 hour. Changing the app language or restarting the app keeps your saved estimate.

## Read a quotation in Reminders

Open **Reminders** and choose **Another quote** next to the verse, even if there are no pending reminders. This records your reading position without opening another window, playing a sound, sending a notification or changing a task. Scheduled reminders still follow your preferences.

The Chinese and English views share all 366 selections. Change language to compare the two versions of a line. The app keeps your place across restarts and carries over your progress through the previous 120 entries.

[Read all 366 selections and follow the links to the originals](reminder-copy.en.md).

## Follow the system date

Open the desktop widget and switch between the daily and weekly lists. The widget checks the local Windows date at midnight and again after your computer wakes up.

- **Follow today** updates each day. Weekly lists roll over on Monday.
- **Preview** lets you browse another day with the arrows or date picker. The preview ends at midnight or when the app restarts.
- **Fixed date** keeps the selected date until you use **Unpin date** or **Today**.

A date previously viewed in a legacy version returns to the default follow mode after upgrading. Pinning affects task lists. Countdown values always use the current local date.

## Countdowns, birthdays and anniversaries

1. Select **Important dates → New date**. You can also start from an existing project or task to keep it linked.
2. Enter a name, type and date. Birthdays and anniversaries repeat annually by default. A repeating February 29 uses February 28 in non-leap years.
3. Select one or more reminder days. For example, choose the day of an exam and one and seven days in advance, all at 9 am. Clear all reminder days to display the date without alerts.
4. Select **Show on desktop widget** and save. The widget shows up to three dates. When there are more, use **View all important dates**.

The app must be running to display reminders. If you miss several reminders during sleep, the app catches up with the most recent applicable reminder for each date. Deleting an important date keeps the linked task and project.

## Ask the assistant

Press Enter to send a request, or Shift+Enter to add a line. Click a previous message to edit it. Closing the assistant clears the conversation.

| Example | Result |
| --- | --- |
| Schedule English class tomorrow at 3 pm for 2 hours | Draft a task with the date, time and duration filled in |
| Move it to 4 pm | Revise the unsaved draft in the same conversation |
| Team meeting every Monday at 9 am for 3 months | Create a weekly series with an editable end date |
| Create exam countdown for 2027-06-15 | Open an important date draft |
| Move English class tomorrow to 8 pm | Choose a matching task to review the change |
| Find pending tasks this week | Search beyond the current calendar view |
| Delete gym next week | Select the matching tasks to delete and confirm |

![An English task draft in the assistant](images/assistant-en.png)

Review and save drafts in the editor. Search includes task titles and descriptions, note titles, text and tags, projects, and important dates. Batch completion and deletion match task titles and filters, so a keyword in a note cannot select an unrelated task for deletion. A preview expires after ten minutes. If selected tasks change, repeat the search before confirming.

## Weekly review

Weeks run Monday through Sunday. On Monday or the next launch, the app archives the previous week locally. It keeps up to 104 weeks. A dot beside **Weekly review** marks an unread review. Use the arrows or select a date to change the week.

![Weekly review with estimated and logged time](images/weekly-review-en.png)

- **Completion rate** uses tasks due in the selected week. A task running from Friday to the following Tuesday counts once in the second week. A shared task may appear under multiple projects but counts only once in totals.
- **Completions** counts unique tasks marked complete during the week. Future tasks completed in bulk and older tasks without completion timestamps are reported separately.
- **Time logged** comes from actual minutes entered in the task editor or the study log. Empty entries are excluded. An explicit zero is preserved.
- **Plan for next week** opens a draft starting next Monday, relative to today. The original duration and multi-day span are preserved. Review or change the date before saving.
- **Recalculate with current status** leaves the original archive intact. The archive keeps totals and task IDs. Deleted tasks appear only in totals. Project progress uses current project links.
- **Save to notebook** creates one linked work note for that week. Selecting it again opens the saved note so your edits are preserved. **Export review** saves the current report as Markdown.

### Get advice on specific tasks

From 1.9.0 onward, choose a week in **Weekly review** and select **AI summary**. If AI is off, [set up a model](#choose-an-ai-model) first. Each preview starts with the week’s dates and totals. Add details that help answer your question.

| Topic | Details to include | Example question |
| --- | --- | --- |
| Time estimates | Task titles and time | Which two tasks ran furthest over their estimates? How much time should I allow for each next time? |
| Priorities | Task titles and time, descriptions and project names | I have 90 minutes on Monday. Which two unfinished tasks should I tackle first, why, and what is the first step for each? |
| Study and revision | Linked notes or notes created that week | Which ideas in my notes still need checking? Suggest a 20-minute review exercise. |

![Selecting details, asking a question and previewing a weekly review](images/review-sharing-en.png)

Task details come from tasks due in the selected week. For an archived week, completion status comes from that week’s report. Titles, descriptions, project links and note text reflect the current records. Log actual time on the tasks you want to compare with your estimates.

Both note options include titles and text. **Linked notes** are directly linked to the selected week’s tasks, even if written in another week. Sharing a project alone does not qualify a note. **Notes created that week** can include notes with no linked tasks. A note matching both options is included only once. Saved weekly reviews are excluded.

Check the destination, model, question and entries before confirming. Long text may be shortened and some entries may be omitted when the request is full. Removing an entry from the preview leaves your records and weekly totals unchanged. If a note still qualifies on its own, remove it separately. Names mentioned in a question, description or note are part of the text you share.

Previewing or cancelling sends no report. The model suggests next steps without changing your calendar. Your selections and question reset each time you open the dialog. Automatic reviews send only the week’s dates and totals.

## Choose an AI model

Everyday scheduling, search and weekly statistics work offline. To use a model such as GPT for a more complex request, follow these steps.

1. Open **Settings & backup → Model settings** and turn on **Enable AI**. You can also press **⌘J / Ctrl+J** and open **Model settings** in the assistant.
2. Select **OpenAI · GPT**. Keep GPT-5.4 mini or choose another model. Orange Schedule fills in the endpoint.
3. Select **Get API key** to open the provider’s website. Paste just the key into **API key**. Keep it out of chat messages and GitHub issues.
4. Select **Save and test** to send a short test message. A failed test leaves your previous settings intact. **Save settings** saves directly without sending a request.
5. Press **⌘J / Ctrl+J**, type “Schedule English class tomorrow at 3 pm”, select **Use AI for this message**, and send. Review the draft before saving. For a weekly summary, go to **Weekly review → AI summary**.

![Provider, model and API key settings](images/model-settings-en.png)

If the only value you can copy in the OpenAI list is a `Track ID`, it cannot authenticate an API request. If you no longer have the full key, open [API Keys](https://platform.openai.com/api-keys), select **Create new secret key**, then copy the full key in the dialog and store it securely. [OpenAI’s guide to API keys](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)

| Provider | Default model | Official guide |
| --- | --- | --- |
| OpenAI · GPT | GPT-5.4 mini | [Model](https://developers.openai.com/api/docs/models/gpt-5.4-mini) · [API keys](https://platform.openai.com/api-keys) |
| DeepSeek | DeepSeek Flash | [First API call](https://api-docs.deepseek.com/) |
| Qwen · Beijing | Qwen Plus | [Alibaba Cloud Beijing endpoint and keys](https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope) |
| Zhipu · GLM | GLM-4.7 | [Standard API](https://docs.bigmodel.cn/cn/api/introduction) |
| SiliconFlow | DeepSeek V4 Flash | [Chat Completions](https://docs.siliconflow.cn/docs/api/chat-completions-post) |

**If a test fails**, check the provider and region associated with the key, model access, and remaining quota. Providers may charge for API use. When switching providers, enter the new provider’s key and opt back into automatic summaries if desired. To change models at the same endpoint, leave the key blank to keep it.

**For an unlisted model**, choose **Enter model ID**. To use another provider, region or local server, choose **Custom endpoint** and enter the full Chat Completions URL and model ID. Remote endpoints require HTTPS. Local servers can use addresses such as `http://127.0.0.1:1234/v1/chat/completions`. Use the port and path your server provides. Leave the key blank if your server accepts unauthenticated requests.

## What gets sent to the model

| Explicitly selected feature | What is sent |
| --- | --- |
| Use AI for this message | Your current message, local date and the expected instruction format. The next message defaults to offline mode |
| AI summary | Dates, category totals, completion statistics and time totals for the selected week, plus any question and details included in this request’s preview |
| Generate an AI summary each week | A separate opt-in. Starting next week, the app tries once a week to send dates and totals for the previous week only. It sends no question, individual entries or older reports |

Your provider may retain text you send. Remove sensitive details before confirming. The app matches tasks, validates proposed changes and saves them locally. If the provider fails, offline features remain available.

Model settings are stored in `model-settings.json` with an OS-encrypted key. Changing the endpoint clears the old key. JSON backups exclude provider settings and credentials. They include important dates, task history, weekly archives and saved notes. Review their contents before sharing.
