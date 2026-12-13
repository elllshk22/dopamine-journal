(function (root) {
  'use strict';
  const DAY = 86400000;

  function stamp(key) {
    if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return NaN;
    const value = Date.parse(key+'T00:00:00Z');
    return Number.isFinite(value) && new Date(value).toISOString().slice(0,10) === key ? value : NaN;
  }

  function history(periods) {
    const starts = [...new Set(periods.map(item => item.start).filter(key => Number.isFinite(stamp(key))))].sort();
    return starts.slice(1).map((end,index) => ({
      start:starts[index],end,days:(stamp(end)-stamp(starts[index]))/DAY
    }));
  }

  function estimate(periods) {
    const rows = history(periods).slice(-6);
    if (rows.length < 3) return null;
    const days = rows.map(row => row.days).sort((a,b) => a-b);
    const middle = Math.floor(days.length/2);
    const typical = days.length%2 ? days[middle] : Math.round((days[middle-1]+days[middle])/2);
    const last = stamp(rows.at(-1).end);
    const key = value => new Date(last+value*DAY).toISOString().slice(0,10);
    return {date:key(typical),earliest:key(days[0]),latest:key(days.at(-1)),sample:days.length};
  }

  function validatePeriod(period, other, today) {
    if (!Number.isFinite(stamp(period.start)) || period.start > today) return 'Укажи сегодняшнюю или прошедшую дату начала.';
    if (period.end && (!Number.isFinite(stamp(period.end)) || period.end < period.start || period.end > today)) {
      return 'Укажи дату окончания между датой начала и сегодняшним днём.';
    }
    const finish = period.end || period.start;
    if (other.some(item => item.start <= finish && (item.end || item.start) >= period.start)) return 'Этот период пересекается с существующей записью.';
    return '';
  }

  const api = {stamp,history,estimate,validatePeriod};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JournalCycle = api;
})(globalThis);
