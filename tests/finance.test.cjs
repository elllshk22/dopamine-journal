const {test} = require('node:test');
const assert = require('node:assert/strict');
const finance = require('../finance.js');

test('legacy expenses and real income stay separate from the rewards ledger', () => {
  const data = {expenses:[{name:'Магазин',amount:'120.50',date:'2026-12-03'},{name:'Метро',amount:20,date:'2026-11-30'}],
    incomes:[{name:'Зарплата',amount:42000,date:'2026-12-01'}],wishes:[{paid:1000,bought:'2026-12-14'}],
    ledger:{entries:[{amount:20000}]}};
  const rows = finance.select(data,{month:'2026-12'});
  assert.equal(rows.length,2);
  assert.deepEqual(finance.summarize(rows),{income:4200000,expense:12050,byCategory:new Map([['Без категории',12050]])});
  assert.equal(finance.select(data,{kind:'expense',query:'магазин'}).length,1);
});

test('recorded monthly payments recover the original billing day and cannot duplicate', () => {
  const data = {expenses:[]};
  const item = {id:'p',name:'Подписка',amount:'199.99',due:'2026-01-31',frequency:'monthly'};
  const expense = finance.record(data,item,'2026-01-31','2026-02-01','e1');
  assert.equal(expense.amount,199.99);
  assert.equal(expense.scheduledFor,'2026-01-31');
  assert.equal(item.due,'2026-02-28');
  assert.equal(finance.record(data,item,'2026-01-31','2026-02-01','e2'),null);
  assert.equal(data.expenses.length,1);
  finance.record(data,item,'2026-02-28','2026-02-28','e3');
  assert.equal(item.due,'2026-03-31');
  assert.equal(finance.nextDue('2024-02-29','yearly',29),'2025-02-28');
});

test('projection normalizes active weekly and monthly prices and excludes paused items', () => {
  assert.deepEqual(finance.projection([
    {amount:100,frequency:'weekly'},{amount:'200',frequency:'monthly'},{amount:1000,status:'paused'}
  ]),{year:760000,month:63333});
});

test('CSV preserves decimal precision and neutralizes formula-like user fields', () => {
  const lines=finance.csv([{kind:'expense',item:{date:'2026-12-14',name:' =1+1',category:'Дом',subcategory:'',amount:123.45,note:'строка "с кавычками"'}}]);
  assert.match(lines,/"' =1\+1"/);
  assert.match(lines,/"123,45"/);
  assert.match(lines,/"строка ""с кавычками"""/);
  assert.equal(lines.charCodeAt(0),0xfeff);
});
