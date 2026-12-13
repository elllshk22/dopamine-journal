const financeView = {month:'',kind:'',category:'',query:''};
const financeDefaults = {expense:['Продукты','Дом','Транспорт','Здоровье','Досуг','Подписки'],income:['Зарплата','Премия','Подарок','Возврат']};

function financeCategories(kind) {
  const values = JournalFinance.rows(s).filter(row => !kind || row.kind === kind).map(row => row.item.category || 'Без категории');
  const defaults = kind ? financeDefaults[kind] : [...financeDefaults.expense,...financeDefaults.income];
  return [...new Set([...defaults,...values,'Без категории'])].sort((a,b) => a.localeCompare(b,'ru'));
}

function financeNumber(amount) { return money(amount/100); }

function inputMoney(form,label,value) {
  const input = field(form,label,'number',value);
  input.step='0.01';
  input.min='0.01';
  input.max='9999999999.99';
  return input;
}

function categoryFields(form,kind,data) {
  const category = field(form,'Категория','text',data.category);
  const suggestions = el('datalist');
  suggestions.id='finance-categories-'+crypto.randomUUID();
  category.setAttribute('list',suggestions.id);
  for (const item of financeCategories(kind)) suggestions.append(new Option(item,item));
  form.append(suggestions);
  const subcategory = field(form,'Подкатегория','text',data.subcategory);
  return () => ({category:category.value.trim(),subcategory:subcategory.value.trim()});
}

function financeEditor(kind,existing) {
  const income = kind === 'income';
  editor(existing ? 'Редактировать операцию' : income ? 'Добавить доход' : 'Добавить расход',(form,close) => {
    const item = existing || {};
    const name = field(form,'Название','text',item.name);
    name.required=true;
    const amount = inputMoney(form,'Сумма, ₽',item.amount);
    amount.required=true;
    const date = field(form,'Дата','date',item.date || iso(new Date()));
    date.required=true;
    date.max=iso(new Date());
    const category = categoryFields(form,kind,item);
    const note = textEntry(form,'Комментарий',item.note);
    submit(form,'Сохранить',() => {
      if (!name.value.trim()) throw new Error('Введи название операции.');
      if (!Number.isFinite(JournalFinance.dateStamp(date.value)) || date.value > iso(new Date())) throw new Error('Укажи сегодняшнюю или прошедшую дату.');
      const cents = JournalFinance.cents(amount.value);
      if (cents <= 0) throw new Error('Укажи положительную сумму.');
      Object.assign(item,{id:identity(item),name:name.value.trim(),amount:cents/100,date:date.value,...category(),note:note.value.trim()});
      if (!existing) (s[income ? 'incomes' : 'expenses'] ??= []).push(item);
      financeView.month=date.value.slice(0,7);
      save();
      close();
      render();
    });
  });
}

function monthShift(key,offset) {
  const [year,month] = key.split('-').map(Number);
  return iso(new Date(year,month-1+offset,1,12)).slice(0,7);
}

function budgetEditor(month) {
  editor('Бюджет на '+month,(form,close) => {
    const total = inputMoney(form,'Общий бюджет, ₽',s.budgets?.[month]);
    total.min='0';
    const limits = {...s.financeLimits?.[month]};
    const categories = [...new Set([...financeCategories('expense'),...Object.keys(limits)])];
    const fields = categories.map(name => {
      const input = inputMoney(form,name+' · лимит, ₽',limits[name]);
      input.min='0';
      return {name,input};
    });
    submit(form,'Сохранить',() => {
      const budgets=s.budgets ??= {};
      if (total.value === '') delete budgets[month];
      else budgets[month]=JournalFinance.cents(total.value)/100;
      (s.financeLimits ??= {})[month]=Object.fromEntries(fields.filter(({input})=>input.value!=='').map(({name,input})=>[name,JournalFinance.cents(input.value)/100]));
      save();
      close();
      render();
    });
  });
}

function downloadFinance(selected) {
  const file = new Blob([JournalFinance.csv(selected)],{type:'text/csv;charset=utf-8'});
  const url = URL.createObjectURL(file);
  const link = el('a');
  link.href=url;
  link.download='finance-'+iso(new Date())+'.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),2000);
}

function financeOverview(month) {
  const panel = section('Бюджет и сравнение месяцев');
  const thisMonth = JournalFinance.summarize(JournalFinance.select(s,{month}));
  const lastMonth = JournalFinance.summarize(JournalFinance.select(s,{month:monthShift(month,-1)}));
  const grid = el('div');
  grid.className='home-indicators';
  for (const [label,current,previous] of [['Доходы',thisMonth.income,lastMonth.income],
    ['Расходы',thisMonth.expense,lastMonth.expense],['Разница',thisMonth.income-thisMonth.expense,lastMonth.income-lastMonth.expense]]) {
    const cell = el('div');
    cell.append(el('small',label),el('strong',financeNumber(current)),el('small','Прошлый месяц · '+financeNumber(previous)));
    grid.append(cell);
  }
  panel.append(grid,btn('Настроить бюджет',() => budgetEditor(month)));
  if (s.budgets?.[month] != null) {
    const limit = JournalFinance.cents(s.budgets[month]);
    panel.append(el('p','Бюджет · '+financeNumber(thisMonth.expense)+' из '+financeNumber(limit)));
    if (thisMonth.expense > limit) panel.append(el('p','Превышение · '+financeNumber(thisMonth.expense-limit)));
  }
  const limits = s.financeLimits?.[month] || {};
  for (const name of new Set([...Object.keys(limits),...thisMonth.byCategory.keys()])) {
    const spent = thisMonth.byCategory.get(name) || 0, cap = limits[name];
    const row = el('div');
    row.className='tile';
    row.append(el('p',name+' · '+financeNumber(spent)+(cap != null ? ' из '+money(cap) : '')));
    if (cap != null) {
      const limit = JournalFinance.cents(cap);
      const chart = el('progress');
      chart.max=Math.max(1,limit);
      chart.value=Math.min(spent,chart.max);
      chart.setAttribute('aria-label','Лимит · '+name);
      row.append(chart);
      if (spent > limit) row.append(el('small','Превышение · '+financeNumber(spent-limit)));
    }
    panel.append(row);
  }
  const charts = section('Доходы и расходы · 6 месяцев');
  const values = Array.from({length:6},(_,index) => {
    const monthKey = monthShift(month,index-5);
    return {month:monthKey,...JournalFinance.summarize(JournalFinance.select(s,{month:monthKey}))};
  });
  const max = Math.max(1,...values.flatMap(item => [item.income,item.expense]));
  for (const item of values) {
    const row = el('div');
    row.className='finance-chart';
    row.append(el('strong',item.month));
    for (const [name,label] of [['income','Доходы'],['expense','Расходы']]) {
      const bar = el('div');
      bar.className='finance-bar '+name;
      bar.style.width=100*item[name]/max+'%';
      const cell = el('div');
      cell.append(el('small',label+' · '+financeNumber(item[name])),bar);
      row.append(cell);
    }
    charts.append(row);
  }
}

function renderFinance() {
  const page = section('Личные финансы');
  page.append(el('p','Здесь учитываются реальные деньги. Копилка наград ведётся отдельно.'));
  const toolbar = el('div');
  toolbar.className='row';
  toolbar.append(btn('Добавить расход',() => financeEditor('expense')),btn('Добавить доход',() => financeEditor('income')),
    btn('Регулярные платежи',() => go('Регулярные платежи')),btn('Подписки',() => go('Подписки')));
  page.append(toolbar);
  const filters = el('div');
  filters.className='food-fields';
  if (!financeView.month) financeView.month=iso(new Date()).slice(0,7);
  const month = field(filters,'Месяц','month',financeView.month);
  const kind = choose(filters,'Тип',[['','Все операции'],['expense','Расходы'],['income','Доходы']],financeView.kind);
  const category = choose(filters,'Категория',[['','Все категории'],...financeCategories().map(value => [value,value])],financeView.category);
  const query = field(filters,'Поиск операций','search',financeView.query);
  page.append(filters);
  const history = el('div');
  history.append(el('h3','Операции'));
  const current = el('div');
  history.append(current);
  page.append(history);
  financeOverview(financeView.month);
  function show() {
    Object.assign(financeView,{kind:kind.value,category:category.value,query:query.value});
    const selected = JournalFinance.select(s,financeView);
    current.replaceChildren(btn('Экспорт отфильтрованных в CSV',() => downloadFinance(selected)),
      btn('Экспорт всех в CSV',() => downloadFinance(JournalFinance.select(s))));
    for (const {kind,item} of selected) {
      const card = el('article');
      card.className='tile finance-operation';
      card.append(el('h4',item.name),el('p',[item.date,item.category || 'Без категории',item.subcategory].filter(Boolean).join(' · ')),
        el('strong',(kind === 'income' ? '+' : '−')+money(Number(item.amount))));
      if (item.note) card.append(el('p',item.note));
      card.append(btn('Изменить',() => financeEditor(kind,item)),btn('Удалить',() => {
        if (!confirm('Удалить операцию из учёта?')) return;
        const list = kind === 'income' ? s.incomes : s.expenses;
        list.splice(list.indexOf(item),1);
        save();
        render();
      }));
      current.append(card);
    }
    if (!selected.length) current.append(el('p','Операций по этим условиям пока нет.'));
  }
  month.onchange=() => { financeView.month=month.value || iso(new Date()).slice(0,7); render(); };
  kind.onchange=category.onchange=query.oninput=show;
  show();
}
