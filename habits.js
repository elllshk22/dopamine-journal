(function (root) {
  'use strict';
  function dayKey(date) {
    return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  }

  function offset(date, days) {
    const value = new Date(date);
    value.setDate(value.getDate()+days);
    return value;
  }

  function ordinal(date) {
    return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
  }

  function scheduled(habit,date,rest) {
    const key = dayKey(date);
    if (habit.archived || (rest?.from <= key && key <= rest?.to)) return false;
    const schedule = habit.schedule ?? ['daily','1,3,5','every2','6'][habit.base] ?? 'manual';
    if (schedule === 'daily') return true;
    if (schedule === 'every2') return ordinal(date)%2 === 0;
    if (schedule === 'interval') {
      const first = new Date(habit.start+'T12:00:00');
      const elapsed = ordinal(date)-ordinal(first);
      return elapsed >= 0 && elapsed%habit.interval === 0;
    }
    if (schedule === 'dates') return habit.dates?.includes(key) ?? false;
    return schedule.split(',').includes(String(date.getDay()));
  }

  function prepare(data, habits, from, through, makeTask) {
    const today = dayKey(from);
    const activeHabits = new Map(habits.map(item => [item.id,item]));
    const keys = new Set(Object.keys(data.tasks).filter(key => key >= today));
    for (let date = from; date <= through; date = offset(date,1)) keys.add(dayKey(date));
    let changed = false;
    for (const key of keys) {
      const date = new Date(key+'T12:00:00');
      if (!Number.isFinite(date.getTime())) continue;
      const previous = data.tasks[key] || [];
      const tasks = [];
      const represented = new Set();
      for (const original of previous) {
        const habit = activeHabits.get(original.template);
        // Старые базовые автозадачи имеют номер привычки; ручные задачи его не имеют.
        const automatic = original.automatic ?? (Number.isInteger(original.i) && original.template === 'base'+original.i);
        if (!automatic || original.done || original.skipped || original.customized) {
          tasks.push(original);
          if (original.template) represented.add(original.template);
          continue;
        }
        if (!habit || represented.has(habit.id) || !scheduled(habit,date,data.rest) || data.habitExceptions?.[key]?.includes(habit.id)) continue;
        const next = makeTask(habit);
        const updated = {...original, ...next};
        tasks.push(JSON.stringify(updated) === JSON.stringify(original) ? original : updated);
        represented.add(habit.id);
      }
      for (const habit of habits) {
        if (!represented.has(habit.id) && !data.habitExceptions?.[key]?.includes(habit.id) && scheduled(habit,date,data.rest)) {
          tasks.push(makeTask(habit));
          represented.add(habit.id);
        }
      }
      if (tasks.length !== previous.length || tasks.some((task,index) => task !== previous[index])) {
        data.tasks[key] = tasks;
        changed = true;
      }
    }
    return changed;
  }

  function quota(habit, date, data) {
    const weekly = habit.schedule === 'weeklyQuota';
    if (!weekly && habit.schedule !== 'monthlyQuota') return null;
    const start = weekly ? offset(date,-(date.getDay()+6)%7) : new Date(date.getFullYear(),date.getMonth(),1,12);
    const end = weekly ? offset(start,6) : new Date(date.getFullYear(),date.getMonth()+1,0,12);
    const desired = Math.min(weekly ? 7 : 31,Math.max(1,Math.trunc(Number(habit.quota) || 1)));
    const from = dayKey(start), through = dayKey(end);
    const configured = habit.quotaSince || from;
    const goal = Math.min(desired, Array.from({length:ordinal(end)-ordinal(start)+1},(_,i) => dayKey(offset(start,i)))
      .filter(key => key >= configured && !onRest(data,key)).length);
    let count = 0;
    for (let cursor = start; cursor <= date && cursor <= end; cursor = offset(cursor,1)) {
      const key = dayKey(cursor);
      if (key >= configured && data.tasks[key]?.some(task => task.template === habit.id && task.done)) count++;
    }
    return {start,end,from,through,count,goal,weekly};
  }

  function onRest(data,key) {
    return [data.rest,...(data.restHistory ?? [])].some(rest => rest?.from <= key && key <= rest?.to);
  }

  function history(habit, date, data) {
    const progress = quota(habit,date,data);
    const today = dayKey(date);
    const occurrences = Object.entries(data.tasks).filter(([key,tasks]) => key <= today && tasks.some(task => task.template === habit.id)).sort(([a],[b]) => a.localeCompare(b));
    if (progress) {
      const first = habit.quotaSince || occurrences[0]?.[0] || progress.from;
      const start = new Date(first+'T12:00:00');
      if (!Number.isFinite(start.getTime())) return {current:0,best:0};
      const rows = [];
      let cursor = quota(habit,start,data).start;
      while (dayKey(cursor) <= today) {
        const window = quota(habit,cursor,data);
        const period = quota(habit,window.from === progress.from ? date : window.end,data);
        if (period.goal && (period.through < today || period.count >= period.goal)) {
          rows.push({done:period.count >= period.goal});
        }
        cursor = offset(period.end,1);
      }
      return streak(rows);
    }
    const rows = [];
    for (const [key,tasks] of occurrences) {
      const entries = tasks.filter(task => task.template === habit.id);
      const done = entries.some(task => task.done);
      if (done || (key < today && !onRest(data,key))) rows.push({done});
    }
    return streak(rows);
  }

  function streak(rows) {
    let current = 0, best = 0;
    for (const row of rows) {
      if (row.done) best = Math.max(best, ++current);
      else if (!row.skipped) current = 0;
    }
    return {current,best};
  }

  const api = {dayKey, offset, scheduled, prepare, quota, history, onRest, streak};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JournalHabits = api;
})(globalThis);
