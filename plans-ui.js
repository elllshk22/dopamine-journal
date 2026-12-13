const planStatuses = [['active','В работе'],['paused','На паузе'],['done','Достигнуто'],['archived','В архиве']];
const visionStatuses = [['idea','Идея'],['active','В процессе'],['done','Исполнено'],['archived','В архиве']];
const planPeriods = [['custom','Свой период'],['month','Месяц'],['quarter','Квартал'],['year','Год']];

function identity(item) {
  return item.id ||= crypto.randomUUID();
}

function planOptions(type) {
  return [['','Без связи'],...(s[type] || []).map(item => [identity(item),item.name])];
}

function taskPlanControls(form, current) {
  const links = el('div');
  const options = [['','Без связи']];
  for (const [kind,label] of [['projects','Проект'],['goals','Цель']]) {
    for (const item of s[kind] || []) {
      if (item.status === 'archived' && current?.id !== item.id) continue;
      options.push([kind+'/'+identity(item),label+' · '+item.name]);
    }
  }
  const prior = current ? current.kind+'/'+current.id : '';
  const pick = choose(links,'Проект или цель',options,options.some(([value]) => value === prior) ? prior : '');
  const stages = el('div');
  links.append(stages);
  form.append(links);
  let stage;
  function show(selected) {
    stages.replaceChildren();
    const [kind,id] = pick.value.split('/');
    const plan = s[kind]?.find?.(item => item.id === id);
    if (!plan?.stages?.length) { stage = null; return; }
    const choices = [['','Без этапа'],...plan.stages.map(item => [item.id,item.name])];
    stage = choose(stages,'Этап',choices,choices.some(([id]) => id === selected) ? selected : '');
  }
  pick.onchange = () => show('');
  show(current?.stage);
  return () => {
    if (!pick.value) return null;
    const [kind,id] = pick.value.split('/');
    return {kind,id,stage:stage?.value || ''};
  };
}

function textEntry(form,label,value = '') {
  const wrapper = el('label',label);
  const control = el('textarea');
  control.value = value;
  wrapper.append(control);
  form.append(wrapper);
  return control;
}

function editPlan(kind, plan) {
  const project = kind === 'projects';
  const heading = project ? 'Проект' : 'Цель';
  editor(plan ? 'Редактировать · '+heading : 'Добавить · '+heading,(form,close) => {
    const item = plan || {};
    const name = field(form,'Название','text',item.name);
    name.required = true;
    const description = textEntry(form,'Описание',item.description);
    const reason = textEntry(form,'Мотивация',item.motivation);
    const next = field(form,'Следующий шаг','text',item.step);
    const icon = field(form,'Значок','text',item.icon);
    icon.maxLength = 12;
    const selectedCategory = category(item);
    const cat = choose(form,'Сфера',[...new Set([selectedCategory,...categories()])].map(value => [value,value]),selectedCategory);
    const period = choose(form,'Период',planPeriods,item.period || 'custom');
    const start = field(form,'Начало','date',item.start);
    const due = field(form,'Срок','date',item.due);
    const status = choose(form,'Статус',planStatuses,item.status || 'active');
    function suggestDates() {
      if (period.value === 'custom') return;
      const base = start.value ? new Date(start.value+'T12:00:00') : new Date();
      if (!Number.isFinite(base.getTime())) return;
      const months = {month:1,quarter:3,year:12}[period.value];
      const month = base.getMonth()+months;
      const last = new Date(base.getFullYear(),month+1,0).getDate();
      const end = new Date(base.getFullYear(),month,Math.min(base.getDate(),last),12);
      start.value = iso(base);
      due.value = iso(add(end,-1));
    }
    period.onchange = suggestDates;
    start.onchange = suggestDates;
    const mode = choose(form,'Расчёт прогресса',[['manual','Вручную'],['metric','По показателю'],['stages','По этапам']],item.mode || (plan ? 'manual' : 'stages'));
    const manualGroup = el('div');
    const manual = field(manualGroup,'Прогресс, %','number',item.progress ?? 0);
    manual.min = '0';
    manual.max = '100';
    const metricGroup = el('div');
    const metric = field(metricGroup,'Единица измерения','text',item.metric);
    const target = field(metricGroup,'Целевое значение','number',item.target);
    target.min = '0.01';
    const current = field(metricGroup,'Текущее значение','number',item.current ?? 0);
    current.min = '0';
    function showMode() {
      manualGroup.hidden = manual.disabled = mode.value !== 'manual';
      metricGroup.hidden = metric.disabled = target.disabled = current.disabled = mode.value !== 'metric';
    }
    mode.onchange = showMode;
    showMode();
    form.append(manualGroup,metricGroup);

    const list = el('div');
    list.append(el('h3','Этапы'));
    const stageRows = [];
    function addStage(stage = {}) {
      const row = el('div');
      row.className = 'row';
      const name = field(row,'Название этапа','text',stage.name);
      const entry = {stage,name};
      stageRows.push(entry);
      const remove = btn('Убрать этап',() => {
        if (stage.id && JournalPlans.linkedTasks(s,kind,item.id).some(({task}) => task.planRef.stage === stage.id) &&
            !confirm('Связанные задачи останутся в плане, связь с этапом будет снята. Продолжить?')) return;
        stageRows.splice(stageRows.indexOf(entry),1);
        row.remove();
      });
      remove.type = 'button';
      row.append(remove);
      list.append(row);
    }
    for (const stage of item.stages || []) addStage(stage);
    const addRow = btn('Добавить этап',() => addStage());
    addRow.type = 'button';
    form.append(list,addRow);
    const photo = field(form,'Фото','file');
    photo.accept = 'image/*';
    submit(form,'Сохранить',async () => {
      if (!name.value.trim()) throw new Error('Введи название.');
      if (start.value && due.value && start.value > due.value) throw new Error('Срок должен быть не раньше начала.');
      if (mode.value === 'metric' && !(Number(target.value) > 0)) throw new Error('Укажи цель больше нуля.');
      const image = photo.files[0] ? await photoData(photo.files[0]) : item.photo;
      const stages = stageRows.filter(row => row.name.value.trim()).map(({stage,name}) => ({
        ...stage,id:identity(stage),name:name.value.trim(),done:!!stage.done
      }));
      for (const {task} of JournalPlans.linkedTasks(s,kind,item.id)) {
        if (task.planRef.stage && !stages.some(stage => stage.id === task.planRef.stage)) task.planRef.stage = '';
      }
      Object.assign(item,{id:identity(item),name:name.value.trim(),description:description.value,motivation:reason.value,step:next.value,
        icon:icon.value.trim(),category:cat.value,period:period.value,start:start.value,due:due.value,status:status.value,
        mode:mode.value,progress:Number(manual.value),metric:metric.value,target:Number(target.value),current:Number(current.value),
        photo:image,stages});
      if (!plan) (s[kind] ??= []).push(item);
      save();
      close();
      render();
    });
  });
}

function planCard(plan,kind,parent) {
  const card = el('article');
  card.className = 'tile plan-card';
  if (plan.photo) photoTiles(card,[{src:plan.photo,caption:plan.name}]);
  card.append(el('h3',[plan.icon,plan.name].filter(Boolean).join(' ')));
  const dateRange = [plan.start,plan.due].filter(Boolean).join(' — ');
  card.append(el('small',[category(plan),planStatuses.find(([id]) => id === (plan.status || 'active'))?.[1],dateRange].filter(Boolean).join(' · ')));
  for (const text of [plan.description,plan.motivation,plan.step]) if (text) card.append(el('p',text));
  const links = JournalPlans.linkedTasks(s,kind,plan.id);
  const total = JournalPlans.progress(plan,links);
  const meter = el('progress');
  meter.max = 100;
  meter.value = total;
  meter.setAttribute('aria-label','Прогресс · '+plan.name);
  card.append(meter,el('p',total+'%'+(plan.mode === 'metric' ? ' · '+Number(plan.current || 0)+' из '+plan.target+' '+(plan.metric || '') : '')));
  const items = el('div');
  function addPlanTask(stage) {
    taskEditor(null,new Date(),{name:stage?.name || '',category:category(plan),planRef:{kind,id:identity(plan),stage:stage?.id || ''}});
  }
  for (const stage of plan.stages || []) {
    const row = el('div');
    row.className = 'row';
    const label = el('label',stage.name);
    const check = el('input');
    check.type = 'checkbox';
    check.checked = JournalPlans.stageDone(stage,links);
    check.disabled = links.some(({task}) => task.planRef.stage === stage.id);
    check.onchange = () => { stage.done=check.checked; save(); render(); };
    label.prepend(check);
    row.append(label,btn('Задача для этапа',() => addPlanTask(stage)));
    items.append(row);
  }
  for (const {date,task} of links) {
    const label = el('label',date+' · '+taskName(task));
    const checkbox = el('input');
    checkbox.type = 'checkbox';
    checkbox.checked = !!task.done;
    checkbox.onchange = () => setTaskDone(task,checkbox.checked);
    label.prepend(checkbox);
    items.append(label,btn('Открыть задачу',() => taskEditor(task,new Date(date+'T12:00:00'))));
  }
  if (links.length || plan.stages?.length) card.append(items);
  card.append(btn('Добавить связанную задачу',() => addPlanTask()),btn('Редактировать',() => editPlan(kind,plan)));
  parent.append(card);
}

function renderPlans(kind) {
  const page = section(kind === 'projects' ? 'Проекты' : 'Долгосрочные цели');
  page.append(btn(kind === 'projects' ? 'Добавить проект' : 'Добавить цель',() => editPlan(kind)));
  const items = s[kind] || [];
  const archived = el('details');
  archived.append(el('summary','Архив'));
  for (const plan of items) planCard(plan,kind,plan.status === 'archived' ? archived : page);
  if (!items.length) page.append(el('p','Записей пока нет.'));
  if (items.some(plan => plan.status === 'archived')) page.append(archived);
}

function visionEditor(record) {
  editor(record ? 'Редактировать желание' : 'Новое желание',(form,close) => {
    const item = record || {};
    const name = field(form,'Название','text',item.name);
    name.required = true;
    const why = textEntry(form,'Почему хочу',item.why);
    const categoryValue = category(item);
    const cat = choose(form,'Сфера',[...new Set([categoryValue,...categories()])].map(value => [value,value]),categoryValue);
    const state = choose(form,'Статус',visionStatuses,item.status || 'idea');
    const size = choose(form,'Размер',[['normal','Обычный'],['wide','Широкий']],item.size || 'normal');
    const goal = choose(form,'Связанная цель',planOptions('goals'),item.goalId || '');
    const wish = choose(form,'Связанная хотелка',planOptions('wishes'),item.wishId || '');
    const prior = diaryPhotos(item);
    const retain = prior.map((photo,index) => {
      const label = el('label','Оставить фотографию '+(index+1));
      const check = el('input');
      check.type = 'checkbox';
      check.checked = true;
      label.prepend(check);
      form.append(label);
      return check;
    });
    const files = field(form,'Добавить фотографии','file');
    files.accept = 'image/*';
    files.multiple = true;
    submit(form,'Сохранить',async () => {
      if (!name.value.trim()) throw new Error('Введи название желания.');
      const selected = [...files.files];
      if (retain.filter(check => check.checked).length+selected.length > 6) throw new Error('В одной карточке может быть до шести фотографий.');
      const photos = prior.filter((_,index) => retain[index].checked).map(({src,caption}) => ({src,caption}));
      for (const file of selected) photos.push({src:await photoData(file),caption:''});
      Object.assign(item,{id:identity(item),name:name.value.trim(),why:why.value,category:cat.value,status:state.value,size:size.value,
        goalId:goal.value,wishId:wish.value,photos});
      delete item.photo;
      delete item.photoCaption;
      if (!record) (s.vision ??= []).push(item);
      save();
      close();
      render();
    });
  });
}

function renderVision() {
  const page = section('Карта желаний');
  page.append(btn('Добавить желание',() => visionEditor()));
  const grid = el('div');
  grid.className = 'vision-grid';
  page.append(grid);
  const archive = el('details');
  archive.append(el('summary','Архив исполненного'));
  const all = s.vision || [];
  function changeOrder(item,direction) {
    const group = all.filter(record => (record.status === 'done' || record.status === 'archived') === (item.status === 'done' || item.status === 'archived'));
    const neighbor = group[group.indexOf(item)+direction];
    if (!neighbor) return;
    JournalPlans.shift(all,item,all.indexOf(neighbor)-all.indexOf(item));
    save();
    render();
  }
  for (const item of all) {
    const card = el('article');
    card.className = 'vision-card tile'+(item.size === 'wide' ? ' wide' : '');
    const photos = diaryPhotos(item);
    if (photos.length) photoTiles(card,photos);
    card.append(el('h3',item.name),el('small',[category(item),visionStatuses.find(([id]) => id === (item.status || 'idea'))?.[1]].filter(Boolean).join(' · ')));
    if (item.why) card.append(el('p',item.why));
    const goal = s.goals?.find(record => record.id === item.goalId);
    const wish = s.wishes.find(record => record.id === item.wishId);
    if (goal) card.append(btn('Цель · '+goal.name,() => go('Цели')));
    if (wish) card.append(btn('Хотелка · '+wish.name,() => go('Хотелки')));
    const actions = el('div');
    actions.className = 'row';
    actions.append(btn('Изменить',() => visionEditor(item)),btn('Раньше',() => changeOrder(item,-1)),btn('Позже',() => changeOrder(item,1)));
    const done = item.status === 'done' || item.status === 'archived';
    actions.append(btn(done ? 'Вернуть на доску' : 'Исполнено',() => { item.status=done ? 'active' : 'done'; save(); render(); }));
    card.append(actions);
    (done ? archive : grid).append(card);
  }
  if (!all.some(item => item.status !== 'done' && item.status !== 'archived')) page.append(el('p','На доске пока нет активных желаний.'));
  if (all.some(item => item.status === 'done' || item.status === 'archived')) page.append(archive);
}
