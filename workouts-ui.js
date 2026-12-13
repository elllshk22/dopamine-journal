const muscleGroups = ['Ноги','Ягодицы','Спина','Грудь','Плечи','Руки','Корпус','Всё тело'];
const workoutExercises = [
  ['Приседания','Ноги'],['Ягодичный мост','Ягодицы'],['Становая тяга','Спина'],['Жим лёжа','Грудь'],
  ['Жим гантелей','Плечи'],['Тяга верхнего блока','Спина'],['Сгибание рук с гантелями','Руки'],['Скручивания','Корпус']
];

function workoutCatalog() {
  return [...workoutExercises.map(([name,group]) => ({name,group})),...(s.exerciseLibrary || [])];
}

function exerciseLibrary() {
  const panel = section('Справочник упражнений');
  panel.append(btn('К дневнику тренировок',() => go('Тренировки')));
  const filter = choose(panel,'Группа мышц',[['','Все группы'],...muscleGroups.map(name => [name,name])],'');
  const list = el('div');
  panel.append(list,btn('Добавить упражнение',() => editor('Новое упражнение',(form,close) => {
    const name = field(form,'Название','text');
    name.required = true;
    const group = choose(form,'Группа мышц',muscleGroups.map(name => [name,name]),muscleGroups[0]);
    submit(form,'Сохранить',() => {
      const title = name.value.trim();
      if (!title) throw new Error('Укажи название упражнения.');
      if (workoutCatalog().some(item => JournalActivities.nameKey(item.name) === JournalActivities.nameKey(title))) throw new Error('Такое упражнение уже есть.');
      (s.exerciseLibrary ??= []).push({name:title,group:group.value});
      save();
      close();
      render();
    });
  })));
  function show() {
    list.replaceChildren();
    for (const item of workoutCatalog().filter(item => !filter.value || item.group === filter.value)) list.append(el('p',item.name+' · '+item.group));
  }
  filter.onchange = show;
  show();
}

function workoutEditor(previous, options = {}) {
  const existing = options.edit ? previous : null;
  const isTemplate = !!options.template;
  editor(isTemplate ? 'Шаблон тренировки' : existing ? 'Редактировать тренировку' : 'Записать тренировку',(form,close) => {
    const name = field(form,'Название','text',previous?.name);
    name.required = true;
    const date = isTemplate ? null : field(form,'Дата','date',existing?.date || iso(new Date()));
    if (date) { date.required=true; date.max=iso(new Date()); }
    const duration = field(form,'Продолжительность, мин','number',previous?.duration || undefined);
    duration.min='1';
    duration.step='1';
    const note = textEntry(form,'Комментарий',previous?.note);
    const exercises = el('div');
    exercises.className = 'exercise-list';
    exercises.append(el('h3','Упражнения и подходы'));
    const rows = [];
    function addExercise(entry = {}) {
      const row = el('fieldset');
      row.append(el('legend','Упражнение'));
      const catalog = workoutCatalog();
      const names = [['','Своё упражнение'],...catalog.map(item => [item.name,item.name+' · '+item.group])];
      const pick = choose(row,'Из справочника',names,catalog.some(item => item.name === entry.name) ? entry.name : '');
      const title = field(row,'Название упражнения','text',entry.name);
      const group = choose(row,'Группа мышц',[['','Не указана'],...muscleGroups.map(name => [name,name])],entry.group || '');
      pick.onchange = () => {
        const match = catalog.find(item => item.name === pick.value);
        if (match) { title.value=match.name; group.value=match.group; }
      };
      const sets = [];
      const list = el('div');
      function addSet(set = {}) {
        const block = el('div');
        block.className = 'row';
        const reps = field(block,'Повторения','number',set.reps);
        reps.min='1'; reps.step='1';
        const weight = field(block,'Вес, кг','number',set.weight);
        weight.min='0';
        const item = {reps,weight};
        sets.push(item);
        const remove = btn('Убрать подход',() => { sets.splice(sets.indexOf(item),1); block.remove(); });
        remove.type='button';
        block.append(remove);
        list.append(block);
      }
      for (const set of entry.sets || [{}]) addSet(set);
      const more = btn('Добавить подход',() => addSet());
      more.type='button';
      row.append(list,more);
      const item = {title,group,sets};
      rows.push(item);
      const remove = btn('Убрать упражнение',() => { rows.splice(rows.indexOf(item),1); row.remove(); });
      remove.type='button';
      row.append(remove);
      exercises.append(row);
    }
    for (const item of previous?.exercises || []) addExercise(item);
    const button = btn('Добавить упражнение',() => addExercise());
    button.type='button';
    form.append(exercises,button);
    const cardio = el('fieldset');
    cardio.append(el('legend','Кардио'));
    const cardioName = field(cardio,'Занятие','text',previous?.cardio?.name);
    const cardioMinutes = field(cardio,'Минуты кардио','number',previous?.cardio?.minutes || undefined);
    cardioMinutes.min='1'; cardioMinutes.step='1';
    const distance = field(cardio,'Дистанция, км','number',previous?.cardio?.distance);
    distance.min='0';
    form.append(cardio);
    const getHabit = isTemplate ? () => null : habitMarkPicker(form,s.workoutHabit || 'base1');
    submit(form,'Сохранить',() => {
      if (!name.value.trim()) throw new Error('Введи название тренировки.');
      const day = date ? activityDay(date.value) : null;
      const entries = [];
      for (const row of rows) {
        if (!row.title.value.trim()) throw new Error('Заполни названия упражнений или убери пустые строки.');
        const sets = row.sets.filter(set => set.reps.value !== '' || set.weight.value !== '').map(set => {
          if (!(Number(set.reps.value) > 0)) throw new Error('Укажи число повторений для заполненного подхода.');
          return {reps:Number(set.reps.value),weight:Number(set.weight.value)};
        });
        if (!sets.length && !isTemplate) throw new Error('Укажи хотя бы один подход на упражнение.');
        entries.push({name:row.title.value.trim(),group:row.group.value,sets});
      }
      const cardioEntry = cardioName.value.trim() ? {name:cardioName.value.trim(),minutes:Number(cardioMinutes.value),distance:Number(distance.value)} : null;
      if ((cardioMinutes.value || distance.value) && !cardioEntry) throw new Error('Укажи занятие для записи кардио.');
      if (!entries.length && !cardioEntry && !Number(duration.value)) throw new Error('Добавь упражнение, кардио или продолжительность.');
      const convert = existing?.legacySource;
      const record = convert ? {...convert,id:crypto.randomUUID()} : existing || {id:crypto.randomUUID()};
      Object.assign(record,{name:name.value.trim(),duration:Number(duration.value),note:note.value.trim(),exercises:entries,cardio:cardioEntry});
      if (day) record.date=iso(day);
      if (!existing || convert) (s[isTemplate ? 'workoutTemplates' : 'workoutSessions'] ??= []).push(record);
      if (convert) s.workouts = s.workouts.filter(entry => entry !== convert);
      const habit = getHabit();
      if (habit) {
        record.habitId=habit.id;
        s.workoutHabit=habit.id;
        completeActivityHabit(habit,day);
      }
      save();
      close();
      render();
    });
  });
}

function renderStrengthHistory() {
  const panel = section('Рабочие веса и личные рекорды');
  const history = JournalActivities.strengthHistory(JournalActivities.workoutHistory(s));
  if (!history.length) {
    panel.append(el('p','Запиши упражнение с подходами, чтобы увидеть рабочие веса.'));
    return;
  }
  const filters = choose(panel,'Упражнение',history.map((item,index) => [String(index),item.name]),'0');
  const chart = el('div');
  panel.append(chart);
  function show() {
    const item = history[Number(filters.value)];
    chart.replaceChildren(el('p','Максимальный рабочий вес · '+item.best+' кг'));
    for (const [date,weight] of item.days) {
      const row = el('div');
      row.className='chartrow';
      const bar = el('div');
      bar.className='bar';
      bar.style.width = (item.best ? weight/item.best*100 : 0)+'%';
      row.append(el('small',date),bar,el('small',weight+' кг'));
      chart.append(row);
    }
  }
  filters.onchange=show;
  show();
}

function renderWorkouts() {
  const page = section('Дневник тренировок');
  const history = JournalActivities.workoutHistory(s).sort((a,b) => b.date.localeCompare(a.date));
  page.append(btn('Записать тренировку',() => workoutEditor()),btn('Справочник упражнений',() => go('Справочник упражнений')));
  if (history.length) page.append(btn('Повторить последнюю',() => workoutEditor(history[0])));
  const templatePanel = section('Шаблоны');
  templatePanel.append(btn('Создать шаблон',() => workoutEditor(null,{template:true})));
  for (const item of s.workoutTemplates || []) {
    const row = el('div');
    row.className='row';
    row.append(btn(item.name,() => workoutEditor(item)),btn('Изменить шаблон',() => workoutEditor(item,{template:true,edit:true})));
    templatePanel.append(row);
  }
  const sessions = section('История');
  for (const record of history) {
    const card = el('article');
    card.className='tile';
    card.append(el('h3',record.name),el('small',[record.date,record.duration ? record.duration+' мин' : ''].filter(Boolean).join(' · ')));
    for (const exercise of record.exercises || []) {
      const sets = exercise.sets.map(set => set.reps+' × '+set.weight+' кг').join(' · ');
      card.append(el('p',[exercise.name,exercise.group,sets].filter(Boolean).join(' · ')));
    }
    if (record.cardio) card.append(el('p',[record.cardio.name,record.cardio.minutes ? record.cardio.minutes+' мин' : '',
      record.cardio.distance ? record.cardio.distance+' км' : ''].filter(Boolean).join(' · ')));
    if (record.note) card.append(el('p',record.note));
    card.append(btn('Редактировать',() => workoutEditor(record,{edit:true})));
    card.append(btn('Повторить',() => workoutEditor(record)),btn('Сохранить как шаблон',() => workoutEditor(record,{template:true})));
    sessions.append(card);
  }
  if (!history.length) sessions.append(el('p','Записей пока нет.'));
  renderStrengthHistory();
}
