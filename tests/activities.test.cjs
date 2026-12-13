const {test} = require('node:test');
const assert = require('node:assert/strict');
const activities = require('../activities.js');

test('legacy and current workouts contribute to one daily record without mutation', () => {
  const old = {name:'Приседания',date:'2026-12-13',weight:'30',sets:'2',reps:'12'};
  const data = {workouts:[old],workoutSessions:[
    {date:'2026-12-13',exercises:[{name:' приседания ',sets:[{reps:8,weight:45}]}]},
    {date:'2026-12-14',exercises:[{name:'Приседания',sets:[{reps:6,weight:50},{reps:0,weight:60}]}]}
  ]};
  const sessions = activities.workoutHistory(data);
  assert.equal(sessions[0].exercises[0].sets.length,2);
  assert.deepEqual(activities.strengthHistory(sessions),[{name:'Приседания',best:50,days:[['2026-12-13',45],['2026-12-14',50]]}]);
  assert.equal(data.workouts[0],old);
  assert.equal(old.weight,'30');
});

test('legacy hobby names are grouped and their sessions count toward monthly time', () => {
  const data = {hobbies:[{name:'Гитара',date:'2026-11-30',minutes:'15'},{name:'  гитара ',date:'2026-12-01',minutes:'30'}]};
  const entries = activities.legacyHobbies(data);
  assert.equal(entries.size,1);
  assert.deepEqual(activities.practiceStats(entries.get('гитара').logs,'2026-12'),{minutes:45,month:30,count:2});
});

test('a session uses the planned habit and repeated sessions do not add rewards', () => {
  const habit = {id:'base1',base:1,reward:100};
  const planned = {i:1,done:false};
  const tasks = [planned];
  const create = item => ({template:item.id});
  const complete = task => { task.done=true; task.earned=100; };
  assert.equal(activities.completeOnce(tasks,habit,create,complete),true);
  assert.equal(activities.completeOnce(tasks,habit,create,complete),false);
  assert.equal(tasks.length,1);
  assert.equal(planned.earned,100);
});
