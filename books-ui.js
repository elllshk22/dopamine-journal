const bookStatuses = [['wishlist','Хочу прочитать'],['reading','Читаю'],['finished','Прочитано'],['paused','Отложено']];

function bookStatus(book) {
  if (book.status) return book.status;
  const pages = Number(book.page) || 0;
  return Number(book.total) > 0 && pages >= Number(book.total) ? 'finished' : pages ? 'reading' : 'wishlist';
}

function booksEditor(book) {
  editor(book ? 'Редактировать книгу' : 'Добавить книгу',(form,close) => {
    const item = book || {};
    const name = field(form,'Название','text',item.name);
    name.required = true;
    const author = field(form,'Автор','text',item.author);
    const genre = field(form,'Жанр','text',item.genre);
    const total = field(form,'Всего страниц','number',item.total);
    const pages = field(form,'Прочитано страниц','number',item.page ?? 0);
    for (const [input,min] of [[total,1],[pages,0]]) { input.min=String(min); input.step='1'; }
    const status = choose(form,'Статус',bookStatuses,bookStatus(item));
    const started = field(form,'Начало чтения','date',item.started);
    const finished = field(form,'Окончание чтения','date',item.finished);
    const rating = field(form,'Оценка','text',item.rating);
    const note = textEntry(form,'Заметки',item.note);
    const quotes = textEntry(form,'Цитаты',item.quotes);
    const cover = field(form,'Обложка','file');
    cover.accept = 'image/*';
    submit(form,'Сохранить',async () => {
      if (!name.value.trim()) throw new Error('Введи название книги.');
      if (started.value && finished.value && started.value > finished.value) throw new Error('Окончание чтения должно быть не раньше начала.');
      if (total.value && Number(pages.value)>Number(total.value)) throw new Error('Прочитанных страниц больше, чем всего страниц.');
      const photo = cover.files[0] ? await photoData(cover.files[0]) : item.cover;
      const complete = status.value === 'finished';
      Object.assign(item,{id:identity(item),name:name.value.trim(),author:author.value.trim(),genre:genre.value.trim(),
        total:Number(total.value) || null,page:complete && total.value ? Number(total.value) : Number(pages.value),
        status:status.value,started:started.value,finished:complete ? finished.value || iso(new Date()) : '',
        rating:rating.value.trim(),note:note.value,quotes:quotes.value,cover:photo});
      if (!book) (s.books ??= []).push(item);
      save();
      close();
      render();
    });
  });
}

function updateReading(book, pages, date) {
  const prior = Number(book.page) || 0;
  const total = Number(book.total);
  if (!Number.isSafeInteger(pages) || pages <= 0 || (total > 0 && prior + pages > total)) {
    throw new Error('Укажи целое число страниц в пределах остатка книги.');
  }
  book.page = prior+pages;
  book.started = !book.started || book.started > date ? date : book.started;
  if (total > 0 && book.page >= total) {
    book.status = 'finished';
    book.finished = date;
  } else {
    book.status = 'reading';
    book.finished = '';
  }
}

function readingEditor(book) {
  if (!book) return;
  editor('Добавить запись о чтении',(form,close) => {
    form.append(el('h3',book.name));
    const pages = field(form,'Прочитано за сеанс, страниц','number');
    pages.step = '1';
    pages.min = '1';
    pages.required = true;
    const date = field(form,'Дата','date',iso(new Date()));
    date.required = true;
    date.max = iso(new Date());
    const note = field(form,'Заметка о чтении','text');
    const habits = templates().filter(habit => !habit.archived);
    const defaultHabit = habits.find(habit => habit.id === s.readingHabit) || habits.find(habit => /чтен|читать|книг/i.test(habit.name));
    const linked = choose(form,'Отметить привычку за этот день',[['','Без отметки'],...habits.map(habit => [habit.id,habit.name])],'');
    if (defaultHabit) form.append(el('p','Можно отметить привычку «'+defaultHabit.name+'» вместе с чтением.'));
    submit(form,'Сохранить',() => {
      const sessionDay = new Date(date.value+'T12:00:00');
      if (!Number.isFinite(sessionDay.getTime()) || date.value !== iso(sessionDay) || date.value > iso(new Date())) throw new Error('Укажи дату чтения.');
      updateReading(book,Number(pages.value),date.value);
      (s.readingLog ??= []).push({bookId:identity(book),bookName:book.name,pages:Number(pages.value),date:date.value,note:note.value.trim()});
      const habit = habits.find(item => item.id === linked.value);
      if (habit) {
        s.readingHabit = habit.id;
        const day = tasks(sessionDay);
        if (!day.some(task => task.template === habit.id && task.done)) {
          let task = day.find(item => item.template === habit.id);
          if (!task) {
            task = {...automaticTask(habit),automatic:false};
            day.push(task);
          }
          applyTaskStatus(task,'done');
        }
      }
      save();
      close();
      render();
    });
  });
}

function readingStats(panel,books,logs) {
  const month = iso(new Date()).slice(0,7);
  const year = month.slice(0,4);
  const box = el('div');
  box.className = 'home-indicators';
  for (const [period,label,key] of [[month,'За месяц','monthlyPages'],[year,'За год','yearlyBooks']]) {
    const pages = logs.filter(entry => entry.date.startsWith(period)).reduce((total,entry) => total+Number(entry.pages),0);
    const count = books.filter(book => bookStatus(book) === 'finished' && book.finished?.startsWith(period)).length;
    const cell = el('div');
    cell.append(el('small',label),el('strong',pages+' стр. · Книг: '+count));
    const target = Number(s.readingGoals?.[key]);
    if (target > 0) {
      const value = key === 'monthlyPages' ? pages : count;
      const bar = el('progress');
      bar.max = target;
      bar.value = Math.min(value,target);
      bar.setAttribute('aria-label','Цель · '+label);
      cell.append(bar,el('small','Цель · '+value+' из '+target));
    }
    box.append(cell);
  }
  panel.append(box,btn('Настроить цели чтения',() => editor('Цели чтения',(form,close) => {
    const pages = field(form,'Страниц в месяц','number',s.readingGoals?.monthlyPages);
    const books = field(form,'Книг в год','number',s.readingGoals?.yearlyBooks);
    for (const input of [pages,books]) { input.min='0'; input.step='1'; }
    submit(form,'Сохранить',() => {
      s.readingGoals = {monthlyPages:Number(pages.value),yearlyBooks:Number(books.value)};
      save();
      close();
      render();
    });
  })));
}

function renderBooks() {
  const shelf = section('Библиотека');
  const books = s.books || [];
  const logs = s.readingLog || [];
  shelf.append(btn('Добавить книгу',() => booksEditor()));
  readingStats(shelf,books,logs);
  const groups = el('div');
  const selected = choose(shelf,'Статус книги',[['all','Все книги'],...bookStatuses],'all');
  shelf.append(groups);
  function show() {
    groups.replaceChildren();
    for (const book of books.filter(item => selected.value === 'all' || selected.value === bookStatus(item))) {
      const card = el('article');
      card.className = 'tile book-card';
      if (book.cover) photoTiles(card,[{src:book.cover,caption:book.name}]);
      card.append(el('h3',book.name));
      const info = [book.author,book.genre,bookStatuses.find(([id]) => id === bookStatus(book))?.[1],book.rating && 'Оценка · '+book.rating];
      card.append(el('small',info.filter(Boolean).join(' · ')));
      const pages = Number(book.page) || 0;
      const total = Number(book.total);
      card.append(el('p',total > 0 ? pages+' из '+total+' стр.' : pages+' стр.'));
      if (total > 0) {
        const bar = el('progress');
        bar.max = total;
        bar.value = Math.min(pages,total);
        bar.setAttribute('aria-label','Прогресс чтения · '+book.name);
        card.append(bar);
      }
      if (book.started || book.finished) card.append(el('p',[book.started,book.finished].filter(Boolean).join(' — ')));
      if (book.note) card.append(el('p',book.note));
      if (book.quotes) card.append(el('blockquote',book.quotes));
      card.append(btn('Редактировать',() => booksEditor(book)));
      if (!(total > 0 && pages >= total)) card.append(btn('Записать чтение',() => readingEditor(book)));
      groups.append(card);
    }
    if (!groups.children.length) groups.append(el('p','На этой полке пока нет книг.'));
  }
  selected.onchange = show;
  show();
  const history = section('Журнал чтения');
  if (!logs.length) history.append(el('p','Сеансов чтения пока нет.'));
  for (const entry of [...logs].reverse().sort((a,b) => b.date.localeCompare(a.date))) {
    const book = books.find(book => book.id === entry.bookId);
    history.append(el('p',[entry.date,book?.name || entry.bookName,entry.pages+' стр.',entry.note].filter(Boolean).join(' · ')));
  }
}
