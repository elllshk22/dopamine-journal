const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = name => fs.readFileSync(path.join(__dirname,'..',name),'utf8');

test('restores timer, manages tasks and shows diary entries with legacy and new photos', async () => {
  const box = vm.createContext({console,Date,JSON});
  vm.runInContext(`
    class Element {
      constructor(tag) {
        this.tagName = tag;
        this.children = [];
        this.style = {};
        this.dataset = {};
        this.classList = {add(){}};
      }
      get firstElementChild() { return this.children[0]; }
      append(...nodes) { this.children.push(...nodes); }
      insertBefore(node,reference) { this.children.splice(this.children.indexOf(reference),0,node); }
      prepend(...nodes) { this.children.unshift(...nodes); }
      replaceChildren(...nodes) { this.children = nodes; }
      setAttribute() {}
      addEventListener() {}
      showModal() { openDialog = this; }
      close() { openDialog = undefined; }
    }
    let openDialog;
    const nodes = Object.fromEntries(['main','tabs','balance','storage-status'].map(id => [id,new Element(id)]));
    const document = {getElementById:id => nodes[id],createElement:tag => new Element(tag),body:new Element('body')};
    const window = {scrollTo(){}};
    class Option extends Element { constructor(title,value) { super("option"); this.textContent=title; this.value=value; } }
    const navigator = {};
    const indexedDB = {};
    const confirm = () => true;
    function descendants(node) { return [node,...node.children.flatMap(descendants)]; }
  `,box);
  for (const name of ['storage.js','journal-db.js','ledger.js','habits.js','dreams-ui.js','today.js','tasks-ui.js','planner-ui.js','habit-ui.js','diary-ui.js','plans.js','plans-ui.js','care.js']) {
    vm.runInContext(source(name),box,{filename:name});
  }
  const inline = source('index.html').match(/<script>([\s\S]*?)<\/script>/)[1];
  vm.runInContext(inline.replace(/initialize\(\);\s*$/,''),box,{filename:'index.html'});
  const result = await vm.runInContext(`
    (async () => {
      JournalDB.connect = async () => ({
        data:{days:{},tasks:{},wishes:[],rates:[50,100,100,150],expenses:[],templates:[],focusEnd:123,backupReminder:0},
        write:async () => {}
      });
      await initialize();
      const header = nodes.main.children[0].children[0].textContent;
      const mood = nodes.main.children.find(card => card.children[0]?.textContent === 'Настроение');
      mood.children[1].children[0].onclick();
      descendants(nodes.main).find(node => node.textContent === 'Добавить задачу').onclick();
      const form = openDialog.children[1];
      form.children[0].children[0].value = 'Гитара';
      await form.onsubmit({preventDefault(){}});
      const day = new Date();
      const task = tasks(day)[0];
      setTaskDone(task,true);
      deleteTask(task,day);
      go('Корзина задач');
      descendants(nodes.main).find(node => node.textContent === 'Восстановить').onclick();
      const restored = tasks(day)[0];
      const next = iso(add(day,1));
      const later = {name:'Гитара вечером',category:'Хобби',reward:25};
      s.tasks[next] = [later];
      const matching = matchingTasks(iso(day),{scope:'all',query:'гИТара',sort:'name',status:''});
      applyTaskStatus(later,'done');
      applyTaskStatus(later,'done');
      const earned = later.earned;
      const moved = transferTask(later,next,iso(day));
      const movedAgain = transferTask(later,next,iso(day));
      go('Запись дня');
      const currentEntry = s.days[iso(day)];
      const happy = descendants(nodes.main).find(node => node.dataset?.mood === '🥰');
      happy.onclick();
      currentEntry.fatigue = 5;
      currentEntry.joy = 'Разговор с близкими';
      currentEntry.photo = 'data:image/png;base64,abc';
      currentEntry.photos = [{src:'data:image/png;base64,xyz',caption:'Вечер'}];
      go('Воспоминания');
      const memory = descendants(nodes.main).some(node => node.textContent === currentEntry.joy);
      const photos = descendants(nodes.main).filter(node => node.tagName === 'img').length;
      return [header,currentEntry.mood,focusEnd,tasks(day)[0].name,tasks(day)[0].done,s.taskTrash.length,
        matching.length,earned,moved,movedAgain,tasks(day).length,currentEntry.fatigue,memory,photos];
    })()
  `,box);
  assert.deepEqual([...result],['Привет, Эля','🥰',123,'Гитара',true,0,2,25,true,false,2,5,true,2]);
});

test('photo loading falls back to browser image decoding and releases temporary URLs', async () => {
  const box = vm.createContext({});
  vm.runInContext(source('diary-ui.js'),box,{filename:'diary-ui.js'});
  const result = await vm.runInContext(`
    (async () => {
      let released;
      const canvas = {
        getContext: () => ({drawImage(){}}),
        toDataURL: () => 'data:image/jpeg;base64,abc'
      };
      globalThis.document = {createElement:()=>canvas};
      globalThis.URL = {createObjectURL:()=> 'blob:local', revokeObjectURL:value=>{ released = value; }};
      globalThis.createImageBitmap = async () => { throw Error('Unsupported decoder'); };
      globalThis.Image = class {
        constructor() { this.naturalWidth=1440; this.naturalHeight=720; }
        set src(value) { this.onload(); }
      };
      const decoded = await photoData({});
      return [decoded,canvas.width,canvas.height,released];
    })()
  `,box);
  assert.deepEqual([...result],['data:image/jpeg;base64,abc',720,360,'blob:local']);
});

test('reading sessions add only new pages and finish a legacy book exactly once', () => {
  const box = vm.createContext({});
  vm.runInContext(source('books-ui.js'),box,{filename:'books-ui.js'});
  const book = {name:'Тестовая книга',total:'100',page:'80'};
  box.book = book;
  assert.equal(vm.runInContext('bookStatus(book)',box),'reading');
  vm.runInContext("updateReading(book,15,'2026-12-13')",box);
  assert.equal(book.page,95);
  assert.throws(() => vm.runInContext("updateReading(book,6,'2026-12-13')",box),/в пределах/);
  assert.equal(book.page,95);
  vm.runInContext("updateReading(book,5,'2026-12-14')",box);
  assert.equal(book.page,100);
  assert.equal(book.status,'finished');
  assert.equal(book.finished,'2026-12-14');
  assert.equal(book.started,'2026-12-13');
});
