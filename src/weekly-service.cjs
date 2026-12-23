'use strict';
const { isDeepStrictEqual } = require('node:util');
const weekly = require('./weekly-review.js');
const { localDay } = require('./important-dates.js');

function createWeeklyService({ getState, change, ai, now = () => new Date(), reportError }) {
  let lastDay = '';
  function generate(report) {
    const language = getState().settings.language === 'en' ? 'English' : 'Simplified Chinese';
    const prompt = [
      'Write a short personal weekly review in '+language+' using only the aggregate metrics provided.',
      'Use plain text. Give one concrete observation and one achievable suggestion. No invented activities, names or reasons.',
      'due counts tasks ending that week. done is their completion status. completed counts distinct documented completion actions, not due tasks.',
      'futureBulk counts future tasks marked complete in advance and is excluded from completed.',
      'planned is estimated minutes. actual is minutes entered manually for recorded tasks only. Missing actual time is unknown, never zero.',
      'undated is the number of completed tasks lacking a completion timestamp. Do not date those completions.',
      'Never present the current partial week as finished. Use at most 150 words.'
    ].join(' ');
    const counters = weekly.forModel(report);
    return ai.generate(prompt,JSON.stringify({...counters, inProgress:localDay(now()) <= counters.weekEnd}),650);
  }
  async function summarize(start, live) {
    const today = localDay(now());
    if (!weekly.validWeek(start) || start > today || typeof live !== 'boolean') throw Error('请选择有效的周次');
    const report = weekly.forWeek(getState(),start,today,live);
    const text = await generate(report);
    const current = weekly.forWeek(getState(),start,localDay(now()),live);
    if (!isDeepStrictEqual(weekly.forModel(report),weekly.forModel(current))) throw Error('统计已变化，请重新生成总结');
    return text;
  }
  async function refresh(force = false) {
    const time = now();
    const today = localDay(time);
    if (!force && today === lastDay) return;
    lastDay = today;
    const copy = { ...getState() };
    try {
      if (weekly.archive(copy,time)) change(next => { next.weeklyReviews = copy.weeklyReviews; });
    } catch (error) { reportError(error); return; }
    const start = weekly.addDays(weekly.monday(today),-7);
    const report = getState().weeklyReviews.find(item=>item.start===start);
    if (!report || report.aiText || (!report.doneIds.length && !report.pendingIds.length &&
        !Object.values(report.metrics).some(Boolean))) return;
    try {
      if (!ai.reserveWeekly(start)) return;
      const text = await generate(report);
      if (!ai.status().weekly || !isDeepStrictEqual(report,getState().weeklyReviews.find(item=>item.start===start))) return;
      change(next=>{ next.weeklyReviews.find(item=>item.start===start).aiText = text; });
    } catch (error) {
      // One attempt per closed week. Failure leaves the offline archive intact.
      reportError(error);
    }
  }
  return { refresh, summarize };
}
module.exports = { createWeeklyService };
