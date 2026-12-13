const {test} = require('node:test');
const assert = require('node:assert/strict');
const plans = require('../plans.js');

test('existing manual goal progress and checklist stages remain readable', () => {
  assert.equal(plans.progress({progress:'42'},[]),42);
  assert.equal(plans.progress({mode:'metric',current:12,target:10},[]),100);
  assert.equal(plans.progress({mode:'stages',stages:[{id:'one',done:true},{id:'two',done:false}]},[]),50);
});

test('project progress changes as linked tasks are completed and reopened', () => {
  const stage = {id:'first',name:'Подготовка'};
  const task = {name:'Чертёж',planRef:{kind:'projects',id:'p',stage:'first'},done:false};
  const data = {tasks:{'2026-12-13':[task,{planRef:{kind:'goals',id:'p',stage:'first'},done:true}]}};
  const plan = {mode:'stages',stages:[stage]};
  const linked = () => plans.linkedTasks(data,'projects','p');
  assert.equal(linked().length,1);
  assert.equal(plans.progress(plan,linked()),0);
  task.done = true;
  assert.equal(plans.progress(plan,linked()),100);
  task.done = false;
  data.tasks['2026-12-14'] = [data.tasks['2026-12-13'].shift()];
  assert.equal(linked()[0].date,'2026-12-14');
  assert.equal(plans.progress(plan,linked()),0);
});

test('vision card moves preserve card identity and handle edge positions', () => {
  const image = {name:'Поездка',photos:[{src:'data:image/jpeg;base64,abc'}]};
  const done = {name:'Готово',status:'done'};
  const next = {name:'Гитара'};
  const board = [image,done,next];
  assert.equal(plans.shift(board,image,2),true);
  assert.deepEqual(board,[done,next,image]);
  assert.equal(plans.shift(board,image,1),false);
  assert.equal(board[2],image);
});
