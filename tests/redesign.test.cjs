const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../storage.js');
const db = require('../journal-db.js');
const ledger = require('../ledger.js');
const habits = require('../habits.js');

function journal() {
  return {days:{},tasks:{},wishes:[],rates:[50,100,100,150],expenses:[]};
}

test('migration and legacy backups preserve multiple photos and extra fields', () => {
  const data = journal();
  data.days['2026-12-13'] = {photos:['data:image/jpeg;base64,YQ==','data:image/png;base64,Yg=='], note:'Запись'};
  data.vision = [{photo:'data:image/webp;base64,Yw=='}];
  const {state,photos} = db.pack(data);
  assert.equal(photos.size,3);
  assert.deepEqual(state.days['2026-12-13'].photos,[null,null]);
  assert.throws(() => db.unpack({schema:2,state,photos:[...photos.keys()]},new Map()),/фотографию/);
  assert.deepEqual(db.unpack({schema:2,state,photos:[...photos.keys()]},photos),data);
  assert.deepEqual(db.parseBackup(JSON.stringify(data)),data);
  assert.deepEqual(db.parseBackup(db.backup(data)),data);
  assert.throws(() => db.parseBackup('{"format":"dopamine-journal","version":999}'),/Версия/);
});

test('legacy balance survives migration; repeated completion and reversal are idempotent', () => {
  const data = journal();
  const task = {name:'Гитара',done:true,earned:100.50};
  data.tasks['2026-12-12'] = [task];
  data.wishes.push({name:'Книга',price:30,bought:'2026-12-12',paid:30});
  const reconcile = () => ledger.reconcile(data,'2026-12-13',item => item.name);
  reconcile();
  assert.equal(ledger.balance(data),7050);
  assert.equal(data.ledger.entries.length,2);
  task.done = false;
  reconcile();
  reconcile();
  assert.equal(ledger.balance(data),-3000);
  assert.equal(data.ledger.entries.length,3);
  task.done = true;
  reconcile();
  reconcile();
  assert.equal(ledger.balance(data),7050);
  assert.equal(data.ledger.entries.length,4);
  data.wishes[0].bought = null;
  reconcile();
  assert.equal(ledger.balance(data),10050);
  assert.equal(data.ledger.entries.at(-1).kind,'reversal');
});

test('allocation cannot exceed funds and can be moved between wishes', () => {
  const data = journal();
  data.wishes.push({price:200},{price:200});
  ledger.reconcile(data,'2026-12-13',item => item.name);
  ledger.add(data,'deposit',100,'Бонус','2026-12-13');
  const [first,second] = data.wishes;
  ledger.allocate(data,first,75);
  assert.throws(() => ledger.allocate(data,second,50),/свободного/);
  ledger.allocate(data,first,50);
  ledger.allocate(data,second,50);
  assert.equal(first.allocated+second.allocated,100);
});

test('future scheduling is idempotent and preserves manual, completed and past tasks', () => {
  const data = journal();
  const habit = {id:'base0',schedule:'daily'};
  const from = new Date(2026,11,13,12);
  const end = new Date(2026,11,16,12);
  const past = {template:'base0',automatic:true};
  const manual = {name:'Вручную'};
  data.tasks['2026-12-12'] = [past];
  data.tasks['2026-12-15'] = [manual];
  const prepare = () => habits.prepare(data,[habit],from,end,item => ({template:item.id,automatic:true}));
  assert.equal(prepare(),true);
  assert.equal(prepare(),false);
  data.tasks['2026-12-14'][0].done = true;
  data.rest = {from:'2026-12-13',to:'2026-12-13'};
  assert.equal(prepare(),true);
  assert.equal(data.tasks['2026-12-13'].length,0);
  habit.schedule = 'dates';
  habit.dates = ['2026-12-16'];
  prepare();
  assert.equal(data.tasks['2026-12-14'][0].done,true);
  assert.deepEqual(data.tasks['2026-12-15'],[manual]);
  assert.deepEqual(data.tasks['2026-12-12'],[past]);
  assert.equal(data.tasks['2026-12-16'].length,1);
});

test('weekly quota counts dates once and keeps the streak during an unfinished week', () => {
  const data = journal();
  const habit = {id:'gym',schedule:'weeklyQuota',quota:3,quotaSince:'2026-11-30'};
  const done = {template:'gym',done:true};
  for (const date of ['2026-11-30','2026-12-02','2026-12-04','2026-12-07']) data.tasks[date] = [done,done];
  const wednesday = new Date(2026,11,9,10);
  assert.equal(habits.quota(habit,wednesday,data).count,1);
  assert.equal(habits.quota(habit,wednesday,data).goal,3);
  assert.deepEqual(habits.history(habit,wednesday,data),{current:1,best:1});
  assert.deepEqual(habits.history(habit,new Date(2026,11,14,10),data),{current:0,best:1});
});

test('quota starts partway through a period and full rest periods do not break a streak', () => {
  const data = journal();
  const habit = {id:'reading',schedule:'weeklyQuota',quota:4,quotaSince:'2026-12-05'};
  const done = {template:'reading',done:true};
  data.tasks['2026-12-05'] = [done];
  data.tasks['2026-12-06'] = [done];
  data.restHistory = [{from:'2026-12-07',to:'2026-12-13'}];
  assert.equal(habits.quota(habit,new Date(2026,11,6,9),data).goal,2);
  assert.equal(habits.quota(habit,new Date(2026,11,13,9),data).goal,0);
  assert.deepEqual(habits.history(habit,new Date(2026,11,14,9),data),{current:1,best:1});
});

test('monthly quotas respect calendar boundaries', () => {
  const data = journal();
  const habit = {id:'read',schedule:'monthlyQuota',quota:8,quotaSince:'2026-02-26'};
  const feb = habits.quota(habit,new Date(2026,1,28,8),data);
  const mar = habits.quota(habit,new Date(2026,2,1,8),data);
  assert.equal(feb.goal,3);
  assert.equal(feb.through,'2026-02-28');
  assert.equal(mar.goal,8);
});
