const careDays = [[1,'Пн'],[2,'Вт'],[3,'Ср'],[4,'Чт'],[5,'Пт'],[6,'Сб'],[0,'Вс']];
let careDate = null;

function routineEditor(existing) {
  editor(existing ? 'Редактировать ритуал' : 'Новый ритуал',(form,close) => {
    const routine = existing || {};
    const name = field(form,'Название','text',routine.name);
    name.required=true;
    const note = textEntry(form,'Описание',''+(routine.description || ''));
    const frequency = choose(form,'Расписание',[['daily','Каждый день'],['week','По дням недели'],['manual','Вручную']],routine.frequency || 'daily');
    const days = el('div');
    days.className='row';
    const checks = [];
    for (const [value,title] of careDays) {
      const label = el('label',title);
      const box = el('input');
      box.type='checkbox';
      box.checked=!!routine.weekdays?.includes(value);
      label.prepend(box);
      days.append(label);
      checks.push({value,box});
    }
    form.append(days);
    const start = field(form,'Начало','date',routine.start || iso(new Date()));
    const time = field(form,'Время','time',routine.time);
    const plannerLabel = el('label','Показывать в ежедневных задачах');
    const planner = el('input');
    planner.type='checkbox';
    planner.checked=!!routine.showInPlanner;
    plannerLabel.prepend(planner);
    form.append(plannerLabel);
    function show() {
      days.hidden=frequency.value !== 'week';
      plannerLabel.hidden=frequency.value === 'manual';
    }
    frequency.onchange=show;
    show();

    const checklist = el('div');
    checklist.append(el('h3','Чек-лист'));
    const rows = [];
    function addStep(item = {}) {
      const row = el('div');
      row.className='row';
      const text = field(row,'Шаг','text',item.name);
      const entry = {item,text};
      rows.push(entry);
      const remove = btn('Убрать шаг',() => {
        rows.splice(rows.indexOf(entry),1);
        row.remove();
      });
      remove.type='button';
      row.append(remove);
      checklist.append(row);
    }
    for (const step of routine.steps || []) addStep(step);
    const addRow = btn('Добавить шаг',() => addStep());
    addRow.type='button';
    form.append(checklist,addRow);
    submit(form,'Сохранить',() => {
      if (!name.value.trim()) throw new Error('Введи название ритуала.');
      const weekdays = checks.filter(check => check.box.checked).map(check => check.value);
      if (frequency.value === 'week' && !weekdays.length) throw new Error('Выбери хотя бы один день недели.');
      Object.assign(routine,{id:identity(routine),name:name.value.trim(),description:note.value.trim(),
        frequency:frequency.value,weekdays,start:start.value,time:time.value,
        showInPlanner:frequency.value !== 'manual' && planner.checked,
        steps:rows.filter(row => row.text.value.trim()).map(({item,text}) => ({id:identity(item),name:text.value.trim()}))});
      if (!existing) (s.careRoutines ??= []).push(routine);
      save();
      close();
      render();
    });
  });
}

function updateRoutine(routine,key,update) {
  const entry = JournalCare.entry(s,routine.id,key,routine.name);
  update(entry);
  for (const task of s.tasks[key] || []) if (task.careId === routine.id) {
    if (entry.done !== !!task.done) applyTaskStatus(task,entry.done ? 'done' : 'planned');
  }
  save();
}

function careCard(routine,day,parent) {
  const key = iso(day);
  const old = JournalCare.readEntry(s,routine.id,key);
  const card = el('article');
  card.className='tile care-card';
  card.append(el('h3',routine.name));
  const schedule = routine.frequency === 'daily' ? 'Ежедневно'
    : routine.frequency === 'week' ? careDays.filter(([number]) => routine.weekdays?.includes(number)).map(([,label]) => label).join(', ')
      : 'Вручную';
  const details = [schedule,routine.time,routine.showInPlanner ? 'В задачах дня' : ''];
  card.append(el('small',details.filter(Boolean).join(' · ')));
  if (routine.description) card.append(el('p',routine.description));
  const future = key > iso(new Date());
  for (const step of routine.steps || []) {
    const label = el('label',step.name);
    const check = el('input');
    check.type='checkbox';
    check.checked=!!old?.checked?.includes(step.id);
    check.disabled=future;
    check.onchange = () => {
      updateRoutine(routine,key,entry => {
        const values = new Set(entry.checked);
        if (check.checked) values.add(step.id);
        else values.delete(step.id);
        entry.checked=[...values];
        entry.done=routine.steps.every(item => values.has(item.id));
      });
      render();
    };
    label.prepend(check);
    card.append(label);
  }
  const done = btn(old?.done ? 'Снять отметку' : 'Отметить выполненным',() => {
    updateRoutine(routine,key,entry => {
      entry.done=!entry.done;
      entry.checked=entry.done ? (routine.steps || []).map(step => step.id) : [];
    });
    render();
  });
  done.disabled=future;
  const note = textEntry(card,'Заметка о выполнении',old?.note);
  note.disabled=future;
  note.onchange = () => updateRoutine(routine,key,entry => { entry.note=note.value.trim(); });
  const actions = el('div');
  actions.className='row';
  actions.append(done,btn('Редактировать',() => routineEditor(routine)),btn('Архивировать',() => {
    routine.archived=true;
    save();
    render();
  }));
  card.append(actions);
  parent.append(card);
}

function renderCare() {
  const selected = careDate || new Date();
  const key = iso(selected);
  const page = section('Уход за собой');
  const controls = el('div');
  controls.className='row';
  controls.append(btn('Предыдущий день',() => { careDate=add(selected,-1); render(); }),
    btn('Сегодня',() => { careDate=new Date(); render(); }),
    btn('Следующий день',() => { careDate=add(selected,1); render(); }),
    btn('Добавить ритуал',() => routineEditor()));
  page.append(el('p',selected.toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'})),controls);
  const routines = s.careRoutines || [];
  const visible = routines.filter(item => !item.archived && (item.frequency === 'manual' || JournalCare.scheduled(item,selected,s.rest)
    || JournalCare.readEntry(s,item.id,key)));
  for (const item of visible) careCard(item,selected,page);
  if (!visible.length) page.append(el('p','На выбранный день нет ритуалов.'));
  const management = section('Все ритуалы');
  for (const item of routines) {
    const row = el('div');
    row.className='row';
    row.append(el('span',item.name+(item.archived ? ' · архив' : '')),btn('Изменить',() => routineEditor(item)));
    if (item.archived) row.append(btn('Вернуть из архива',() => { item.archived=false; save(); render(); }));
    management.append(row);
  }
  if (!routines.length) management.append(el('p','Здесь появятся созданные ритуалы.'));

  const history = section('История ухода');
  const names = new Map(routines.map(item => [item.id,item.name]));
  const archive = Object.values(s.careEntries || {}).filter(item => item.done || item.note || item.checked?.length)
    .map(item => ({day:item.day,name:item.name || names.get(item.routine),note:item.note,
      status:item.done ? 'Выполнено' : item.checked?.length ? 'Частично' : ''}));
  for (const item of s.care || []) archive.push({day:item.date || '',name:item.name,note:item.note,status:'Прежняя запись'});
  for (const item of archive.sort((a,b) => b.day.localeCompare(a.day))) {
    history.append(el('p',[item.day,item.name,item.status,item.note].filter(Boolean).join(' · ')));
  }
  if (!archive.length) history.append(el('p','Отметок пока нет.'));
}
