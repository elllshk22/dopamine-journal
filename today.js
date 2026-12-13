const homeCards = {
  plan:'План дня',
  habits:'Привычки',
  mood:'Настроение',
  upcoming:'Ближайшее',
  reflection:'Вечерняя запись'
};
const homeMoods = [['🥰','Радостно'],['😊','Хорошо'],['😐','Спокойно'],['😔','Грустно'],['😴','Устала']];

function homeOrder() {
  const keys = Object.keys(homeCards);
  const preference = Array.isArray(s.home?.order) ? s.home.order.filter(key => keys.includes(key)) : [];
  return [...new Set([...preference,...keys])];
}

function openDay(day = new Date()) {
  date = day;
  go('День');
}

function openReflection(day) {
  const key = iso(day);
  editor('Вечерняя запись', (form, close) => {
    const current = s.days[key] || {};
    const values = {};
    for (const [name,label] of [['joy','Радость дня'],['proud','Чем я горжусь'],['hard','Что было трудно'],['tomorrow','Что хочу завтра']]) {
      const row = el('label',label);
      const input = el('textarea');
      input.value = current[name] || '';
      values[name] = input;
      row.append(input);
      form.append(row);
    }
    submit(form,'Сохранить',() => {
      const entry = s.days[key] ??= {};
      for (const [name,input] of Object.entries(values)) entry[name] = input.value;
      save();
      close();
      render();
    });
  });
}

function quickAdd(day) {
  editor('Новая задача', (form, close) => {
    const title = field(form,'Название','text');
    title.required = true;
    const time = field(form,'Время','time');
    const reward = field(form,'Награда, ₽','number',0);
    reward.min = '0';
    const category = selectCategory();
    const label = el('label','Сфера');
    label.append(category);
    form.append(label);
    submit(form,'Добавить',() => {
      if (!title.value.trim()) throw new Error('Введи название задачи.');
      tasks(day).push({name:title.value.trim(),time:time.value,reward:Number(reward.value),category:category.value,done:false});
      save();
      close();
      render();
    });
  });
}

function homeTask(item) {
  const label = el('label');
  label.className = 'home-task';
  const check = el('input');
  check.type = 'checkbox';
  check.checked = !!item.done;
  check.onchange = () => setTaskDone(item,check.checked);
  label.append(check, el('span',item.time ? item.time+' · '+taskName(item) : taskName(item)));
  return label;
}

function renderToday() {
  const today = new Date();
  const key = iso(today);
  const todayStats = stats(key);
  const hero = section('Привет, Эля');
  hero.className = 'home-hero';
  hero.append(el('p', today.toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'})));
  const indicators = el('div');
  indicators.className = 'home-indicators';
  for (const [label,value] of [['Копилка',money(total())],['Награды за день',money(todayStats.money)],['Задачи',todayStats.done+' из '+todayStats.ts.length]]) {
    const cell = el('div');
    cell.append(el('small',label),el('strong',value));
    indicators.append(cell);
  }
  hero.append(indicators,btn('Добавить задачу',() => quickAdd(today)));
  const last = s.lastBackup;
  if (s.backupReminder !== 0 && (!last || last < iso(add(today,-(s.backupReminder || 7))))) {
    const reminder = section('Резервная копия');
    reminder.append(el('p',last ? 'Последняя копия сохранена '+last+'.' : 'Копия дневника ещё не сохранена.'),btn('Открыть настройки',() => go('Настройки')));
  }
  for (const card of homeOrder()) {
    if (s.home?.hidden?.includes(card)) continue;
    const panel = section(homeCards[card]);
    if (card === 'plan') {
      const progress = el('progress');
      progress.max = Math.max(1,todayStats.ts.length);
      progress.value = todayStats.done;
      progress.setAttribute('aria-label','Выполнено задач');
      panel.append(progress);
      const next = todayStats.ts.filter(item => !item.done && !item.skipped).sort((a,b) => (a.time || '99').localeCompare(b.time || '99'));
      for (const item of next.slice(0,5)) panel.append(homeTask(item));
      if (!next.length) panel.append(el('p','На сегодня открытых задач нет.'));
      panel.append(btn('Открыть день',() => openDay(today)));
    }
    if (card === 'habits') {
      const items = todayStats.ts.filter(item => item.template || Number.isInteger(item.i));
      for (const item of items) panel.append(homeTask(item));
      if (!items.length) panel.append(el('p','На сегодня привычек по расписанию нет.'));
    }
    if (card === 'mood') {
      const row = el('div');
      row.className = 'home-moods';
      for (const [emoji,label] of homeMoods) {
        const button = btn(emoji,() => {
          (s.days[key] ??= {}).mood = emoji;
          save();
          render();
        });
        button.setAttribute('aria-label',label);
        button.setAttribute('aria-pressed',String(todayStats.d.mood === emoji));
        if (todayStats.d.mood === emoji) button.classList.add('active');
        row.append(button);
      }
      panel.append(row);
    }
    if (card === 'upcoming') {
      const planned = Object.entries(s.tasks).filter(([day]) => day > key).sort(([a],[b]) => a.localeCompare(b))
        .flatMap(([day,items]) => items.filter(item => !item.done && !item.skipped && !item.automatic).map(item => [day,taskName(item)]));
      const goals = (s.goals || []).filter(goal => !goal.done).slice(0,3);
      for (const [day,name] of planned.slice(0,3)) panel.append(btn(day+' · '+name,() => openDay(new Date(day+'T12:00:00'))));
      for (const goal of goals) panel.append(btn(goal.name,() => go('Цели')));
      if (!planned.length && !goals.length) panel.append(el('p','Ближайших задач и целей пока нет.'));
    }
    if (card === 'reflection') {
      if (todayStats.d.joy) panel.append(el('p',todayStats.d.joy));
      panel.append(btn('Открыть запись',() => openReflection(today)));
    }
  }
  hero.append(btn('Настроить карточки',() => go('Настройки')));
}

function homeSettings() {
  const card = section('Главный экран');
  const order = homeOrder();
  const settings = s.home ??= {};
  for (const [index,key] of order.entries()) {
    const row = el('div');
    row.className = 'row';
    const label = el('label',homeCards[key]);
    const toggle = el('input');
    toggle.type = 'checkbox';
    toggle.checked = !settings.hidden?.includes(key);
    toggle.onchange = () => {
      const hidden = new Set(settings.hidden);
      if (toggle.checked) hidden.delete(key);
      else hidden.add(key);
      settings.hidden = [...hidden];
      save();
    };
    label.prepend(toggle);
    row.append(label);
    for (const [direction,offset] of [['Выше',-1],['Ниже',1]]) {
      const target = index + offset;
      const button = btn(direction,() => {
        [order[index],order[target]] = [order[target],order[index]];
        settings.order = order;
        save();
        render();
      });
      button.disabled = target < 0 || target >= order.length;
      button.setAttribute('aria-label',homeCards[key]+' · '+direction);
      row.append(button);
    }
    card.append(row);
  }
  const reminder = section('Напоминание о резервной копии');
  const select = el('select');
  select.setAttribute('aria-label','Частота напоминания');
  for (const [days,label] of [[0,'Выключено'],[3,'Через 3 дня'],[7,'Через неделю'],[30,'Через месяц']]) select.append(new Option(label,days));
  select.value = String(s.backupReminder ?? 7);
  select.onchange = () => {
    s.backupReminder = Number(select.value);
    save();
  };
  reminder.append(select);
}
