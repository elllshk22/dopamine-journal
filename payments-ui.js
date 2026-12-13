const paymentStatuses = [['active','Активно'],['paused','На паузе'],['cancelled','Отменено']];

function paymentEditor(collection,payment) {
  const subscription = collection === 'subscriptions';
  editor(payment ? 'Редактировать платёж' : subscription ? 'Добавить подписку' : 'Добавить регулярный платёж',(form,close) => {
    const item = payment || {};
    const name = field(form,'Название','text',item.name);
    name.required=true;
    const amount = inputMoney(form,'Сумма за списание, ₽',item.amount);
    amount.required=true;
    const frequency = choose(form,'Периодичность',Object.entries(JournalFinance.frequencies),item.frequency || 'monthly');
    const due = field(form,'Следующее списание','date',item.due);
    const status = choose(form,'Статус',paymentStatuses,item.status || 'active');
    const category = categoryFields(form,'expense',{...item,category:item.category || (subscription ? 'Подписки' : '')});
    const note = textEntry(form,'Комментарий',item.note);
    submit(form,'Сохранить',() => {
      if (!name.value.trim()) throw new Error('Введи название.');
      const cents = JournalFinance.cents(amount.value);
      if (cents <= 0) throw new Error('Укажи положительную сумму.');
      if (due.value && !Number.isFinite(JournalFinance.dateStamp(due.value))) throw new Error('Укажи корректную дату.');
      const changedDate = item.due !== due.value;
      Object.assign(item,{id:identity(item),name:name.value.trim(),amount:cents/100,frequency:frequency.value,
        due:due.value,status:status.value,...category(),note:note.value.trim()});
      if (changedDate || !item.anchorDay) item.anchorDay=Number(due.value.slice(-2)) || undefined;
      if (!payment) (s[collection] ??= []).push(item);
      save();
      close();
      render();
    });
  });
}

function recordPayment(payment) {
  const original = payment.due;
  editor('Записать фактическое списание',(form,close) => {
    form.append(el('p',payment.name+' · '+money(Number(payment.amount))),el('p','Запланировано на '+original+'.'));
    const date = field(form,'Дата фактической оплаты','date',iso(new Date()));
    date.required=true;
    date.max=iso(new Date());
    submit(form,'Записать расход',() => {
      if (date.value > iso(new Date())) throw new Error('Фактическая оплата не может быть в будущем.');
      identity(payment);
      const expense = JournalFinance.record(s,payment,original,date.value,crypto.randomUUID());
      if (!expense) throw new Error('Платёж уже учтён или дата списания изменилась.');
      save();
      close();
      render();
    });
  });
}

function renderPayments(collection) {
  const subscription = collection === 'subscriptions';
  const page = section(subscription ? 'Подписки' : 'Регулярные платежи');
  const items = s[collection] || [];
  const projection = JournalFinance.projection(items);
  const controls = el('div');
  controls.className='row';
  controls.append(btn(subscription ? 'Добавить подписку' : 'Добавить платёж',() => paymentEditor(collection)),btn('Личные финансы',() => go('Финансы')));
  page.append(el('p','Активные · '+financeNumber(projection.month)+' в среднем за месяц · '+financeNumber(projection.year)+' за год.'),
    el('small','Расход появляется в учёте после отметки о фактической оплате.'),controls);
  if (!items.length) page.append(el('p',subscription ? 'Подписок пока нет.' : 'Регулярных платежей пока нет.'));
  for (const payment of [...items].sort((a,b) => (a.due || '9999').localeCompare(b.due || '9999'))) {
    const card = el('article');
    card.className='tile finance-operation';
    const status = payment.status || 'active';
    card.append(el('h3',payment.name),el('p',[
      money(Number(payment.amount)),JournalFinance.frequencies[payment.frequency || 'monthly'],
      paymentStatuses.find(([id]) => id === status)?.[1]
    ].filter(Boolean).join(' · ')));
    card.append(el('p',payment.due ? 'Следующее списание · '+payment.due : 'Дата списания не задана'));
    if (payment.note) card.append(el('p',payment.note));
    if (payment.due && status === 'active') card.append(btn('Записать оплату',() => recordPayment(payment)));
    card.append(btn('Редактировать',() => paymentEditor(collection,payment)),btn('Удалить',() => {
      if (!confirm('Удалить платёж из расписания? Записанные расходы останутся в истории.')) return;
      items.splice(items.indexOf(payment),1);
      save();
      render();
    }));
    page.append(card);
  }
}
