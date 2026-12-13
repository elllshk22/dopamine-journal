const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = name => fs.readFileSync(path.join(__dirname,'..',name),'utf8');

test('restores saved timer and supports a task lifecycle from Today', async () => {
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
  for (const name of ['storage.js','journal-db.js','ledger.js','habits.js','dreams-ui.js','today.js','tasks-ui.js','planner-ui.js','habit-ui.js']) {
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
      return [header,s.days[iso(day)].mood,focusEnd,restored.name,restored.done,s.taskTrash.length,
        matching.length,earned,moved,movedAgain,tasks(day).length];
    })()
  `,box);
  assert.deepEqual([...result],['Привет, Эля','🥰',123,'Гитара',true,0,2,25,true,false,2]);
});
