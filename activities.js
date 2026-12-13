(function (root) {
  'use strict';
  function nameKey(value) {
    return String(value || '').trim().toLocaleLowerCase('ru').replace(/\s+/g,' ');
  }

  function legacySets(entry) {
    const count = Math.min(100,Math.max(1,Math.trunc(Number(entry.sets) || 1)));
    return Array.from({length:count},() => ({reps:Number(entry.reps) || 0,weight:Number(entry.weight) || 0}));
  }

  function workoutHistory(data) {
    const old = (data.workouts || []).filter(entry => entry?.name).map(entry => ({
      name:entry.name,date:entry.date || '',legacy:true,legacySource:entry,note:entry.note || '',exercises:[{name:entry.name,sets:legacySets(entry)}]
    }));
    return [...old,...(data.workoutSessions || [])];
  }

  function strengthHistory(sessions) {
    const series = new Map();
    for (const session of sessions) {
      for (const exercise of session.exercises || []) {
        const name = exercise.name;
        const key = nameKey(name);
        const weights = (exercise.sets || []).filter(set => Number(set.reps) > 0)
          .map(set => Number(set.weight)).filter(weight => Number.isFinite(weight) && weight >= 0);
        if (!key || !weights.length) continue;
        const curve = series.get(key) || {name,days:new Map(),best:0};
        const max = Math.max(...weights);
        curve.best = Math.max(curve.best,max);
        if (session.date) curve.days.set(session.date,Math.max(curve.days.get(session.date) || 0,max));
        series.set(key,curve);
      }
    }
    return [...series.values()].map(({name,days,best}) => ({name,best,days:[...days].sort(([a],[b]) => a.localeCompare(b))}));
  }

  function legacyHobbies(data) {
    const groups = new Map();
    for (const entry of data.hobbies || []) {
      const key = nameKey(entry?.name);
      if (!key) continue;
      const group = groups.get(key) || {key,name:entry.name,logs:[]};
      group.logs.push({date:entry.date || '',minutes:Number(entry.minutes) || 0,note:entry.note || '',legacy:true,legacySource:entry});
      groups.set(key,group);
    }
    return groups;
  }

  function practiceStats(logs, month) {
    return logs.reduce((result,entry) => {
      const minutes = Number(entry.minutes);
      if (Number.isFinite(minutes) && minutes > 0) {
        result.minutes += minutes;
        if (entry.date?.startsWith(month)) result.month += minutes;
      }
      result.count++;
      return result;
    },{minutes:0,month:0,count:0});
  }

  function completeOnce(tasks, habit, create, complete) {
    const matches = task => task.template === habit.id ||
      (Number.isInteger(habit.base) && task.i === habit.base && !task.template);
    if (tasks.some(task => matches(task) && task.done)) return false;
    let task = tasks.find(matches);
    if (!task) {
      task = create(habit);
      tasks.push(task);
    }
    complete(task);
    return true;
  }

  const api = {nameKey,workoutHistory,strengthHistory,legacyHobbies,practiceStats,completeOnce};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JournalActivities = api;
})(globalThis);
