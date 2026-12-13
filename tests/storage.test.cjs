const {test} = require('node:test');
const assert = require('node:assert/strict');
const storage = require('../storage.js');
const good = () => ({days:{'2026-01-01':{note:'Сохранить',photo:'data:image/jpeg;base64,abc'}},tasks:{'2026-01-01':[{done:true,earned:100}]},wishes:[],rates:[50,100,100,150],expenses:[],other:{nested:'kept'}});
test('legacy backups preserve all fields and photographs', () => {
  const data = good(); assert.deepEqual(storage.parse(JSON.stringify(data)), data);
});
test('invalid backup cannot replace saved data', () => {
  let saved = JSON.stringify(good()); const disk = {setItem(k,v){saved=v}};
  const before = saved; assert.throws(() => storage.replace(disk,'key',{days:{},tasks:{bad:{}},wishes:[],rates:[],expenses:[]})); assert.equal(saved,before);
});
test('quota failure leaves prior data untouched', () => {
  const before = JSON.stringify(good()); let saved=before;
  const disk={setItem(){throw new Error('quota')}};
  assert.throws(() => storage.replace(disk,'key',good())); assert.equal(saved,before);
});
test('rejects broken JSON and malformed entries', () => {
  assert.throws(() => storage.parse('{')); let data=good(); data.days.bad=null; assert.throws(() => storage.validate(data));
});
