function choose(form, label, options, value) {
  const wrapper = el('label',label);
  const control = el('select');
  for (const [id,title] of options) control.append(new Option(title,id));
  control.value = value;
  wrapper.append(control);
  form.append(wrapper);
  return control;
}

function taskEditor(task, sourceDay = date) {
  const item = task || {};
  const oldKey = iso(sourceDay);
  editor(task ? 'Редактировать задачу' : 'Новая задача', (form, close) => {
    const name = field(form,'Название','text',task ? taskName(task) : '');
    name.required = true;
    const description = field(form,'Описание','text',item.description);
    const day = field(form,'Дата','date',oldKey);
    day.required = true;
    const time = field(form,'Начало','time',item.time);
    const end = field(form,'Конец','time',item.endTime);
    const planned = field(form,'План, минут','number',item.minutes);
    const actual = field(form,'Факт, минут','number',item.actualMinutes);
    for (const duration of [planned,actual]) { duration.min = '0'; duration.step = '1'; }
    const cat = choose(form,'Сфера', [...new Set([category(item),...categories()])].map(value=>[value,value]),category(item));
    const priorities = ['Обычный','Высокий','Низкий'].map(value => [value,value]);
    const priority = choose(form,'Приоритет',priorities,item.priority || 'Обычный');
    const points = field(form,'Награда, ₽','number',reward(item));
    points.min = '0';
    const statuses = [['planned','Запланировано'],['active','В процессе'],['done','Выполнено'],['skipped','Пропущено']];
    const state = choose(form,'Статус',statuses,item.done ? 'done' : item.skipped ? 'skipped' : item.started ? 'active' : 'planned');
    const comment = field(form,'Комментарий','text',item.note);
    const subtaskList = el('div');
    subtaskList.append(el('h3','Подзадачи'));
    const inputs = [];
    function addSubtask(subtask = {}) {
      const row = el('div');
      row.className = 'row';
      const text = field(row,'Название','text',subtask.name);
      const done = el('input');
      done.type = 'checkbox';
      done.checked = !!subtask.done;
      done.setAttribute('aria-label','Подзадача выполнена');
      row.prepend(done);
      const entry = {text,done};
      inputs.push(entry);
      const remove = btn('Убрать',() => {
        inputs.splice(inputs.indexOf(entry),1);
        row.remove();
      });
      remove.type = 'button';
      row.append(remove);
      subtaskList.append(row);
    }
    const old = Array.isArray(item.subtasks) ? item.subtasks : String(item.subtasks || '').split(',').map(name => ({name:name.trim()})).filter(entry => entry.name);
    for (const entry of old) addSubtask(typeof entry === 'string' ? {name:entry} : entry);
    const addRow = btn('Добавить подзадачу',() => addSubtask());
    addRow.type = 'button';
    form.append(subtaskList,addRow);
    submit(form,'Сохранить',() => {
      if (!name.value.trim()) throw new Error('Введи название задачи.');
      if (end.value && (!time.value || end.value < time.value)) throw new Error('Конец должен быть позже времени начала.');
      const newDay = new Date(day.value+'T12:00:00');
      if (!Number.isFinite(newDay.getTime()) || iso(newDay) !== day.value) throw new Error('Укажи корректную дату.');
      const newTask = !task || day.value !== oldKey;
      if (task && day.value !== oldKey) {
        suppressAutomatic(item,oldKey);
        const previous = tasks(sourceDay);
        const index = previous.indexOf(item);
        if (index >= 0) previous.splice(index,1);
        item.automatic = false;
      }
      const earned = item.done && reward(item) === Number(points.value) ? item.earned : Number(points.value);
      Object.assign(item,{
        name:name.value.trim(),description:description.value,time:time.value,endTime:end.value,
        minutes:planned.value === '' ? '' : Number(planned.value),
        actualMinutes:actual.value === '' ? '' : Number(actual.value),
        category:cat.value,priority:priority.value,reward:Number(points.value),note:comment.value,
        done:state.value === 'done',skipped:state.value === 'skipped',started:state.value === 'active',
        customized:true,
        subtasks:inputs.map(entry => ({name:entry.text.value.trim(),done:entry.done.checked})).filter(entry => entry.name)
      });
      item.earned = item.done ? (earned ?? item.reward) : 0;
      if (newTask) tasks(newDay).push(item);
      save();
      close();
      render();
    });
  });
}

function moveTask(task, sourceDay) {
  const oldKey = iso(sourceDay);
  editor('Перенести задачу', (form,close) => {
    const target = field(form,'Новая дата','date',oldKey);
    target.required = true;
    const today = new Date();
    const saturday = add(today,(6-today.getDay()+7)%7 || 7);
    for (const [label,day] of [['Завтра',add(today,1)],['В выходные',saturday]]) {
      const button = btn(label,() => { target.value = iso(day); });
      button.type = 'button';
      form.append(button);
    }
    submit(form,'Перенести',() => {
      const next = new Date(target.value+'T12:00:00');
      if (!Number.isFinite(next.getTime()) || iso(next) !== target.value || target.value === oldKey) throw new Error('Выбери другую дату.');
      suppressAutomatic(task,oldKey);
      task.automatic = false;
      const previous = tasks(sourceDay);
      previous.splice(previous.indexOf(task),1);
      tasks(next).push(task);
      save();
      close();
      render();
    });
  });
}

function duplicateTask(task, day) {
  const copy = JSON.parse(JSON.stringify(task));
  delete copy.ledgerId;
  copy.done = copy.skipped = copy.started = copy.automatic = false;
  copy.earned = 0;
  if (Array.isArray(copy.subtasks)) for (const item of copy.subtasks) if (item && typeof item === 'object') item.done = false;
  tasks(day).push(copy);
  save();
  render();
}

function deleteTask(task, day) {
  if (!confirm('Переместить задачу в корзину?')) return;
  const key = iso(day);
  const previous = tasks(day);
  const index = previous.indexOf(task);
  if (index < 0) return;
  suppressAutomatic(task,key);
  (s.taskTrash ??= []).push({task,key,index});
  previous.splice(index,1);
  save();
  render();
}

function renderTaskTrash() {
  const trash = section('Корзина задач');
  const records = s.taskTrash || [];
  if (!records.length) trash.append(el('p','Корзина пуста.'));
  for (const entry of [...records].reverse()) {
    const row = el('div');
    row.className = 'row';
    row.append(el('span',entry.key+' · '+taskName(entry.task)),btn('Восстановить',() => {
      const day = new Date(entry.key+'T12:00:00');
      const list = tasks(day);
      entry.task.customized = true;
      list.splice(Math.min(entry.index,list.length),0,entry.task);
      if (entry.task.template && s.habitExceptions?.[entry.key]) {
        s.habitExceptions[entry.key] = s.habitExceptions[entry.key].filter(id => id !== entry.task.template);
      }
      records.splice(records.indexOf(entry),1);
      save();
      render();
    }));
    trash.append(row);
  }
}
