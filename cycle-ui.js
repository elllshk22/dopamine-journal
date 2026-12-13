let cycleMonth = null;

function cycleSettings(parent) {
  const block = el('div');
  block.append(el('h3','Календарь цикла'));
  const label = el('label','Показывать раздел в дневнике');
  const flag = el('input');
  flag.type='checkbox';
  flag.checked=s.cycleEnabled === true;
  flag.onchange = () => { s.cycleEnabled=flag.checked; save(); render(); };
  label.prepend(flag);
  block.append(label,el('small','Записи остаются на устройстве и входят в полный экспорт резервной копии.'));
  parent.append(block);
}

function editCyclePeriod(existing, selected) {
  editor(existing ? 'Редактировать период' : 'Добавить период',(form,close) => {
    const period = existing || {};
    const today = iso(new Date());
    const start = field(form,'Начало','date',period.start || selected || today);
    start.required=true;
    start.max=today;
    const end = field(form,'Окончание','date',period.end);
    end.max=today;
    const note = textEntry(form,'Заметка',period.note);
    submit(form,'Сохранить',() => {
      const current = s.cyclePeriods || [];
      const next = {start:start.value,end:end.value,note:note.value.trim()};
      const error = JournalCycle.validatePeriod(next,current.filter(item => item !== existing),today);
      if (error) throw new Error(error);
      Object.assign(period,next);
      if (!existing) (s.cyclePeriods ??= []).push(period);
      cycleMonth=new Date(start.value+'T12:00:00');
      save();
      close();
      render();
    });
  });
}

function editCycleDay(day) {
  editor('Самочувствие · '+day,(form,close) => {
    const today = iso(new Date());
    const selected = field(form,'Дата','date',day);
    selected.max=today;
    selected.required=true;
    const old = s.cycleDays?.[day] || {};
    const condition = choose(form,'Самочувствие',[
      ['','Не отмечено'],['good','Хорошее'],['neutral','Обычное'],['poor','Плохое']
    ],old.condition || '');
    const symptoms = textEntry(form,'Симптомы',old.symptoms);
    const note = textEntry(form,'Заметка',old.note);
    submit(form,'Сохранить',() => {
      const key = selected.value;
      if (!Number.isFinite(JournalCycle.stamp(key)) || key > today) throw new Error('Выбери сегодняшнюю или прошедшую дату.');
      const current = (s.cycleDays ??= {});
      if (key !== day && current[key]) throw new Error('Для этой даты уже есть запись. Открой её в календаре.');
      if (key !== day) delete current[day];
      if (condition.value || symptoms.value.trim() || note.value.trim()) current[key]={condition:condition.value,symptoms:symptoms.value.trim(),note:note.value.trim()};
      else delete current[key];
      cycleMonth=new Date(key+'T12:00:00');
      save();
      close();
      render();
    });
  });
}

function renderCycle() {
  const panel = section('Календарь цикла');
  if (s.cycleEnabled !== true) { cycleSettings(panel); return; }
  const today = iso(new Date());
  const selected = cycleMonth || new Date();
  const first = new Date(selected.getFullYear(),selected.getMonth(),1,12);
  const count = new Date(selected.getFullYear(),selected.getMonth()+1,0).getDate();
  const periods = s.cyclePeriods || [];
  const controls = el('div');
  controls.className='row';
  controls.append(btn('Предыдущий месяц',() => {cycleMonth=add(first,-1);render();}),
    btn('Текущий месяц',() => {cycleMonth=new Date();render();}),
    btn('Следующий месяц',() => {cycleMonth=add(first,count);render();}),
    btn('Добавить период',() => editCyclePeriod()),btn('Отметить самочувствие',() => editCycleDay(today)));
  panel.append(el('p',selected.toLocaleDateString('ru-RU',{year:'numeric',month:'long'})),controls);
  const forecast = JournalCycle.estimate(periods);
  const calendar = el('div');
  calendar.className='calendar cycle-calendar';
  for (const day of ['Пн','Вт','Ср','Чт','Пт','Сб','Вс']) calendar.append(el('small',day));
  for (let index=0;index<(first.getDay()+6)%7;index++) calendar.append(el('span'));
  for (let index=0;index<count;index++) {
    const day = add(first,index);
    const key = iso(day);
    const logged = periods.some(item => item.start <= key && key <= (item.end || item.start));
    const noted = !!s.cycleDays?.[key];
    const predicted = forecast?.date === key && key >= today;
    const button = btn(String(day.getDate()),() => editCycleDay(key));
    button.disabled=key > today;
    button.setAttribute('aria-label',[key,logged ? 'Записанный период' : '',noted ? 'Есть заметка' : '',predicted ? 'Приблизительный прогноз' : ''].filter(Boolean).join(' · '));
    if (logged) button.classList.add('cycle-logged');
    if (predicted) button.classList.add('cycle-predicted');
    if (noted) button.append(el('small','Запись'));
    calendar.append(button);
  }
  panel.append(calendar,el('small','Заливка — записанный период. Пунктир — приблизительная дата.'));
  if (forecast?.date >= today) {
    panel.append(el('p','Приблизительное начало следующего периода · '+forecast.date),
      el('small','По '+forecast.sample+' последним интервалам. Разброс по прошлым записям · '+forecast.earliest+' — '+forecast.latest+'.'));
  } else if (forecast) {
    panel.append(el('p','Последняя расчётная дата уже прошла. Прогноз обновится после новой записи о начале периода.'));
  } else {
    panel.append(el('p','Чтобы показать прогноз, нужны четыре записи о начале периода.'));
  }
  panel.append(el('small','Календарь предназначен для наблюдений. Прогноз не подходит для диагностики или контрацепции.'));
  const history = section('История периодов');
  const durations = new Map(JournalCycle.history(periods).map(item => [item.end,item.days]));
  for (const period of [...periods].sort((a,b) => b.start.localeCompare(a.start))) {
    const card = el('article');
    card.className='tile';
    const days = durations.get(period.start);
    card.append(el('p',period.start+(period.end ? ' — '+period.end : ' · окончание не отмечено')),
      days ? el('small','С предыдущего начала · '+days+' дн.') : el('span'));
    if (period.note) card.append(el('p',period.note));
    card.append(btn('Изменить период',() => editCyclePeriod(period)),btn('Удалить период',() => {
      if (!confirm('Удалить эту запись о периоде?')) return;
      s.cyclePeriods=periods.filter(item => item !== period);
      save();
      render();
    }));
    history.append(card);
  }
  const notes = Object.entries(s.cycleDays || {}).map(([day,entry]) => ({day,...entry}));
  for (const entry of s.cycle || []) notes.push({day:entry.date || '',symptoms:entry.name,note:entry.note,legacy:true});
  if (notes.length) {
    const notesPanel = section('Записи самочувствия');
    for (const entry of notes.sort((a,b) => b.day.localeCompare(a.day))) {
      const row = el('div');
      row.className='row';
      const condition = {good:'Хорошее',neutral:'Обычное',poor:'Плохое'}[entry.condition];
      row.append(el('p',[entry.day,condition,entry.symptoms,entry.note].filter(Boolean).join(' · ')));
      if (!entry.legacy) row.append(btn('Редактировать',() => editCycleDay(entry.day)));
      notesPanel.append(row);
    }
  }
  cycleSettings(panel);
}
