(function (root) {
  'use strict';
  function dayKey(day) {
    return [day.getFullYear(),String(day.getMonth()+1).padStart(2,'0'),String(day.getDate()).padStart(2,'0')].join('-');
  }

  function scheduled(routine, day, rest) {
    const key = dayKey(day);
    if (routine.archived || (routine.start && key < routine.start) ||
        (rest?.from <= key && key <= rest?.to)) return false;
    return routine.frequency === 'daily' || (routine.frequency === 'week' && routine.weekdays?.includes(day.getDay()));
  }

  function prepare(data, from, through) {
    const routines = data.careRoutines || [];
    if (!routines.length && !Object.values(data.tasks).some(items => items.some(task => task.careId && !task.careManual))) return false;
    const plans = new Map(routines.map(item => [item.id,item]));
    let changed = false;
    const dates = new Set(Object.keys(data.tasks).filter(key => key >= dayKey(from)));
    for (let day = new Date(from); day <= through; day.setDate(day.getDate()+1)) dates.add(dayKey(day));
    for (const key of dates) {
      const day = new Date(key+'T12:00:00');
      if (!Number.isFinite(day.getTime())) continue;
      const before = data.tasks[key] || [];
      const planned = routine => routine.showInPlanner && scheduled(routine,day,data.rest) &&
        !data.careExceptions?.[key]?.includes(routine.id);
      const after = [];
      const existing = new Set();
      for (const task of before) {
        const routine = plans.get(task.careId);
        if (!task.careId || task.careManual || task.done || task.skipped || task.customized) {
          after.push(task);
          if (task.careId) existing.add(task.careId);
        } else if (routine && planned(routine) && !existing.has(routine.id)) {
          if (task.name !== routine.name || (task.time || '') !== (routine.time || '')) {
            task.name = routine.name;
            task.time = routine.time || '';
            changed = true;
          }
          after.push(task);
          existing.add(routine.id);
        }
      }
      for (const routine of routines) {
        if (!existing.has(routine.id) && planned(routine)) {
          after.push({careId:routine.id,name:routine.name,time:routine.time || '',category:'Забота о себе',reward:0});
        }
      }
      if (before.length !== after.length || before.some((task,index) => task !== after[index])) {
        data.tasks[key] = after;
        changed = true;
      }
    }
    return changed;
  }

  function skip(data, task, day) {
    if (!task.careId || task.careManual) return;
    const exceptions = (data.careExceptions ??= {})[day] ??= [];
    if (!exceptions.includes(task.careId)) exceptions.push(task.careId);
  }

  function entry(data, routine, day, name = '') {
    const key = day+'|'+routine;
    return (data.careEntries ??= {})[key] ??= {day,routine,name,done:false,checked:[],note:''};
  }

  function readEntry(data, routine, day) {
    return data.careEntries?.[day+'|'+routine];
  }

  function reconcile(data) {
    if (!data.careRoutines?.length && !data.careEntries) return;
    const routines = new Map((data.careRoutines || []).map(item => [item.id,item]));
    for (const [day,tasks] of Object.entries(data.tasks)) {
      for (const task of tasks) {
        if (!task.careId) continue;
        const old = readEntry(data,task.careId,day);
        const done = tasks.some(item => item.careId === task.careId && item.done);
        if ((!old && !done) || old?.done === done) continue;
        const log = entry(data,task.careId,day,task.name);
        log.done = done;
        log.checked = done ? (routines.get(task.careId)?.steps || []).map(item => item.id) : [];
      }
    }
  }

  const api = {dayKey,scheduled,prepare,skip,entry,readEntry,reconcile};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JournalCare = api;
})(globalThis);
