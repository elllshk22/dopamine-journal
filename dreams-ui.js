function money(value) {
  return Number(value).toLocaleString('ru-RU', {maximumFractionDigits:2}) + ' ₽';
}

function field(form, label, type, value = '') {
  const wrapper = el('label', label);
  const input = el('input');
  input.type = type;
  input.value = value;
  if (type === 'number') input.step = '0.01';
  wrapper.append(input);
  form.append(wrapper);
  return input;
}

function submit(form, label, action) {
  const message = el('p');
  message.setAttribute('role','status');
  const button = el('button', label);
  button.type = 'submit';
  form.append(button, message);
  form.onsubmit = async event => {
    event.preventDefault();
    button.disabled = true;
    try {
      await action();
    } catch (error) {
      message.textContent = error.message;
    } finally { button.disabled = false; }
  };
}

function editor(title, setup) {
  const dialog = el('dialog');
  const form = el('form');
  const close = btn('Закрыть', () => dialog.close());
  close.type = 'button';
  dialog.append(el('h2', title), form, close);
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  setup(form, () => dialog.close());
  dialog.showModal();
}

function renderLedger() {
  const page = section('Копилка');
  page.append(el('p','Баланс · ' + money(total())), btn('Добавить операцию', () => editor('Операция', (form, close) => {
    const type = el('select');
    for (const kind of ['deposit','bonus','withdrawal','correction', ...(s.penaltiesEnabled ? ['penalty'] : [])]) {
      type.append(new Option(JournalLedger.labels[kind], kind));
    }
    const label = el('label','Тип операции');
    label.append(type);
    form.append(label);
    const description = field(form,'Назначение','text');
    const amount = field(form,'Сумма, ₽','number');
    const date = field(form,'Дата','date',iso(new Date()));
    for (const input of [description, amount, date]) input.required = true;
    submit(form,'Сохранить', () => {
      JournalLedger.add(s,type.value,amount.value,description.value,date.value);
      save();
      close();
      render();
    });
  })));
  const day = iso(new Date());
  const week = iso(add(new Date(), -(new Date().getDay()+6)%7));
  for (const [label, start] of [['Сегодня',day],['Неделя',week],['Месяц',day.slice(0,7)+'-01'],['Год',day.slice(0,4)+'-01-01']]) {
    const sum = s.ledger.entries.filter(item => item.date >= start && item.date <= day && (item.source === 'reward' || item.kind === 'bonus'))
      .reduce((acc, item) => acc + item.amount, 0);
    page.append(el('p',label + ' · ' + money(sum/100)));
  }
  const penalty = el('label','Разрешить ручные штрафы');
  const check = el('input');
  check.type = 'checkbox';
  check.checked = !!s.penaltiesEnabled;
  check.onchange = () => { s.penaltiesEnabled = check.checked; save(); };
  penalty.prepend(check);
  page.append(penalty);
  const history = section('Операции');
  const filter = el('select');
  filter.setAttribute('aria-label','Тип операции');
  filter.append(new Option('Все операции',''));
  for (const [key,label] of Object.entries(JournalLedger.labels)) filter.append(new Option(label,key));
  const rows = el('div');
  history.append(filter, rows);
  function show() {
    rows.replaceChildren();
    const entries = [...s.ledger.entries].reverse().sort((a,b) => b.date.localeCompare(a.date)).filter(item => !filter.value || item.kind === filter.value);
    for (const item of entries) rows.append(el('p', item.date + ' · ' + JournalLedger.labels[item.kind] + ' · ' + item.description + ' · ' + money(item.amount/100)));
    if (!entries.length) rows.append(el('p','Операций пока нет.'));
  }
  filter.onchange = show;
  show();
}

function editWish(wish) {
  editor(wish ? 'Редактировать хотелку' : 'Новая хотелка', (form, close) => {
    const name = field(form,'Название','text',wish?.name);
    const price = field(form,'Стоимость, ₽','number',wish?.price);
    price.min = '0.01';
    name.required = price.required = true;
    const url = field(form,'Ссылка на товар','url',wish?.url);
    const priority = el('select');
    for (const label of ['Обычный','Высокий','Низкий']) priority.append(new Option(label));
    priority.value = wish?.priority || 'Обычный';
    const priorityLabel = el('label','Приоритет');
    priorityLabel.append(priority);
    form.append(priorityLabel);
    const date = field(form,'Целевая дата','date',wish?.target);
    const description = field(form,'Описание','text',wish?.description);
    const photo = field(form,'Фотография','file');
    photo.accept = 'image/*';
    submit(form,'Сохранить',async () => {
      if (!name.value.trim()) throw new Error('Укажи название.');
      if (url.value && !/^https?:\/\//i.test(url.value)) throw new Error('Введи ссылку, начинающуюся с http или https.');
      const pic = photo.files[0] ? await photoData(photo.files[0]) : wish?.pic;
      const item = wish || {};
      Object.assign(item,{name:name.value.trim(),price:Number(price.value),url:url.value,priority:priority.value,target:date.value,description:description.value,pic});
      if (!wish) s.wishes.push(item);
      save();
      close();
      render();
    });
  });
}

function renderWishes() {
  const page = section('Хотелки');
  const reserved = s.wishes.reduce((sum,wish) => sum + JournalLedger.cents(wish.allocated),0);
  page.append(el('p','Свободно · ' + money(Math.max(0,JournalLedger.balance(s)-reserved)/100)),btn('Добавить хотелку', () => editWish()));
  for (const [title, condition] of [
    ['В процессе', wish => !wish.bought && !wish.archived],
    ['Сбылись', wish => !!wish.bought],
    ['Архив', wish => wish.archived && !wish.bought]
  ]) {
    const items = s.wishes.filter(condition);
    if (!items.length) continue;
    const group = section(title);
    for (const wish of items) {
      const card = el('article');
      card.className = 'tile';
      if (wish.pic) {
        const image = el('img');
        image.src = wish.pic;
        image.alt = '';
        card.append(image);
      }
      card.append(el('h3',wish.name), el('p',money(wish.bought ? wish.paid : wish.price)));
      if (wish.description) card.append(el('p',wish.description));
      if (wish.target || wish.priority) card.append(el('small',[wish.target,wish.priority].filter(Boolean).join(' · ')));
      if (/^https?:\/\//i.test(wish.url || '')) {
        const link = el('a','Открыть товар');
        link.href = wish.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        card.append(el('p'));
        card.lastChild.append(link);
      }
      if (!wish.archived && !wish.bought) {
        const progress = el('progress');
        progress.max = wish.price;
        progress.value = wish.allocated || 0;
        progress.setAttribute('aria-label','Выделено из копилки');
        card.append(progress,el('p','Выделено · ' + money(progress.value)),btn('Выделить сумму', () => editor('Выделить сумму', (form, close) => {
          const amount = field(form,'Сумма, ₽','number',wish.allocated);
          amount.min = '0';
          amount.required = true;
          submit(form,'Сохранить',() => {
            JournalLedger.allocate(s,wish,amount.value);
            save();
            close();
            render();
          });
        })),btn('Купила',() => editor('Покупка', (form, close) => {
          const amount = field(form,'Фактическая цена, ₽','number',wish.price);
          amount.min = '0';
          amount.required = true;
          submit(form,'Списать из копилки',() => {
            const other = s.wishes.filter(item => item !== wish).reduce((sum,item) => sum + JournalLedger.cents(item.allocated),0);
            if (JournalLedger.cents(amount.value) > Math.max(0,JournalLedger.balance(s)-other)) throw new Error('В копилке недостаточно свободных средств для покупки.');
            wish.bought = iso(new Date());
            wish.paid = Number(amount.value);
            save();
            close();
            render();
          });
        })));
      }
      if (wish.bought) card.append(btn('Отменить покупку', () => {
        if (!confirm('Отменить покупку и вернуть деньги в копилку?')) return;
        wish.bought = null;
        save();
        render();
      }));
      card.append(btn('Изменить', () => editWish(wish)));
      if (!wish.bought) card.append(btn(wish.archived?'Вернуть из архива':'Архивировать', () => {
        wish.archived = !wish.archived;
        save();
        render();
      }),btn('Удалить', () => {
        if (!confirm('Удалить хотелку?')) return;
        s.wishes.splice(s.wishes.indexOf(wish),1);
        save();
        render();
      }));
      group.append(card);
    }
  }
}
