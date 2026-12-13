const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname, '../index.html'), 'utf8');
function functionSource(name) {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `Missing ${name}`);
  const brace = html.indexOf('{', start);
  let depth = 1, i = brace + 1;
  for (; depth && i < html.length; i++) {
    if (html[i] === '{') depth++;
    else if (html[i] === '}') depth--;
  }
  assert.equal(depth, 0);
  return html.slice(start, i);
}
function context(state) {
  const ctx = { JournalLedger:require("../ledger.js"), JournalHabits:require("../habits.js"), s: state, iso: d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-') };
  vm.createContext(ctx);
  vm.runInContext(['total', 'scheduled'].map(functionSource).join('\n'), ctx);
  return ctx;
}
test('balance counts completed rewards and subtracts purchases', () => {
  const c = context({tasks:{'2026-12-01':[{done:true,earned:100},{done:false,earned:50}]},wishes:[{bought:'2026-12-01',paid:30},{paid:10}]});
  c.JournalLedger.reconcile(c.s,'2026-12-01',() => 'Задача');
  assert.equal(c.total(), 70);
});
test('existing habit scheduling respects weekdays and rest', () => {
  const c = context({rest:{from:'2026-12-14',to:'2026-12-14'}});
  const monday = new Date(2026, 11, 14), tuesday = new Date(2026, 11, 15);
  assert.equal(c.scheduled({schedule:'daily'}, monday), false);
  assert.equal(c.scheduled({schedule:'1,2'}, tuesday), true);
  assert.equal(c.scheduled({schedule:'3'}, tuesday), false);
});
