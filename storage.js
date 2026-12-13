/* Validation and transactional replacement for legacy local backups. */
(function (root) {
  'use strict';
  function isObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
  function validate(data) {
    if (!isObject(data) || !isObject(data.days) || !isObject(data.tasks) ||
        !Array.isArray(data.wishes) || !Array.isArray(data.rates) || !Array.isArray(data.expenses)) {
      throw new Error('В файле отсутствуют основные разделы дневника.');
    }
    for (const [date, tasks] of Object.entries(data.tasks)) {
      if (!Array.isArray(tasks) || tasks.some(t => !isObject(t))) throw new Error('Некорректный список задач: ' + date);
    }
    for (const [date, day] of Object.entries(data.days)) {
      if (!isObject(day)) throw new Error('Некорректная запись дня: ' + date);
    }
    if (data.wishes.some(x => !isObject(x)) || data.expenses.some(x => !isObject(x))) throw new Error('Некорректные данные покупок или расходов.');
    return data;
  }
  function parse(raw) { return validate(JSON.parse(raw)); }
  function replace(storage, key, data) {
    validate(data);
    const raw = JSON.stringify(data);
    // setItem either succeeds or leaves the existing value unchanged on quota errors.
    storage.setItem(key, raw);
    return data;
  }
  const api = {validate, parse, replace};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JournalStorage = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
