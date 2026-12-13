const plannerView = {query:'',scope:'day',category:'',status:'',sort:'order',fold:false};

function taskStatus(task) {
  return task.done ? 'done' : task.skipped ? 'skipped' : task.started ? 'active' : 'planned';
}

function matchingTasks(source, filters) {
  const keys = filters.scope === 'all' ? Object.keys(s.tasks).sort() : [source];
  const query = filters.query.trim().toLocaleLowerCase('ru');
  const matches = [];
  for (const key of keys) {
    for (const task of s.tasks[key] || []) {
      if (filters.category && category(task) !== filters.category) continue;
      if (filters.status && taskStatus(task) !== filters.status) continue;
      const searchable = [taskName(task),task.description,task.note].join(' ').toLocaleLowerCase('ru');
      if (query && !searchable.includes(query)) continue;
      matches.push({key,task});
    }
  }
  if (filters.sort === 'time') matches.sort((a,b) => a.key.localeCompare(b.key) || (a.task.time || '99').localeCompare(b.task.time || '99'));
  if (filters.sort === 'priority') {
    const order = {Высокий:0,Обычный:1,Низкий:2};
    matches.sort((a,b) => (order[a.task.priority] ?? 1)-(order[b.task.priority] ?? 1));
  }
  if (filters.sort === 'name') matches.sort((a,b) => taskName(a.task).localeCompare(taskName(b.task),'ru'));
  return matches;
}

function applyTaskStatus(task, status) {
  const wasDone = task.done;
  task.done = status === 'done';
  task.skipped = status === 'skipped';
  task.started = status === 'active';
  if (!wasDone && task.done) task.earned = reward(task);
  if (!task.done) task.earned = 0;
}

function transferTask(task, oldKey, newKey) {
  const previous = s.tasks[oldKey];
  const index = previous?.indexOf(task) ?? -1;
  if (index < 0 || oldKey === newKey) return false;
  suppressAutomatic(task,oldKey);
  JournalCare.skip(s,task,oldKey);
  if (task.careId) {
    if (s.tasks[newKey]?.some(item => item.careId === task.careId)) delete task.careId;
    else task.careManual = true;
  }
  task.automatic = false;
  (s.tasks[newKey] ??= []).push(task);
  previous.splice(index,1);
  return true;
}

function trashTask(task, key) {
  const previous = s.tasks[key];
  const index = previous?.indexOf(task) ?? -1;
  if (index < 0) return false;
  suppressAutomatic(task,key);
  JournalCare.skip(s,task,key);
  (s.taskTrash ??= []).push({task,key,index});
  previous.splice(index,1);
  return true;
}

function renderPlanner(panel, day) {
  const key = iso(day);
  const filters = el('div');
  filters.className = 'planner-filters';
  const query = field(filters,'Поиск задач','search',plannerView.query);
  const scope = choose(filters,'Период',[['day','Выбранный день'],['all','Все даты']],plannerView.scope);
  const cats = new Set([...categories(),...Object.values(s.tasks).flat().map(category)]);
  const cat = choose(filters,'Сфера',[['','Все сферы'],...[...cats].map(value => [value,value])],plannerView.category);
  const statuses = [['','Все статусы'],['planned','Запланировано'],['active','В процессе'],['done','Выполнено'],['skipped','Пропущено']];
  const status = choose(filters,'Статус',statuses,plannerView.status);
  const sort = choose(filters,'Сортировка',[['order','Ручной порядок'],['time','По времени'],['priority','По приоритету'],['name','По названию']],plannerView.sort);
  const foldLabel = el('label','Сворачивать выполненные');
  const fold = el('input');
  fold.type = 'checkbox';
  fold.checked = plannerView.fold;
  foldLabel.prepend(fold);
  filters.append(foldLabel);
  const body = el('div');
  const actionBar = el('div');
  actionBar.className = 'row';
  const selected = new Set();
  const statusText = el('span');
  statusText.setAttribute('role','status');

  function selectedRows() {
    return matchingTasks(key,plannerView).filter(row => selected.has(row.task));
  }

  function change(action) {
    const rows = selectedRows();
    if (!rows.length) return;
    if (action === 'trash' && !confirm('Переместить выбранные задачи в корзину?')) return;
    if (action === 'move') {
      editor('Перенести выбранные задачи',(form,close) => {
        const input = field(form,'Новая дата','date',iso(add(new Date(),1)));
        input.required = true;
        submit(form,'Перенести',() => {
          const target = new Date(input.value+'T12:00:00');
          if (!Number.isFinite(target.getTime()) || iso(target) !== input.value) throw new Error('Укажи дату переноса.');
          for (const row of rows) transferTask(row.task,row.key,input.value);
          close();
          save();
          render();
        });
      });
      return;
    }
    for (const row of rows) {
      if (action === 'trash') trashTask(row.task,row.key);
      else applyTaskStatus(row.task,action);
    }
    save();
    render();
  }

  function updateActions() {
    const count = selectedRows().length;
    statusText.textContent = 'Выбрано: '+count;
    actionBar.hidden = count === 0;
  }
  actionBar.append(statusText,btn('Выполнить выбранные',() => change('done')),
    btn('Вернуть в план',() => change('planned')),btn('Перенести выбранные',() => change('move')),
    btn('В корзину',() => change('trash')));
  const selectShown = btn('Выбрать все показанные',() => {
    for (const row of matchingTasks(key,plannerView)) if (!plannerView.fold || !row.task.done || plannerView.status === 'done') selected.add(row.task);
    draw();
  });
  const clear = btn('Снять выбор',() => { selected.clear(); draw(); });
  panel.append(filters,selectShown,clear,actionBar,body);

  function draw() {
    const matches = matchingTasks(key,plannerView);
    body.replaceChildren();
    if (!matches.length) body.append(el('p','Подходящих задач нет.'));
    const done = el('details');
    done.className = 'planner-completed';
    const folded = plannerView.fold && plannerView.status !== 'done';
    done.append(el('summary','Выполнено · '+matches.filter(row => row.task.done).length));
    for (const {key:rowKey,task} of matches) {
      const row = plannerTaskRow(task,rowKey,plannerView.scope === 'all',plannerView.sort === 'order');
      const mark = el('input');
      mark.type = 'checkbox';
      mark.checked = selected.has(task);
      mark.setAttribute('aria-label','Выбрать: '+taskName(task));
      mark.onchange = () => {
        if (mark.checked) selected.add(task);
        else selected.delete(task);
        updateActions();
      };
      row.firstElementChild.prepend(mark);
      (folded && task.done ? done : body).append(row);
    }
    if (folded && matches.some(row => row.task.done)) body.append(done);
    updateActions();
  }
  for (const [control,name] of [[query,'query'],[scope,'scope'],[cat,'category'],[status,'status'],[sort,'sort'],[fold,'fold']]) {
    const update = () => {
      plannerView[name] = name === 'fold' ? control.checked : control.value;
      selected.clear();
      draw();
    };
    if (name === 'query') control.oninput = update;
    else control.onchange = update;
  }
  draw();
  const pick = choose(panel,'Привычка',templates().filter(item => !item.archived).map(item => [item.id,item.name+' · '+item.reward+' ₽']),templates().find(item => !item.archived)?.id);
  panel.append(btn('Добавить из привычек',() => {
    const item = templates().find(habit => habit.id === pick.value && !habit.archived);
    if (!item) return;
    tasks(day).push({...automaticTask(item),automatic:false,done:false});
    save();
    render();
  }),btn('Новая задача',() => taskEditor(null,day)));
}

function plannerTaskRow(task,key,showDate,reorder) {
  const source = new Date(key+'T12:00:00');
  const list = s.tasks[key];
  const card = el('article');
  const row = el('div');
  row.className = 'task';
  const label = el('label',taskName(task));
  const check = el('input');
  check.type = 'checkbox';
  check.checked = !!task.done;
  check.onchange = () => setTaskDone(task,check.checked);
  label.prepend(check);
  const linkedPlan = task.planRef && s[task.planRef.kind]?.find?.(item => item.id === task.planRef.id);
  const metadata = [showDate ? key : '',linkedPlan?.name,task.time,task.endTime,task.priority,
    task.minutes ? task.minutes+' мин' : '',task.skipped ? 'Пропущено' : task.started && !task.done ? 'В процессе' : ''];
  if (Array.isArray(task.subtasks) && task.subtasks.length) {
    metadata.push('Подзадачи · '+task.subtasks.filter(item => item?.done).length+'/'+task.subtasks.length);
  }
  row.append(label,el('small',metadata.filter(Boolean).join(' · ')),
    el('small','+'+money(task.done ? task.earned || 0 : reward(task))),btn('Перенести',() => moveTask(task,source)));
  const controls = el('div');
  controls.className = 'row';
  if (reorder) {
    const move = next => {
      const current = list.indexOf(task);
      if (current < 0 || next < 0 || next >= list.length || current === next) return;
      list.splice(current,1);
      list.splice(next,0,task);
      save();
      render();
    };
    for (const [label,step] of [['Выше',-1],['Ниже',1]]) controls.append(btn(label,() => move(list.indexOf(task)+step)));
    row.draggable = true;
    row.ondragstart = event => event.dataTransfer.setData('text/plain',key+'/'+list.indexOf(task));
    row.ondragover = event => event.preventDefault();
    row.ondrop = event => {
      event.preventDefault();
      const [from,index] = event.dataTransfer.getData('text/plain').split('/');
      if (from !== key || !/^\d+$/.test(index)) return;
      const moved = list[Number(index)];
      if (!moved || moved === task) return;
      const target = list.indexOf(task);
      list.splice(Number(index),1);
      list.splice(target,0,moved);
      save();
      render();
    };
  }
  controls.append(btn('Изменить',() => taskEditor(task,source)),btn('Дублировать',() => duplicateTask(task,source)),btn('Удалить',() => deleteTask(task,source)));
  const details = el('details');
  details.append(el('summary','Управление задачей'),controls);
  card.append(row,details);
  return card;
}
