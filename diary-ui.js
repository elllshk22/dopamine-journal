const diaryQuestions = [
  ['joy','Что сегодня порадовало?'],['proud','Чем я горжусь?'],['hard','Что было трудно?'],
  ['gratitude','За что я благодарна?'],['tomorrow','Что хочу сделать завтра?'],['remember','Что хотелось бы запомнить?']
];
const memoryFilters = {query:'',after:'',before:'',favorite:false,hasPhoto:false};

function diaryPhotos(day) {
  const extra = Array.isArray(day.photos) ? day.photos : [];
  return [...(day.photo ? [{src:day.photo,caption:day.photoCaption || '',legacy:true}] : []),
    ...extra.map(item => typeof item === 'string' ? {src:item,caption:''} : item).filter(item => item?.src)];
}

function diaryFields(container, entry) {
  const mood = el('div');
  mood.className = 'home-moods';
  const options = [['','Без отметки'],...homeMoods.slice(0,4)];
  for (const [emoji,label] of options) {
    const button = btn(emoji || '—',() => {
      if (emoji) entry.mood = emoji;
      else delete entry.mood;
      for (const option of mood.children) option.setAttribute('aria-pressed',String(option.dataset.mood === (entry.mood || '')));
      save();
    });
    button.dataset.mood = emoji;
    button.setAttribute('aria-label',label);
    button.setAttribute('aria-pressed',String((entry.mood || '') === emoji));
    mood.append(button);
  }
  container.append(el('h3','Настроение'),mood);
  if (entry.mood === '😴') container.append(el('small','В старой записи отмечена усталость. Можно выбрать настроение отдельно.'));
  const measures = [['sleep','Качество сна'],['energy','Энергия'],['stress','Стресс'],['fatigue','Усталость'],['wellbeing','Самочувствие']];
  for (const [key,label] of measures) {
    const options = [['','Не указано'],...Array.from({length:5},(_,i) => [String(i+1),String(i+1)])];
    const select = choose(container,label,options,entry[key] ? String(entry[key]) : '');
    select.onchange = () => {
      if (select.value) entry[key] = Number(select.value);
      else delete entry[key];
      save();
    };
  }
  const hours = field(container,'Продолжительность сна, ч','number',entry.sleepHours ?? '');
  hours.min = '0';
  hours.max = '24';
  hours.step = '0.25';
  hours.onchange = () => {
    if (!hours.reportValidity()) return;
    if (hours.value === '') delete entry.sleepHours;
    else entry.sleepHours = Number(hours.value);
    save();
  };
  const emotions = field(container,'Эмоции','text',entry.emotions);
  emotions.oninput = () => { entry.emotions = emotions.value; save(); };
}

function diaryPromptSettings() {
  editor('Вопросы для дневника',(form,close) => {
    const saved = new Map((s.diaryQuestions || []).map(question => [question.id,question]));
    const all = [...diaryQuestions.map(([id,label]) => ({id,label,...saved.get(id)})),
      ...[...saved.values()].filter(question => !diaryQuestions.some(([id]) => id === question.id))];
    const rows = [];
    function addRow(question = {}) {
      const row = el('div');
      row.className = 'row';
      const text = field(row,'Вопрос','text',question.label);
      const enabled = el('input');
      enabled.type = 'checkbox';
      enabled.checked = question.enabled !== false;
      enabled.setAttribute('aria-label','Показывать вопрос');
      row.prepend(enabled);
      form.insertBefore(row, add);
      rows.push({id:question.id,text,enabled});
    }
    const add = btn('Добавить вопрос', () => addRow());
    add.type = 'button';
    form.append(add);
    for (const question of all) addRow(question);
    submit(form,'Сохранить',() => {
      s.diaryQuestions = rows.filter(row => row.text.value.trim()).map(row => ({
        id:row.id || 'question-'+crypto.randomUUID(),label:row.text.value.trim(),enabled:row.enabled.checked
      }));
      save();
      close();
      render();
    });
  });
}

function reflectionFields(container, entry) {
  const saved = new Map((s.diaryQuestions || []).map(question => [question.id,question]));
  const prompts = [...diaryQuestions.map(([id,label]) => ({id,label,...saved.get(id)})),
    ...[...saved.values()].filter(question => !diaryQuestions.some(([id]) => id === question.id))];
  for (const [id,label] of [['note','Свободные заметки'],...prompts.filter(question => question.enabled !== false).map(question => [question.id,question.label])]) {
    const wrapper = el('label',label);
    const input = el('textarea');
    const custom = id.startsWith('question-');
    input.value = (custom ? entry.answers?.[id] : entry[id]) || '';
    input.oninput = () => {
      if (custom) (entry.answers ??= {})[id] = input.value;
      else entry[id] = input.value;
      save();
    };
    wrapper.append(input);
    container.append(wrapper);
  }
}

function renderDiary(day = date) {
  const key = iso(day);
  const entry = s.days[key] ??= {};
  const wellbeing = section('Дневник · '+fmt(day));
  const controls = el('div');
  controls.className = 'row';
  controls.append(btn('Предыдущий день',() => { date=add(day,-1); render(); }),
    btn('Сегодня',() => { date=new Date(); render(); }),
    btn('Следующий день',() => { date=add(day,1); render(); }));
  wellbeing.append(controls);
  diaryFields(wellbeing,entry);
  const reflection = section('Вечерняя запись');
  reflection.className = 'reflection-form';
  reflectionFields(reflection,entry);
  reflection.append(btn('Настроить вопросы',diaryPromptSettings));
  photoDay(entry);
}

function photoTiles(container, photos, editable) {
  const grid = el('div');
  grid.className = 'photo-grid';
  for (const item of photos) {
    const figure = el('figure');
    const image = el('img');
    image.src = item.src;
    image.alt = item.caption || 'Снимок из дневника';
    const trigger = btn('',() => editor(item.caption || 'Фотография',(form) => {
      const large = el('img');
      large.className = 'photo-preview';
      large.src = item.src;
      large.alt = image.alt;
      form.append(large);
    }));
    trigger.setAttribute('aria-label','Открыть фотографию');
    trigger.append(image);
    figure.append(trigger);
    if (editable) {
      const caption = field(figure,'Подпись','text',item.caption);
      caption.onchange = () => editable.caption(item,caption.value);
      figure.append(btn('Удалить фото',() => {
        if (confirm('Удалить эту фотографию?')) editable.remove(item);
      }));
    } else if (item.caption) figure.append(el('figcaption',item.caption));
    grid.append(figure);
  }
  container.append(grid);
}

function photoDay(entry) {
  const card = section('Фотографии дня');
  const label = el('label','Добавить фотографии');
  const input = el('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.multiple = true;
  label.append(input);
  const message = el('p');
  message.setAttribute('role','status');
  card.append(label,message);
  const actions = {
    caption(item,value) {
      if (item.legacy) entry.photoCaption = value;
      else if (entry.photos.includes(item)) item.caption = value;
      else entry.photos[entry.photos.indexOf(item.src)] = {src:item.src,caption:value};
      save();
    },
    remove(item) {
      if (item.legacy) { delete entry.photo; delete entry.photoCaption; }
      else {
        const at = entry.photos.findIndex(photo => photo === item || photo === item.src);
        if (at >= 0) entry.photos.splice(at,1);
      }
      save();
      render();
    }
  };
  photoTiles(card,diaryPhotos(entry),actions);
  input.onchange = async () => {
    if (!input.files.length) return;
    input.disabled = true;
    const results = [];
    let failed = 0;
    for (const file of input.files) {
      try { results.push({src:await photoData(file),caption:''}); }
      catch { failed++; }
    }
    if (results.length) {
      (entry.photos ??= []).push(...results);
      save();
      if (failed) {
        message.textContent = 'Добавлено фотографий: '+results.length+'. Не удалось открыть: '+failed+'.';
        input.value = '';
        input.disabled = false;
        if (input.isConnected) { card.querySelector('.photo-grid')?.remove(); photoTiles(card,diaryPhotos(entry),actions); }
      } else render();
    } else {
      message.textContent = 'Не удалось прочитать выбранные фотографии.';
      input.disabled = false;
    }
  };
}

function memoryEditor() {
  editor('Новое воспоминание',(form,close) => {
    const day = field(form,'Дата','date',iso(new Date()));
    day.required = true;
    const title = field(form,'Название','text');
    title.required = true;
    const note = field(form,'Что хочется запомнить','text');
    const tags = field(form,'Теги через запятую','text');
    const photos = field(form,'Фотографии','file');
    photos.accept = 'image/*';
    photos.multiple = true;
    submit(form,'Сохранить',async () => {
      if (!title.value.trim()) throw new Error('Введи название.');
      const images = [];
      for (const file of photos.files) images.push({src:await photoData(file),caption:''});
      (s.memories ??= []).push({id:crypto.randomUUID(),date:day.value,title:title.value.trim(),note:note.value.trim(),
        tags:[...new Set(tags.value.split(',').map(tag => tag.trim()).filter(Boolean))],photos:images});
      save();
      close();
      render();
    });
  });
}

function renderMemories() {
  const page = section('Баночка счастья');
  const entries = [
    ...Object.entries(s.days).filter(([,day]) => day.joy || diaryPhotos(day).length)
      .map(([date,item]) => ({date,item, title:item.joy || 'Фотографии дня', photos:diaryPhotos(item)})),
    ...(s.memories || []).map(item => ({date:item.date,item,title:item.title,photos:diaryPhotos(item)}))
  ].sort((a,b) => b.date.localeCompare(a.date));
  page.append(btn('Добавить воспоминание',memoryEditor));
  const filters = el('div');
  filters.className = 'planner-filters';
  const query = field(filters,'Поиск','search',memoryFilters.query);
  const after = field(filters,'Начало периода','date',memoryFilters.after);
  const before = field(filters,'Конец периода','date',memoryFilters.before);
  for (const [key,label] of [['favorite','Только избранное'],['hasPhoto','Только с фото']]) {
    const row = el('label',label);
    const check = el('input');
    check.type = 'checkbox';
    check.checked = memoryFilters[key];
    check.onchange = () => { memoryFilters[key] = check.checked; show(); };
    row.prepend(check);
    filters.append(row);
  }
  page.append(filters);
  const area = el('div');
  area.className = 'memory-feed';
  page.append(area);

  function card(entry,container) {
    const tile = el('article');
    tile.className = 'tile';
    tile.append(el('small',entry.date),el('h3',entry.title));
    if (entry.item.note) tile.append(el('p',entry.item.note));
    if (entry.item.tags?.length) tile.append(el('p',entry.item.tags.join(' · ')));
    photoTiles(tile,entry.photos);
    const button = btn(entry.item.favorite ? 'Убрать из избранного' : 'В избранное',() => {
      entry.item.favorite = !entry.item.favorite;
      save();
      button.textContent = entry.item.favorite ? 'Убрать из избранного' : 'В избранное';
      if (memoryFilters.favorite && !entry.item.favorite) tile.remove();
    });
    tile.append(button);
    if (entry.item.id) tile.append(btn('Изменить подписи и теги',() => editor('Изменить воспоминание',(form,close) => {
      const tags = field(form,'Теги через запятую','text',(entry.item.tags || []).join(', '));
      const captions = entry.photos.map(item => field(form,'Подпись к фото','text',item.caption));
      submit(form,'Сохранить',() => {
        entry.item.tags = [...new Set(tags.value.split(',').map(tag => tag.trim()).filter(Boolean))];
        entry.item.photos = entry.photos.map((item,index) => ({...item,caption:captions[index].value}));
        save();
        close();
        render();
      });
    })));
    container.append(tile);
  }

  function show() {
    area.replaceChildren();
    const text = query.value.trim().toLocaleLowerCase('ru');
    const shown = entries.filter(entry => {
      if ((after.value && entry.date < after.value) || (before.value && entry.date > before.value)) return false;
      if (memoryFilters.favorite && !entry.item.favorite) return false;
      if (memoryFilters.hasPhoto && !entry.photos.length) return false;
      const searchable = [entry.title,entry.item.note,entry.item.tags?.join(' '),...entry.photos.map(photo=>photo.caption)].join(' ').toLocaleLowerCase('ru');
      return !text || searchable.includes(text);
    });
    if (!shown.length) area.append(el('p','Записей по этим условиям пока нет.'));
    for (const entry of shown) card(entry,area);
  }
  for (const [field,key] of [[query,'query'],[after,'after'],[before,'before']]) field.oninput = () => {
    memoryFilters[key] = field.value;
    show();
  };
  if (entries.length) page.insertBefore(btn('Случайное воспоминание',() => editor('Случайное воспоминание',(form) => {
    card(entries[Math.floor(Math.random()*entries.length)],form);
    for (const button of form.querySelectorAll('button')) button.type = 'button';
  })),filters);
  show();
}

async function photoData(file) {
  let picture;
  let url;
  try {
    try {
      if (typeof createImageBitmap === 'function') picture = await createImageBitmap(file);
    } catch { /* Некоторые форматы открываются только через HTMLImageElement. */ }
    if (!picture) {
      url = URL.createObjectURL(file);
      picture = await new Promise((resolve,reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Не удалось открыть изображение.'));
        image.src = url;
      });
    }
    const width = picture.naturalWidth || picture.width;
    const height = picture.naturalHeight || picture.height;
    if (!width || !height) throw new Error('В изображении нет доступных пикселей.');
    const ratio = Math.min(1,720/Math.max(width,height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1,Math.round(width*ratio));
    canvas.height = Math.max(1,Math.round(height*ratio));
    const context = canvas.getContext('2d');
    context.drawImage(picture,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',.72);
  } finally {
    picture?.close?.();
    if (url) URL.revokeObjectURL(url);
  }
}
