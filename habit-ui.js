function habitEditor(habit) {
  editor(habit ? 'Редактировать привычку' : 'Новая привычка',(form,close) => {
    const name = field(form,'Название','text',habit?.name);
    name.required = true;
    const icon = field(form,'Значок','text',habit?.icon);
    icon.maxLength = 12;
    const color = field(form,'Цвет','color',/^#[\da-f]{6}$/i.test(habit?.color || '') ? habit.color : '#b57cae');
    const cat = choose(form,'Сфера',[...new Set([category(habit || {}),...categories()])].map(value => [value,value]),category(habit || {}));
    const amount = field(form,'Награда, ₽','number',habit?.reward ?? 0);
    amount.min = '0';
    const minutes = field(form,'Длительность, минут','number',habit?.minutes);
    minutes.min = '1';
    minutes.step = '1';
    const count = field(form,'Количественная цель','number',habit?.targetCount);
    count.min = '0.01';
    const unit = field(form,'Единица измерения','text',habit?.targetUnit);
    submit(form,'Сохранить',() => {
      if (!name.value.trim()) throw new Error('Введи название привычки.');
      const item = habit || {id:crypto.randomUUID()};
      Object.assign(item,{name:name.value.trim(),icon:icon.value.trim(),color:color.value,category:cat.value,reward:Number(amount.value),
        minutes:Number(minutes.value) || undefined,targetCount:Number(count.value) || undefined,targetUnit:unit.value.trim()});
      if (item.base !== undefined) s.rates[item.base] = item.reward;
      if (!habit) templates().push(item);
      refreshHabits();
      save();
      close();
      render();
    });
  });
}

function renderHabits() {
  const panel = section('Привычки');
  panel.append(btn('Новая привычка',() => habitEditor()));
  const archived = el('details');
  archived.append(el('summary','Архив'));
  const all = templates();
  if (!all.length) panel.append(el('p','Создай привычку, которую хочешь отслеживать.'));
  for (const habit of all) {
    const card = el('article');
    card.className = 'tile';
    card.append(el('h3',[habit.icon,habit.name].filter(Boolean).join(' ')));
    if (/^#[\da-f]{6}$/i.test(habit.color || '')) card.style.borderInlineStart = '4px solid '+habit.color;
    const info = [category(habit),money(habit.reward || 0),habit.minutes ? habit.minutes+' мин' : '',
      habit.targetCount ? [habit.targetCount,habit.targetUnit].filter(Boolean).join(' ') : ''];
    card.append(el('p',info.filter(Boolean).join(' · ')));
    if (!habit.archived) card.append(scheduleControl(habit));
    const actions = el('div');
    actions.className = 'row';
    actions.append(btn('Изменить',() => habitEditor(habit)),btn(habit.archived ? 'Вернуть' : 'Архивировать',() => {
      habit.archived = !habit.archived;
      refreshHabits();
      save();
      render();
    }),btn('Удалить',() => {
      if (!confirm('Удалить привычку? Прошлые отметки сохранятся.')) return;
      s.templates = all.filter(item => item !== habit);
      refreshHabits();
      save();
      render();
    }));
    card.append(actions);
    (habit.archived ? archived : panel).append(card);
  }
  if (all.some(habit => habit.archived)) panel.append(archived);
}

function showQuotaHabits(panel, selectedDay) {
  const key = iso(selectedDay);
  for (const habit of templates()) {
    if (habit.archived) continue;
    const series = JournalHabits.history(habit,selectedDay,s);
    const progress = JournalHabits.quota(habit,selectedDay,s);
    if (!progress && !series.current && !series.best) continue;
    const item = el('div');
    item.className = 'tile';
    item.append(el('strong',[habit.icon,habit.name].filter(Boolean).join(' ')));
    const unit = progress ? (progress.weekly ? 'нед.' : 'мес.') : 'вып.';
    item.append(el('p','Серия · '+series.current+' '+unit+' · Лучшая · '+series.best));
    if (progress) {
      item.append(el('p',progress.goal ? 'Цель на '+(progress.weekly?'неделю':'месяц')+' · '+progress.count+' из '+progress.goal : 'На этот период цели нет.'));
      if (progress.goal && progress.goal < habit.quota) item.append(el('small','На этот период цель уменьшена с учётом даты начала и отдыха.'));
      const existing = (s.tasks[key] || []).find(task => task.template === habit.id && task.done);
      const button = btn(existing ? 'Снять отметку' : 'Отметить выполнение',() => {
        if (existing) { setTaskDone(existing,false); return; }
        let task = (s.tasks[key] || []).find(task => task.template === habit.id && !task.done);
        if (!task) {
          task = {...automaticTask(habit),automatic:false};
          tasks(selectedDay).push(task);
        }
        setTaskDone(task,true);
      });
      button.disabled = key > iso(new Date()) || (!existing && !!habit.quotaSince && key < habit.quotaSince);
      item.append(button);
    }
    panel.append(item);
  }
}

function renderRestSettings() {
  const panel = section('Режим отдыха');
  const current = s.rest;
  panel.append(el('p',current ? current.from+' — '+current.to : 'Выключен'));
  function rememberPast() {
    if (!current) return;
    const yesterday = iso(add(new Date(),-1));
    const end = current.to < yesterday ? current.to : yesterday;
    if (current.from <= end) (s.restHistory ??= []).push({from:current.from,to:end});
  }
  function change(rest) {
    rememberPast();
    if (rest) s.rest = rest;
    else delete s.rest;
    refreshHabits();
    save();
    render();
  }
  panel.append(btn('Отдых сегодня',() => {
    const today = iso(new Date());
    change({from:today,to:today});
  }),btn('Выбрать период',() => editor('Период отдыха',(form,close) => {
    const today = iso(new Date());
    const from = field(form,'Начало','date',current?.from || today);
    const to = field(form,'Конец','date',current?.to || today);
    from.required = to.required = true;
    submit(form,'Сохранить',() => {
      if (from.value > to.value) throw new Error('Дата окончания должна быть позже начала или совпадать с ним.');
      close();
      change({from:from.value,to:to.value});
    });
  })));
  if (current) panel.append(btn('Выключить отдых',() => change(null)));
}
