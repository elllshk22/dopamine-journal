(function (root) {
  'use strict';
  const schema = 2;

  function pack(data) {
    const photos = new Map();
    function visit(value, path) {
      if (typeof value === 'string' && /^data:image\/[\w.+-]+;base64,/i.test(value)) {
        const id = JSON.stringify(path);
        photos.set(id, value);
        return null;
      }
      if (Array.isArray(value)) return value.map((item, index) => visit(item, [...path, index]));
      if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, visit(item, [...path, key])]));
      }
      return value;
    }
    const state = visit(data, []);
    return {state, photos};
  }

  function unpack(record, photos) {
    if (record.schema !== schema) throw new Error('Версия данных не поддерживается.');
    for (const id of record.photos) {
      if (!photos.has(id)) throw new Error('Не удалось прочитать фотографию.');
      const path = JSON.parse(id);
      let target = record.state;
      for (const key of path.slice(0, -1)) {
        if (!Object.hasOwn(target, key)) throw new Error('Повреждена ссылка на фотографию.');
        target = target[key];
      }
      const key = path.at(-1);
      if (!Object.hasOwn(target, key) || target[key] !== null) throw new Error('Повреждена ссылка на фотографию.');
      target[key] = photos.get(id);
    }
    return root.JournalStorage.validate(record.state);
  }

  function parseBackup(text) {
    const backup = JSON.parse(text);
    if (backup?.format !== 'dopamine-journal') return root.JournalStorage.validate(backup);
    if (backup.version !== schema) throw new Error('Версия резервной копии не поддерживается.');
    return root.JournalStorage.validate(backup.data);
  }

  function backup(data) {
    return JSON.stringify({format:'dopamine-journal', version:schema, data});
  }

  function open(factory) {
    return new Promise((resolve, reject) => {
      const request = factory.open('dopamine-journal', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('journal');
        request.result.createObjectStore('photos');
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Закрой другие вкладки дневника и обнови страницу.'));
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        resolve(database);
      };
    });
  }

  async function connect(factory, readLegacy) {
    const db = await open(factory);
    let revision = 0;
    let photoCache = new Map();

    function read() {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(['journal', 'photos'], 'readonly');
        const record = transaction.objectStore('journal').get('current');
        const photos = new Map();
        record.onsuccess = () => {
          for (const id of record.result?.photos ?? []) {
            const image = transaction.objectStore('photos').get(id);
            image.onsuccess = () => { if (typeof image.result === 'string') photos.set(id, image.result); };
          }
        };
        transaction.onabort = () => reject(transaction.error);
        transaction.oncomplete = () => {
          try {
            if (!record.result) return resolve(null);
            const data = unpack(record.result, photos);
            revision = record.result.revision;
            photoCache = photos;
            resolve(data);
          } catch (error) { reject(error); }
        };
      });
    }

    function write(data) {
      const {state, photos} = pack(root.JournalStorage.validate(data));
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(['journal', 'photos'], 'readwrite');
        const journal = transaction.objectStore('journal');
        const images = transaction.objectStore('photos');
        const current = journal.get('current');
        let conflict;
        current.onsuccess = () => {
          if ((current.result?.revision ?? 0) !== revision) {
            conflict = new Error('Дневник изменён в другой вкладке. Сохрани копию текущих записей и обнови страницу.');
            transaction.abort();
            return;
          }
          for (const id of photoCache.keys()) if (!photos.has(id)) images.delete(id);
          for (const [id, image] of photos) if (photoCache.get(id) !== image) images.put(image, id);
          journal.put({schema, revision:revision + 1, state, photos:[...photos.keys()]}, 'current');
        };
        transaction.onabort = () => reject(conflict || transaction.error || new Error('Запись прервана.'));
        transaction.oncomplete = () => {
          revision++;
          photoCache = photos;
          resolve();
        };
      });
    }

    let data = await read();
    if (data === null) {
      data = readLegacy();
      await write(data);
      data = await read();
    }
    return {data, write};
  }

  const api = {pack, unpack, parseBackup, backup, connect};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JournalDB = api;
})(globalThis);
