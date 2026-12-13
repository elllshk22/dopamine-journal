(function (root) {
  'use strict';
  function linkedTasks(data,kind,id) {
    if (!id) return [];
    return Object.entries(data.tasks).flatMap(([date,tasks]) => tasks
      .filter(task => task.planRef?.kind === kind && task.planRef.id === id)
      .map(task => ({date,task}))).sort((a,b) => a.date.localeCompare(b.date));
  }

  function stageDone(stage, tasks) {
    const linked = tasks.filter(({task}) => task.planRef?.stage === stage.id);
    return linked.length ? linked.every(({task}) => task.done) : !!stage.done;
  }

  function progress(plan, tasks) {
    if (plan.mode === 'stages') {
      const stages = plan.stages || [];
      return stages.length ? Math.round(stages.filter(stage => stageDone(stage,tasks)).length/stages.length*100) : 0;
    }
    const value = plan.mode === 'metric'
      ? (Number(plan.target) > 0 ? Number(plan.current)/Number(plan.target)*100 : 0)
      : Number(plan.progress);
    return Number.isFinite(value) ? Math.min(100,Math.max(0,Math.round(value))) : 0;
  }

  function shift(items,item,offset) {
    const old = items.indexOf(item);
    const target = old+offset;
    if (old < 0 || target < 0 || target >= items.length) return false;
    items.splice(old,1);
    items.splice(target,0,item);
    return true;
  }
  const api = {linkedTasks,stageDone,progress,shift};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JournalPlans = api;
})(globalThis);
