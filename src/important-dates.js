(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./task-dates.js'));
  else root.ImportantDates = factory(root.WeeklightDates);
})(globalThis, function (dates) {
  'use strict';

  const kinds = { countdown: '倒计时', birthday: '生日', anniversary: '纪念日', milestone: '项目节点' };
  const colors = ['sage', 'apricot', 'lilac', 'blue', 'rose'];
  const icons = { calendar: '日历', cake: '蛋糕', heart: '爱心', flag: '旗帜', star: '星星', book: '书本' };
  const defaults = { countdown: 'calendar', birthday: 'cake', anniversary: 'heart', milestone: 'flag' };
  const two = n => String(n).padStart(2, '0');
  const localDay = date => [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join('-');
  const dayNumber = day => Date.parse(day + 'T00:00:00Z') / 86400000;
  const daysBetween = (from, to) => dayNumber(to) - dayNumber(from);

  function inYear(item, year) {
    if (!item.annual || year < Number(item.date.slice(0, 4)) || year > 9999) return null;
    const prefix = String(year).padStart(4, '0');
    const day = prefix + item.date.slice(4);
    return dates.isDateKey(day) ? day : prefix + '-02-28';
  }

  function nextOccurrence(item, today) {
    if (!item.annual || item.date >= today) return item.date;
    const year = Number(today.slice(0, 4));
    const current = inYear(item, year);
    return current >= today ? current : inYear(item, year + 1);
  }

  function onDay(item, date) {
    return item.annual ? inYear(item, Number(date.slice(0, 4))) === date : item.date === date;
  }

  function describe(item, today) {
    const occurrence = nextOccurrence(item, today) || item.date;
    const distance = daysBetween(today, occurrence);
    const elapsed = item.direction === 'since' && today >= item.date;
    const days = elapsed ? daysBetween(item.date, today) : Math.abs(distance);
    const label = elapsed && days > 0 ? '已经 {count} 天' :
      distance === 0 ? '今天' : distance < 0 ? '已过 {count} 天' : '还有 {count} 天';
    return { item, occurrence, distance, days, label };
  }

  function formatCount(info, translate, value = info.days) {
    const singular = { '已经 {count} 天': '已经 1 天', '还有 {count} 天': '还有 1 天', '已过 {count} 天': '已过 1 天' };
    if (info.days === 1 && singular[info.label]) return translate(singular[info.label]).replace('1', value);
    return translate(info.label, { count: value });
  }
  function ordered(items, today) {
    return items.map(item => describe(item, today)).sort((a, b) => {
      if ((a.distance < 0) !== (b.distance < 0)) return a.distance < 0 ? 1 : -1;
      return Math.abs(a.distance) - Math.abs(b.distance) || a.item.title.localeCompare(b.item.title);
    });
  }

  // Compare local wall times, so daylight saving changes never turn a calendar day into 23/25 hours.
  function latestAlert(item, now) {
    if (!item.offsets.length) return null;
    const today = localDay(now);
    const occurrence = nextOccurrence(item, today);
    if (!occurrence || occurrence < today) return null;
    const remaining = daysBetween(today, occurrence);
    const localTime = two(now.getHours()) + ':' + two(now.getMinutes());
    // Offsets are sorted ascending. After sleep, send only the most recent missed alert.
    for (const offset of item.offsets) {
      if (remaining > offset || (remaining === offset && item.time > localTime)) continue;
      const day = new Date((dayNumber(occurrence) - offset) * 86400000).toISOString().slice(0, 10);
      const stamp = day + 'T' + item.time;
      if (stamp <= (item.notifiedThrough || '') || stamp < item.alertsFrom) return null;
      return { id: item.id, occurrence, offset, stamp };
    }
    return null;
  }

  function pendingAlerts(state) {
    const items = new Map(state.importantDates.map(item => [item.id, item]));
    return state.history.filter(entry => !entry.dismissed && items.has(entry.importantDateId))
      .map(entry => ({ entry, item: items.get(entry.importantDateId) })).reverse();
  }

  return { kinds, colors, icons, defaults, localDay, daysBetween, nextOccurrence, inYear, onDay, describe, formatCount, ordered, latestAlert, pendingAlerts };
});
