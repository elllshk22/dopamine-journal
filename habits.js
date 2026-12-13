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

  function streak(rows) {
    let current = 0, best = 0;
    for (const row of rows) {
      if (row.done) best = Math.max(best, ++current);
      else if (!row.skipped) current = 0;
    }
    return {current,best};
  }

  const api = {dayKey, offset, scheduled, prepare, streak};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JournalHabits = api;
})(globalThis);
