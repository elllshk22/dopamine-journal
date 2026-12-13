(function (root) {
  'use strict';
  const frequencies = {weekly:'Каждую неделю',monthly:'Каждый месяц',quarterly:'Раз в квартал',yearly:'Раз в год'};
  const monthSteps = {monthly:1,quarterly:3,yearly:12};
  const dayMs = 86400000;

  function cents(value) {
    const minor = Math.round(Number(value)*100);
    return Number.isSafeInteger(minor) ? minor : 0;
  }

  function rows(data) {
    return [['expense',data.expenses || []],['income',data.incomes || []]]
      .flatMap(([kind,items]) => items.map(item => ({kind,item})));
  }

  function select(data, filters = {}) {
    const query = String(filters.query || '').trim().toLocaleLowerCase('ru');
    return rows(data).filter(({kind,item}) => {
      if (filters.kind && filters.kind !== kind) return false;
      if (filters.month && !String(item.date || '').startsWith(filters.month+'-')) return false;
      if (filters.category && (item.category || 'Без категории') !== filters.category) return false;
      return !query || [item.name,item.category,item.subcategory,item.note].join(' ').toLocaleLowerCase('ru').includes(query);
    }).sort((a,b) => String(b.item.date || '').localeCompare(String(a.item.date || '')));
  }

  function summarize(selected) {
    const totals = {income:0,expense:0,byCategory:new Map()};
    for (const {kind,item} of selected) {
      const value = cents(item.amount);
      totals[kind] += value;
      if (kind === 'expense') {
        const name = item.category || 'Без категории';
        totals.byCategory.set(name,(totals.byCategory.get(name) || 0)+value);
      }
    }
    return totals;
  }

  function dateStamp(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const stamp = Date.parse(value+'T00:00:00Z');
    return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0,10) === value ? stamp : NaN;
  }

  function nextDue(value,frequency,originalDay) {
    const stamp = dateStamp(value);
    if (!Number.isFinite(stamp)) return '';
    const format = number => new Date(number).toISOString().slice(0,10);
    if (frequency === 'weekly') return format(stamp+7*dayMs);
    const date = new Date(stamp);
    const year = date.getUTCFullYear(), month = date.getUTCMonth()+(monthSteps[frequency] || 1);
    const last = new Date(Date.UTC(year,month+1,0)).getUTCDate();
    return format(Date.UTC(year,month,Math.min(last,originalDay || date.getUTCDate())));
  }

  function projection(items) {
    const annualPeriods = {weekly:52,monthly:12,quarterly:4,yearly:1};
    const year = items.reduce((sum,item) => {
      if (item.status === 'paused' || item.status === 'cancelled') return sum;
      return sum+cents(item.amount)*(annualPeriods[item.frequency] || 12);
    },0);
    return {year,month:Math.round(year/12)};
  }

  function record(data,payment,due,date,id) {
    if (!payment.id || payment.due !== due || payment.status === 'paused' || payment.status === 'cancelled' ||
        !Number.isFinite(dateStamp(due)) || !Number.isFinite(dateStamp(date)) || cents(payment.amount) <= 0 ||
        payment.lastRecorded === due || data.expenses.some(item => item.paymentId === payment.id && item.scheduledFor === due)) return null;
    const expense = {id,name:payment.name,amount:cents(payment.amount)/100,date,category:payment.category || 'Без категории',
      subcategory:payment.subcategory || '',note:payment.note || '',paymentId:payment.id,scheduledFor:due};
    payment.anchorDay ||= Number(due.slice(-2));
    payment.due=nextDue(due,payment.frequency,payment.anchorDay);
    payment.lastRecorded=due;
    data.expenses.push(expense);
    return expense;
  }

  function csv(selected) {
    const protect = text => {
      const value = String(text ?? '');
      return /^[\s]*[=+@-]/.test(value) || /^[\t\r\n]/.test(value) ? "'"+value : value;
    };
    const encode = value => '"'+String(value ?? '').replaceAll('"','""')+'"';
    const output = [['Дата','Тип','Название','Категория','Подкатегория','Сумма, ₽','Комментарий']];
    for (const {kind,item} of selected) output.push([
      protect(item.date),kind === 'income' ? 'Доход' : 'Расход',
      protect(item.name),protect(item.category || 'Без категории'),protect(item.subcategory),
      (cents(item.amount)/100).toFixed(2).replace('.',','),protect(item.note)
    ]);
    return '\uFEFF'+output.map(row => row.map(encode).join(';')).join('\r\n');
  }

  const api = {cents,rows,select,summarize,dateStamp,nextDue,projection,record,csv,frequencies};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JournalFinance = api;
})(globalThis);
