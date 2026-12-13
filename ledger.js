(function (root) {
  'use strict';
  const labels = {
    reward:'Награда за задачу', purchase:'Покупка', reversal:'Отмена операции',
    correction:'Корректировка', deposit:'Пополнение', withdrawal:'Ручное списание',
    bonus:'Бонус', penalty:'Штраф'
  };

  function cents(value) {
    const result = Math.round(Number(value) * 100);
    return Number.isSafeInteger(result) ? result : 0;
  }

  function reconcile(data, today, taskName) {
    const historical = !data.ledger;
    const ledger = data.ledger ??= {entries:[], links:{}, next:0};
    const desired = new Map();
    const seen = new Set();

    function track(item, kind, amount, description, date) {
      let id = item.ledgerId;
      if (typeof id !== 'string' || !/^record-\d+$/.test(id) || seen.has(id)) id = item.ledgerId = 'record-' + (++ledger.next);
      seen.add(id);
      if (amount) desired.set(id, {kind, amount, description:description || (kind === 'purchase' ? 'Покупка' : 'Задача'), date:historical && date ? date : today});
    }

    for (const [date, tasks] of Object.entries(data.tasks)) {
      for (const task of tasks) track(task, 'reward', task.done ? cents(task.earned) : 0, taskName(task), date);
    }
    for (const wish of data.wishes) track(wish, 'purchase', wish.bought ? -cents(wish.paid) : 0, wish.name, wish.bought);

    for (const id of new Set([...Object.keys(ledger.links), ...desired.keys()])) {
      const current = desired.get(id);
      const previous = ledger.links[id];
      const difference = (current?.amount ?? 0) - (previous?.amount ?? 0);
      if (!difference) continue;
      ledger.entries.push({
        id:'operation-' + (++ledger.next),
        date:current?.date ?? today,
        kind:current ? (previous ? 'correction' : current.kind) : 'reversal',
        source:current?.kind ?? previous.kind,
        amount:difference,
        description:current?.description ?? previous.description,
        recordId:id
      });
      if (current) ledger.links[id] = current;
      else delete ledger.links[id];
    }
    let available = Math.max(0, balance(data));
    for (const wish of data.wishes) {
      const reserved = wish.bought || wish.archived ? 0 : Math.max(0, Math.min(cents(wish.allocated), cents(wish.price), available));
      wish.allocated = reserved / 100;
      available -= reserved;
    }
  }

  function balance(data) {
    return data.ledger.entries.reduce((sum, entry) => sum + entry.amount, 0);
  }

  function allocate(data, wish, value) {
    const amount = cents(value);
    const reservedElsewhere = data.wishes.filter(item => item !== wish).reduce((sum, item) => sum + cents(item.allocated), 0);
    if (!Number.isFinite(Number(value)) || Number(value) < 0 || amount > cents(wish.price) ||
        amount > Math.max(0, balance(data) - reservedElsewhere)) {
      throw new Error('Сумма должна быть в пределах стоимости и свободного остатка копилки.');
    }
    wish.allocated = amount / 100;
  }

  function add(data, kind, value, description, date) {
    const amount = cents(value);
    if (!['deposit','withdrawal','bonus','correction','penalty'].includes(kind) || !amount ||
        (kind !== 'correction' && amount < 0) || !description.trim()) throw new Error('Заполни назначение и укажи допустимую сумму.');
    const ledger = data.ledger;
    ledger.entries.push({
      id:'operation-' + (++ledger.next), date, kind,
      amount:['withdrawal','penalty'].includes(kind) ? -amount : amount,
      description:description.trim(), recordId:null
    });
  }

  const api = {labels, cents, reconcile, balance, allocate, add};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JournalLedger = api;
})(globalThis);
