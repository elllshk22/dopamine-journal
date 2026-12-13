const {test} = require('node:test');
const assert = require('node:assert/strict');
const care = require('../care.js');
const cycle = require('../cycle.js');

test('routine planner respects schedule, rest, opt-in and explicit removal', () => {
  const data = {tasks:{},careRoutines:[{id:'a',name:'Уход',frequency:'week',weekdays:[1,3],time:'21:00',showInPlanner:true}]};
  const from = new Date(2026,11,14,12), to = new Date(2026,11,20,12);
  data.rest={from:'2026-12-16',to:'2026-12-16'};
  assert.equal(care.prepare(data,from,to),true);
  assert.deepEqual(Object.keys(data.tasks),['2026-12-14']);
  assert.equal(care.prepare(data,from,to),false);
  const task = data.tasks['2026-12-14'].pop();
  care.skip(data,task,'2026-12-14');
  assert.equal(care.prepare(data,from,to),false);
  assert.equal(data.tasks['2026-12-14'].length,0);
});

test('completing a care task fills its checklist; scheduling edits preserve completed history', () => {
  const from = new Date(2026,11,14,12);
  const data = {tasks:{},careRoutines:[{id:'a',name:'Уход',frequency:'daily',showInPlanner:true,steps:[{id:'step'}]}]};
  care.prepare(data,from,new Date(2026,11,15,12));
  data.tasks['2026-12-14'][0].done=true;
  care.reconcile(data);
  assert.deepEqual(care.readEntry(data,'a','2026-12-14').checked,['step']);
  data.careRoutines[0].archived=true;
  care.prepare(data,from,new Date(2026,11,15,12));
  assert.equal(data.tasks['2026-12-14'].length,1);
  assert.equal(data.tasks['2026-12-15'].length,0);
  data.tasks['2026-12-14'][0].done=false;
  care.reconcile(data);
  assert.equal(care.readEntry(data,'a','2026-12-14').done,false);
});

test('cycle history uses whole calendar days and only estimates from enough start dates', () => {
  const rows = ['2026-10-25','2026-09-27','2026-08-29','2026-11-25'].map(start => ({start}));
  assert.equal(cycle.estimate(rows.slice(0,3)),null);
  assert.deepEqual(cycle.history(rows).map(row => row.days),[29,28,31]);
  assert.deepEqual(cycle.estimate(rows),{date:'2026-12-24',earliest:'2026-12-23',latest:'2026-12-26',sample:3});
});

test('period records reject impossible dates, reversed intervals and overlaps', () => {
  assert.equal(Number.isNaN(cycle.stamp('2026-02-29')),true);
  const current = [{start:'2026-12-01',end:'2026-12-05'}];
  assert.match(cycle.validatePeriod({start:'2026-12-03'},current,'2026-12-14'),/пересекается/);
  assert.match(cycle.validatePeriod({start:'2026-12-09',end:'2026-12-08'},current,'2026-12-14'),/окончания/);
  assert.equal(cycle.validatePeriod({start:'2026-12-10',end:'2026-12-12'},current,'2026-12-14'),'');
});
