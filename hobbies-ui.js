function hobbyList() {
  const legacy = JournalActivities.legacyHobbies(s);
  const added = s.hobbyProfiles || [];
  const represented = new Set(added.map(item => item.legacyKey).filter(Boolean));
  return [...added,...[...legacy.values()].filter(item => !represented.has(item.key)).map(item => ({name:item.name,legacyKey:item.key}))];
}

function hobbyRecords(hobby) {
  const old = hobby.legacyKey ? JournalActivities.legacyHobbies(s).get(hobby.legacyKey)?.logs || [] : [];
  return [...old,...(hobby.id ? (s.practiceLog || []).filter(entry => entry.hobbyId === hobby.id) : [])];
}

function persistHobby(hobby) {
  if (!hobby.id) {
    hobby.id=crypto.randomUUID();
    (s.hobbyProfiles ??= []).push(hobby);
  }
  return hobby;
}

function hobbyEditor(hobby) {
  editor(hobby ? 'Редактировать хобби' : 'Новое хобби',(form,close) => {
    const item = hobby || {};
    const name = field(form,'Название','text',item.name);
    name.required=true;
    const goal = textEntry(form,'Цель',item.goal);
    const target = field(form,'Цель на месяц, минут','number',item.target);
    target.min='0';
    target.step='1';
    const note = textEntry(form,'Заметки',item.note);
    const wins = textEntry(form,'Достижения',item.wins);
    const songs = textEntry(form,'Песни или произведения',item.songs);
    const drills = textEntry(form,'Упражнения',item.drills);
    const chords = textEntry(form,'Аккорды',item.chords);
    const habits = availableHabits();
    const linked = choose(form,'Связанная привычка',[['','Без связи'],...habits.map(value => [value.id,value.name])],item.habitId || '');
    submit(form,'Сохранить',() => {
      if (!name.value.trim()) throw new Error('Введи название.');
      Object.assign(item,{name:name.value.trim(),goal:goal.value,note:note.value,wins:wins.value,target:Number(target.value),
        songs:songs.value,drills:drills.value,chords:chords.value,habitId:linked.value});
      persistHobby(item);
      save();
      close();
      render();
    });
  });
}

function practiceEditor(hobby, entry) {
  editor(entry ? 'Редактировать занятие' : 'Записать занятие',(form,close) => {
    const date = field(form,'Дата','date',entry?.date || iso(new Date()));
    date.required=true;
    date.max=iso(new Date());
    const minutes = field(form,'Время, минут','number',entry?.minutes);
    minutes.required=true;
    minutes.min='1';
    minutes.step='1';
    const note = textEntry(form,'Заметка о занятии',entry?.note);
    const getHabit = habitMarkPicker(form,hobby.habitId);
    submit(form,'Сохранить',() => {
      const day = activityDay(date.value);
      persistHobby(hobby);
      const habit = getHabit();
      if (entry?.legacySource) {
        Object.assign(entry.legacySource,{date:date.value,minutes:Number(minutes.value),note:note.value});
      } else {
        const item = entry || {id:crypto.randomUUID()};
        Object.assign(item,{hobbyId:hobby.id,date:date.value,minutes:Number(minutes.value),note:note.value,habitId:habit?.id || hobby.habitId || ''});
        if (!entry) (s.practiceLog ??= []).push(item);
      }
      completeActivityHabit(habit,day);
      save();
      close();
      render();
    });
  });
}

function renderHobbies() {
  const page = section('Хобби');
  page.append(btn('Добавить хобби',() => hobbyEditor()));
  const month = iso(new Date()).slice(0,7);
  const hobbies = hobbyList();
  if (!hobbies.length) page.append(el('p','Записей пока нет.'));
  for (const hobby of hobbies) {
    const card = el('article');
    card.className='tile hobby-card';
    const items = hobbyRecords(hobby);
    const stats = JournalActivities.practiceStats(items,month);
    card.append(el('h3',hobby.name),el('p',stats.month+' мин за месяц · '+stats.minutes+' мин всего · Занятий: '+stats.count));
    if (hobby.goal) card.append(el('p','Цель · '+hobby.goal));
    if (hobby.target > 0) {
      const progress = el('progress');
      progress.max=hobby.target;
      progress.value=Math.min(stats.month,hobby.target);
      progress.setAttribute('aria-label','Цель на месяц');
      card.append(progress,el('small',stats.month+' из '+hobby.target+' мин'));
    }
    const habit = availableHabits().find(item => item.id === hobby.habitId);
    if (habit) card.append(el('p','Привычка · '+habit.name));
    for (const [label,key] of [['Заметки','note'],['Достижения','wins'],['Песни и произведения','songs'],['Упражнения','drills'],['Аккорды','chords']]) {
      if (!hobby[key]?.trim()) continue;
      const details = el('details');
      details.append(el('summary',label),el('p',hobby[key]));
      card.append(details);
    }
    const journal = el('details');
    journal.append(el('summary','Журнал занятий · '+items.length));
    for (const entry of [...items].reverse().sort((a,b) => b.date.localeCompare(a.date))) {
      const row = el('div');
      row.className='row';
      row.append(el('p',[entry.date,entry.minutes+' мин',entry.note].filter(Boolean).join(' · ')));
      row.append(btn('Изменить занятие',() => practiceEditor(hobby,entry)));
      journal.append(row);
    }
    card.append(journal,btn('Записать занятие',() => practiceEditor(hobby)),btn('Редактировать хобби',() => hobbyEditor(hobby)));
    page.append(card);
  }
}
