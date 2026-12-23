'use strict';
const { isDateKey } = require('./task-dates.js');
const { localDay } = require('./important-dates.js');

const pad = value => String(value).padStart(2, '0');
const dayAt = (key, offset = 0) => {
  const d = new Date(key + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + offset);
  return d;
};
const asKey = d => d.toISOString().slice(0, 10);
const plus = (key, n) => asKey(dayAt(key, n));
function monthShift(day, count) {
  const d = dayAt(day);
  const date = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + count);
  const last = new Date(d);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  d.setUTCDate(Math.min(date, last.getUTCDate()));
  return asKey(d);
}
const weekdays = ['一', '二', '三', '四', '五', '六', '日', '天'];
const numberChars = '0-9零〇一二两三四五六七八九十百';
function number(text) {
  if (/^\d+$/.test(text)) return Number(text);
  const digits = text.replace(/两/g, '二').replace(/〇/g, '零').replace(/[零一二三四五六七八九]/g, d => '零一二三四五六七八九'.indexOf(d));
  if (/^\d+$/.test(digits)) return Number(digits);
  const m = digits.match(/^(?:(\d)百)?0?(?:(\d?)十)?(\d)?$/);
  if (!m) return NaN;
  return Number(m[1] || 0) * 100 + (m[2] !== undefined ? Number(m[2] || 1) * 10 : 0) + Number(m[3] || 0);
}
const num = '(' + '[' + numberChars + ']{1,4})';
const absolute = new RegExp('(?:(' + '[' + numberChars + ']{4}年|今年|明年|后年))?' + num + '月' + num + '(?:日|号)?');
const clock = new RegExp('(凌晨|早上|早晨|上午|中午|下午|傍晚|晚上|今晚|明晚|明早)?\\s*' + num +
  '(?:[:：](\\d{1,2})|[点时](?:钟|半|一刻|三刻|(' + '[' + numberChars + ']{1,3})分?)?)\\s*(am|pm)?', 'i');
const duration = new RegExp('(?:学习(?=' + '[' + numberChars + ']+个?小时)|持续|时长|用时|预计|共|用)?\\s*' + num + '(?:个)?(半小时|小时|分钟)(?:半)?');
const lead = new RegExp('提前\\s*' + num + '\\s*(分钟|小时|天)\\s*(?:提醒我?|通知我?)?');
const lengthRule = new RegExp('(?:持续|连续|重复|共|为期|坚持)\\s*' + num + '(?:个)?(月|周|星期|天)');
const clean = text => text.replace(/^[\s，,。！!？?、:：]+|[\s，,。！!？?、:：]+$/g, '').replace(/\s+/g, ' ').trim();
function calendarDate(year, month, day, today) {
  const implicit = year === undefined;
  let y = year ?? Number(today.slice(0, 4));
  let result = String(y).padStart(4, '0') + '-' + pad(month) + '-' + pad(day);
  if (implicit && result < today) result = String(++y).padStart(4, '0') + result.slice(4);
  if (implicit && month === 2 && day === 29) {
    while (y < 9999 && !isDateKey(result)) result = String(++y).padStart(4, '0') + '-02-29';
  }
  if (!isDateKey(result) || result < '0001-01-01') throw Error('请选择有效日期');
  return result;
}
function extractDay(text, today, range = false) {
  const monday = plus(today, -(dayAt(today).getUTCDay() + 6) % 7);
  function result(match, from, to = from, weekly = false) {
    return { text: clean(text.replace(match[0], ' ')), from, to, weekly };
  }
  let m = text.match(/(?:^|[^\d])(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/);
  if (m) return result([m[0].replace(/^[^\d]/, '')], calendarDate(+m[1], +m[2], +m[3], today));
  m = text.match(absolute);
  if (m) {
    const year = !m[1] ? undefined : m[1].length === 2 ? Number(today.slice(0, 4)) + ['今年','明年','后年'].indexOf(m[1]) : number(m[1].slice(0, -1));
    return result(m, calendarDate(year, number(m[2]), number(m[3]), today));
  }
  m = text.match(/(上|下下|下|本|这|每)?(?:周|星期|礼拜)([一二三四五六日天])/);
  if (m) {
    let day = plus(monday, ({ 上: -7, 下下: 14, 下: 7 }[m[1]] || 0) + Math.min(weekdays.indexOf(m[2]), 6));
    if (day < today && (!m[1] || m[1] === '每')) day = plus(day, 7);
    return result(m, day, day, m[1] === '每');
  }
  const words = { 前天:-2, 昨天:-1, 今天:0, 今日:0, 明天:1, 明日:1, 后天:2, 大后天:3, yesterday:-1, today:0, tomorrow:1 };
  m = text.match(/大后天|前天|昨天|今天|今日|明天|明日|后天|\b(?:yesterday|today|tomorrow)\b/i);
  if (m) return result(m, plus(today, words[m[0].toLowerCase()]));
  m = text.match(new RegExp(num + '天([后前])'));
  if (m) return result(m, plus(today, number(m[1])*(m[2] === '后' ? 1 : -1)));
  if (range) {
    m = text.match(new RegExp('(最近|过去|近|未来|接下来)' + num + '天'));
    if (m) {
      const n = number(m[2]);
      if (!Number.isInteger(n) || n < 1 || n > 3650) throw Error('请检查持续时间');
      return /未来|接下来/.test(m[1]) ? result(m,today,plus(today,n-1)) : result(m,plus(today,1-n),today);
    }
    m = text.match(/(?:最近|过去|近)(?:一|1)个?月|(?:最近|过去|近)30天|\blast 30 days\b/i);
    if (m) return result(m, plus(today, -29), today);
    m = text.match(/(本|这|上|下)(?:个)?(周|星期|月)|\b(this|last|next) (week|month)\b/i);
    if (m) {
      const shift = /上|last/i.test(m[0]) ? -1 : /下|next/i.test(m[0]) ? 1 : 0;
      const month = /月|month/i.test(m[0]);
      const from = month ? monthShift(today.slice(0, 8) + '01', shift) : plus(monday, shift * 7);
      return result(m, from, month ? plus(monthShift(from, 1), -1) : plus(from, 6));
    }
  }
  return { text };
}
function extractTime(text) {
  const m = text.match(clock) || text.match(/\b()(\d{1,2})()()\s*(am|pm)\b/i);
  if (!m) return { text };
  let hour = number(m[2]);
  const period = m[1] || m[5] || '';
  const minute = m[3] ? +m[3] : m[4] ? number(m[4]) : m[0].includes('半') ? 30 : m[0].includes('一刻') ? 15 : m[0].includes('三刻') ? 45 : 0;
  if (/下午|傍晚|晚上|今晚|明晚|pm/i.test(period) && hour < 12) hour += 12;
  if (period === '中午' && hour >= 1 && hour <= 6) hour += 12;
  if (/凌晨|上午|am/i.test(period) && hour === 12) hour = 0;
  if (!Number.isInteger(hour) || hour > 23 || !Number.isInteger(minute) || minute > 59) throw Error('请选择有效时间');
  return { time: pad(hour) + ':' + pad(minute), text: clean(text.replace(m[0], ' ')) };
}
function splitRange(input, today) {
  // Extract the explicitly marked end before looking for the start. Otherwise
  // an absolute end such as "12月31日" could shadow a relative start like "明天".
  const parts = input.match(/^(.*?)(?:持续到|截至|截止到?|重复到|重复至|至|到)\s*((?:(?:[上下本这]?(?:周|星期|礼拜)[一二三四五六日天])|(?:前|昨|今|明|大?后)[天日]|(?:今|明|后)年|[0-9零〇一二两三四五六七八九十]{1,4}[年月./-]).*)$/);
  if (!parts) return { text:input };
  const start = extractDay(parts[1], today);
  if (!start.from && !/持续|截至|截止|重复|每天|每日|工作日|每周/.test(input)) return { text:input };
  const end = extractDay(parts[2], /^(?:[本这下上今明后昨前]|大后)/.test(parts[2]) ? today : start.from || today);
  if (!end.from) return { text:input };
  return { text:clean(parts[1] + ' ' + end.text), end:end.from };
}
function filters(input, today, tasksOnly = false) {
  const range = splitRange(input, today);
  const day = extractDay(range.text, today, true);
  const parsed = extractTime(day.text);
  let text = parsed.text;
  const f = {};
  if (day.from) { f.from = day.from; f.to = range.end || day.to; }
  if (parsed.time) f.at = parsed.time;
  else {
    const period = text.match(/早上|上午|中午|下午|晚上|夜里|凌晨|\b(?:morning|afternoon|evening)\b/i);
    if (period) {
      f.period = /凌晨/.test(period[0]) ? 'night' : /早上|上午|morning/i.test(period[0]) ? 'morning' :
        /中午|下午|afternoon/i.test(period[0]) ? 'afternoon' : 'evening';
      text = text.replace(period[0],' ');
    }
  }
  const has = pattern => {
    if (!pattern.test(text)) return false;
    text = text.replace(pattern, ' ');
    return true;
  };
  if (has(/未完成|没(?:有)?完成|还没做完|要做|待办|\b(?:unfinished|pending|incomplete)\b/i)) f.status = 'pending';
  else if (has(/已(?:经)?完成|完成(?=的)|已办|\b(?:done|completed)\b/i)) f.status = 'done';
  else if (has(/逾期|过期|\boverdue\b/i)) f.status = 'overdue';
  if (!tasksOnly && has(/学习笔记/)) { f.scope = 'notes'; f.noteType = 'study'; }
  else if (!tasksOnly && has(/工作记录|项目经验/)) { f.scope = 'notes'; f.noteType = 'work'; }
  else if (!tasksOnly && has(/笔记|知识记录|\bnotes?\b/i)) f.scope = 'notes';
  else if (!tasksOnly && has(/重要日期|倒计时|还有多少天|还剩多少天|还有几天|还剩几天|还有多久|\bcountdowns?\b/i)) f.scope = 'dates';
  else if (!tasksOnly && has(/生日|纪念日|\bbirthdays?\b|\banniversar(?:y|ies)\b/i)) {
    f.scope = 'dates'; f.kind = /生日|birthday/i.test(input) ? 'birthday' : 'anniversary';
  }
  else if (!tasksOnly && has(/项目|\bprojects?\b/i)) f.scope = 'projects';
  else if (tasksOnly || f.status || f.at || f.period || /计划|日程|安排|任务|\btasks?\b/i.test(text)) f.scope = 'tasks';
  text = text.replace(/还有多少天|还剩多少天|还有什么|还有哪些|有哪些|有多少|多少|什么/g, ' ').trim();
  if (f.scope === 'dates' && /生日|纪念日/.test(text)) {
    f.kind = text.includes('生日') ? 'birthday' : 'anniversary';
    text = text.replace(/生日|纪念日/g, ' ');
  }
  if (f.scope === 'tasks' || !f.scope) {
    const category = text.match(/(工作|学习|生活)(?:分类|类|方面|相关)?(?=\s*(?:的|[计日任安]|$))/);
    if (category && (category.index === 0 || /[的\s]/.test(text[category.index-1]))) {
      f.category = ({ 工作:'work', 学习:'study', 生活:'life' })[category[1]];
      f.scope = 'tasks';
      text = text.replace(category[0], ' ');
    }
  }
  text = text.replace(/帮我|请|给我|查询|搜索|查找|查一下|查查|看看|查看|列出|显示|找出(?:来)?|有没有|有什么|有哪些|什么|所有|全部|哪些|距离|还有多久|还有几天|还剩几天|计划|日程|任务|安排|事项|相关的?|一下|[？?]/g, ' ')
    .replace(/\b(show|search|find|list|all|tasks?|for|on|at|my|the|me|schedule)\b/gi, ' ');
  f.query = clean(text).replace(/^(?:(?:把|将|的|到|找|查|我|有|从|在)\s*)+|(?:\s*(?:的|吗|呢|了|有|还有))+$/g, '').trim();
  return f;
}
function scheduleFields(input, today, isDate, editing) {
  const range = isDate || editing ? { text:input } : splitRange(input, today);
  let text = range.text.replace(/提前半(?:个)?小时/g,'提前30分钟');
  const f = {};
  if (/不提醒|无需提醒|\bno reminder\b/i.test(text)) {
    text = text.replace(/不提醒|无需提醒|\bno reminder\b/i, '');
    if (isDate) f.offsets = [];
    else f.reminder = -1;
  } else {
    const m = text.match(lead);
    if (m) {
      text = text.replace(m[0], '');
      if (isDate) {
        if (m[2] !== '天') throw Error('重要日期请用天数设置提前提醒');
        f.offsets = [0, number(m[1])];
      } else f.reminder = number(m[1]) * (m[2] === '天' ? 1440 : m[2] === '小时' ? 60 : 1);
    }
  }
  if (!isDate) {
    const m = text.match(duration) || text.match(/\b(?:for\s+)?(\d+)\s*(minutes?|mins?|hours?|hrs?)\b/i);
    if (m) {
      text = text.replace(m[0], ' ');
      f.duration = number(m[1]) * (/分钟|min/i.test(m[2]) ? 1 : 60) + (m[0].includes('半') ? 30 : 0);
    } else if (/(?:持续|用时|共)?半(?:个)?小时/.test(text)) {
      f.duration = 30;
      text = text.replace(/(?:持续|用时|共)?半(?:个)?小时/, ' ');
    }
  }
  const length = text.match(lengthRule);
  if (length) text = text.replace(length[0], ' ');
  const day = extractDay(text, today);
  const parsed = extractTime(day.text);
  text = parsed.text;
  if (parsed.time) {
    f.time = parsed.time;
    const interval = text.match(/^(.*?)(?:到|至|[-~—])\s*((?:凌晨|上午|下午|中午|早上|晚上)?[0-9零〇一二两三四五六七八九十]+(?:[:：点时]).*)$/);
    if (!isDate && interval) {
      const end = extractTime(interval[2]);
      if (end.time) {
        const minutes = value => +value.slice(0, 2) * 60 + +value.slice(3);
        let endMinute = minutes(end.time);
        const startMinute = minutes(parsed.time);
        if (endMinute < 720 && startMinute >= 720 && endMinute + 720 > startMinute) endMinute += 720;
        if (endMinute <= startMinute) throw Error('请检查持续时间');
        f.duration = endMinute - startMinute;
        text = clean(interval[1] + ' ' + end.text);
      }
    }
  }
  if (day.from) f.date = day.from;
  if (!editing && !isDate) {
    if (day.weekly || /每周|每星期/.test(text)) f.repeat = 'weekly';
    else if (/工作日/.test(text)) f.repeat = 'weekdays';
    else if (/每天|每日/.test(text)) f.repeat = 'daily';
    if (f.repeat) text = text.replace(/每(?:个)?工作日|工作日|每天|每日|每星期|每周|重复/g, '');
    if (f.repeat && !f.date) f.date = today;
    if (length) {
      const count = number(length[1]);
      if (!(count > 0 && count <= 10000)) throw Error('请检查持续时间');
      const start = f.date || today;
      const end = length[2] === '月' ? plus(monthShift(start, count), -1) : plus(start, count * (length[2] === '天' ? 1 : 7) - 1);
      if (f.repeat) f.until = end;
      else f.endDate = end;
    } else if (f.repeat) f.until = plus(f.date, f.repeat === 'weekly' ? 27 : 29);
    if (range.end) f[f.repeat ? 'until' : 'endDate'] = range.end;
    const until = !range.end && text.match(/(?:到|截至|截止到?|持续到|重复至|至)\s*(.+)/);
    if (until) {
      const end = extractDay(until[1], /^(?:本|这|下|上|今|明|后|昨)/.test(until[1]) ? today : f.date || today);
      if (end.from) {
        f[f.repeat ? 'until' : 'endDate'] = end.from;
        text = text.replace(until[0], ' ' + end.text);
      }
    }
  }
  if (isDate) {
    f.kind = /生日|birthday/i.test(text) ? 'birthday' : /纪念日|anniversary/i.test(text) ? 'anniversary' :
      /项目节点|里程碑|milestone/i.test(text) ? 'milestone' : 'countdown';
    if (/每年/.test(text)) f.annual = true;
    text = text.replace(/倒计时|每年|\bcountdown\b/gi, '');
  }
  text = text.replace(/(?:新建|创建|添加|新增|安排|设置)(?:一个|一项)?(?:计划|日程|任务)\s*[:：]?/g, ' ')
    .replace(/(?:帮我|给我|请|提醒我|新建|新增|增加|安排|创建|添加|设置|一个|一项|记下|记录一下|定个|设个)/g, ' ')
    .replace(/\b(?:add|create|schedule|plan|at|on|for|a|an|set|up)\b/gi, ' ');
  const title = clean(text).replace(/^(?:在|从|的|去|起)\s*|\s*(?:的?(?:开始|提醒|计划|日程|任务)|的)$/g, '').trim();
  if (title && !editing) f.title = title;
  return f;
}
function parseRequest(input, today = localDay(new Date())) {
  const text = clean(input.normalize('NFKC'))
    .replace(/\bevery\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi, (_, day) =>
      ' 每周' + weekdays[['mon','tue','wed','thu','fri','sat','sun'].indexOf(day.slice(0,3).toLowerCase())] + ' ')
    .replace(/\b(?:every day|daily)\b/gi,' 每天 ').replace(/\b(?:every weekday|weekdays)\b/gi,' 每个工作日 ')
    .replace(/\bfor (\d+) (weeks?|months?|days?)\b/gi, (_, count, unit) => ' 持续' + count + ({w:'周',m:'月',d:'天'}[unit[0].toLowerCase()]))
    .replace(/明晚/g,'明天晚上').replace(/明早/g,'明天早上').replace(/今晚/g,'今天晚上');
  const prefix = text.replace(/^(?:(?:麻烦|请|帮我|给我|请你|把|将)\s*)+/, '');
  const suffix = prefix.match(/^(.*?)(?:标记为|设为|标为)?(已完成|删掉|删除)$/);
  const batch = prefix.match(/^(删除|删掉|移除|取消|完成|标记完成|delete\b|remove\b|complete\b)\s*(.*)/i) ||
    (suffix && !/搜索|查找|查询|查看|有哪些|哪些/.test(prefix) && [suffix[0], suffix[2], suffix[1]]);
  if (batch && !/^(已完成|完成)(?:了|的|哪些|情况)/.test(prefix)) {
    return { action: /完成|complete/i.test(batch[1]) ? 'complete' : 'delete', ...filters(batch[2], today, true) };
  }
  const shift = prefix.replace(/半(?:个)?小时/g,'30分钟').match(new RegExp('^(.*?)(往后推|推迟|延后|往后挪|往前挪|提前)' + num + '(?:个)?(分钟|小时|天)$'));
  if (shift) {
    const sign = /提前|往前/.test(shift[2]) ? -1 : 1;
    return { action:'move', ...filters(shift[1],today,true), shift:sign * number(shift[3]) * ({分钟:1, 小时:60, 天:1440}[shift[4]]) };
  }
  const edit = prefix.match(/^(.*?)(?:改到|挪到|调整到|改为|修改为|改成|移到|推迟到|调到|提前到|改名为|重命名为)(.+)$/) ||
    prefix.match(/^(?:move|reschedule|rename)\s+(.+?)\s+to\s+(.+)$/i);
  if (edit) {
    const filter = filters(edit[1].replace(/^(?:修改|调整|更改)/,''), today, true);
    const changes = scheduleFields(edit[2], today, false, true);
    if (!Object.keys(changes).length || /改名为|重命名为|^rename /i.test(prefix)) changes.title = clean(edit[2]);
    return { action: 'move', ...filter, ...changes };
  }
  const wantsSearch = /搜索|查找|查询|找出|查看|查查|查一下|看看|列出|显示|还有多久|还剩几天|还有几天|有哪些|有没有|什么|哪些|多少|未完成|没有完成|已完成|所有|\b(?:find|search|show|list|pending|overdue)\b/i.test(text);
  const isDate = /倒计时|生日|纪念日|项目节点|里程碑|\b(?:countdown|birthday|anniversary|milestone)\b/i.test(text);
  const explicit = /新建|新增|增加|创建|添加|安排|提醒我|设置|记下|设个|定个|\b(?:add|create|schedule|plan)\b/i.test(text);
  if (!wantsSearch && !/^(?:修改|调整|更改|取消)/.test(prefix)) {
    const fields = scheduleFields(text, today, isDate, false);
    if (/安排$/.test(text) && !fields.time && !/创建|新增|新建|添加|设置/.test(text)) return { action:'search', ...filters(text, today) };
    if (explicit && !fields.date && /(?:本|这|上|下)(?:个)?(?:周|月|星期)/.test(text)) throw Error('请补充具体日期，例如下周三');
    if (explicit || (fields.title && (fields.time || fields.repeat || (isDate && fields.date)))) {
      return { action: isDate ? 'countdown' : 'create', ...fields };
    }
  }
  return { action: 'search', ...filters(text, today) };
}
module.exports = { parseRequest, plus, monthShift };
