const foodGroups = ['Овощи и зелень','Фрукты и ягоды','Мясо и рыба','Молочное и яйца','Крупы и бакалея','Хлеб и выпечка','Заморозка','Напитки','Прочее'];
const dishGroups = ['Завтрак','Суп','Основное','Гарнир','Салат','Перекус','Десерт','Напиток','Другое'];
const units = ['г','кг','мг','мл','л','шт','ч. л.','ст. л.','уп.'];
let mealWeek = null;
const recipeFilter = {query:'',category:'',favorite:false};

function uniqueChoices(list,value,empty) {
  return [['',empty],...[...new Set([...list,value].filter(Boolean))].map(item => [item,item])];
}

function amountLabel(item) {
  return item.quantity != null && item.quantity !== ''
    ? [Number(item.quantity).toLocaleString('ru-RU',{maximumFractionDigits:6}),item.unit].filter(Boolean).join(' ')
    : '';
}

function ingredientFields(parent,item = {}) {
  const panel = el('div');
  panel.className = 'food-fields';
  const name = field(panel,'Продукт','text',item.name);
  const quantity = field(panel,'Количество','number',item.quantity ?? '');
  quantity.min='0.000000001';
  quantity.step='any';
  const unit = choose(panel,'Единица',uniqueChoices(units,item.unit,'Без единицы'),item.unit || '');
  const category = choose(panel,'Категория продукта',uniqueChoices(foodGroups,item.category,'Без категории'),item.category || '');
  parent.append(panel);
  return {panel,name,read:() => ({name:name.value.trim(),quantity:quantity.value === '' ? null : Number(quantity.value),
    unit:unit.value,category:category.value})};
}

function recipeEditor(existing) {
  editor(existing ? 'Редактировать рецепт' : 'Новый рецепт',(form,close) => {
    const recipe = existing || {};
    const name = field(form,'Название блюда','text',recipe.name);
    name.required=true;
    const portions = field(form,'Порций','number',recipe.servings || 1);
    portions.min='1';
    portions.step='1';
    portions.required=true;
    const minutes = field(form,'Время приготовления, мин','number',recipe.minutes || '');
    minutes.min='1';
    minutes.step='1';
    const category = choose(form,'Категория блюда',uniqueChoices(dishGroups,recipe.category,'Без категории'),recipe.category || '');
    const image = field(form,'Фотография','file');
    image.accept='image/*';
    const ingredientsList = el('div');
    ingredientsList.append(el('h3','Ингредиенты'));
    const entries = [];
    function addIngredient(item) {
      const entry = ingredientFields(ingredientsList,item);
      entries.push(entry);
      const remove = btn('Убрать ингредиент',() => {
        entries.splice(entries.indexOf(entry),1);
        entry.panel.remove();
      });
      remove.type='button';
      entry.panel.append(remove);
    }
    for (const item of JournalMeals.ingredients(recipe)) addIngredient(item);
    const addIngredientButton = btn('Добавить ингредиент',() => addIngredient());
    addIngredientButton.type='button';
    form.append(ingredientsList,addIngredientButton);
    const steps = textEntry(form,'Приготовление · один шаг на строку',JournalMeals.instructions(recipe).join('\n'));
    submit(form,'Сохранить',async () => {
      if (!name.value.trim()) throw new Error('Введи название блюда.');
      const ingredients = entries.map(entry => entry.read());
      if (ingredients.some(item => !item.name && (item.quantity || item.unit || item.category))) throw new Error('Укажи название каждого заполненного ингредиента.');
      const photo = image.files[0] ? await photoData(image.files[0]) : recipe.photo;
      Object.assign(recipe,{id:identity(recipe),name:name.value.trim(),servings:Number(portions.value),minutes:Number(minutes.value),
        category:category.value,ingredients:ingredients.filter(item => item.name),instructions:steps.value.split('\n').map(line => line.trim()).filter(Boolean),photo});
      if (!existing) (s.recipes ??= []).push(recipe);
      save();
      close();
      render();
    });
  });
}

function recipeShopping(recipe) {
  editor('Добавить ингредиенты',(form,close) => {
    const portions = field(form,'Порций','number',recipe.servings || 1);
    portions.min='1';
    portions.step='1';
    portions.required=true;
    submit(form,'В список покупок',() => {
      JournalMeals.addToList(s.shopping ??= [],JournalMeals.scaled(recipe,Number(portions.value)));
      save();
      close();
      go('Покупки');
    });
  });
}

function recipeCard(recipe) {
  const card = el('article');
  card.className='tile recipe-card';
  if (recipe.photo) photoTiles(card,[{src:recipe.photo,caption:recipe.name}]);
  card.append(el('h3',recipe.name),el('small',[recipe.category,recipe.servings ? 'Порций: '+recipe.servings : '',
    recipe.minutes ? recipe.minutes+' мин' : ''].filter(Boolean).join(' · ')));
  const ingredients = JournalMeals.ingredients(recipe);
  const steps = JournalMeals.instructions(recipe);
  if (ingredients.length || steps.length) {
    const details = el('details');
    details.append(el('summary','Ингредиенты и приготовление'));
    if (ingredients.length) {
      const list = el('ul');
      for (const item of ingredients) list.append(el('li',[item.name,amountLabel(item)].filter(Boolean).join(' · ')));
      details.append(list);
    }
    if (steps.length) {
      const list = el('ol');
      for (const step of steps) list.append(el('li',step));
      details.append(list);
    }
    card.append(details);
  }
  card.append(btn('В меню',() => mealEditor(null,iso(new Date()),'dinner',recipe)),
    btn('Редактировать',() => recipeEditor(recipe)));
  if (ingredients.length) card.append(btn('В покупки',() => recipeShopping(recipe)));
  card.append(btn(recipe.favorite ? 'Убрать из избранного' : 'В избранное',() => {
    recipe.favorite=!recipe.favorite;
    save();
    render();
  }));
  return card;
}

function renderRecipes() {
  const page = section('Книга рецептов');
  const recipes = s.recipes || [];
  const controls = el('div');
  controls.className='row';
  controls.append(btn('Добавить рецепт',() => recipeEditor()),btn('Меню на неделю',() => go('Меню')),btn('Список покупок',() => go('Покупки')));
  page.append(controls);
  const filter = el('div');
  filter.className='food-fields';
  const query = field(filter,'Поиск рецептов','search',recipeFilter.query);
  const category = choose(filter,'Категория',uniqueChoices(recipes.map(recipe => recipe.category),recipeFilter.category,'Все категории'),recipeFilter.category);
  const wrapper = el('label','Только избранное');
  const favorite = el('input');
  favorite.type='checkbox';
  favorite.checked=recipeFilter.favorite;
  wrapper.prepend(favorite);
  filter.append(wrapper);
  const cards = el('div');
  cards.className='recipe-grid';
  page.append(filter,cards);
  function show() {
    recipeFilter.query=query.value;
    recipeFilter.category=category.value;
    recipeFilter.favorite=favorite.checked;
    const word = JournalMeals.key(query.value);
    const matches = recipes.filter(recipe => (!category.value || recipe.category === category.value)
      && (!favorite.checked || recipe.favorite)
      && (!word || JournalMeals.key([recipe.name,...JournalMeals.ingredients(recipe).map(item => item.name)].join(' ')).includes(word)));
    cards.replaceChildren(...matches.map(recipeCard));
    if (!matches.length) cards.append(el('p',recipes.length ? 'Подходящих рецептов нет.' : 'Рецептов пока нет.'));
  }
  query.oninput=category.onchange=favorite.onchange=show;
  show();
}

function mealEditor(existing,key,type,selectedRecipe) {
  editor(existing ? 'Изменить блюдо в меню' : 'Добавить блюдо в меню',(form,close) => {
    const meal = existing || {};
    const recipes = s.recipes || [];
    const recipeId = selectedRecipe ? identity(selectedRecipe) : meal.recipeId || '';
    const options = [['','Без рецепта'],...recipes.map(recipe => [identity(recipe),recipe.name])];
    const linked = choose(form,'Рецепт',options,options.some(([id]) => id === recipeId) ? recipeId : '');
    const name = field(form,'Блюдо','text',meal.name || selectedRecipe?.name);
    name.required=true;
    const date = field(form,'Дата','date',meal.date || key);
    date.required=true;
    const mealLabels = [...JournalMeals.labels,['other','Другой приём пищи']];
    const slot = choose(form,'Приём пищи',mealLabels,existing ? JournalMeals.mealType(meal.meal) : type);
    const portions = field(form,'Порций','number',meal.servings || selectedRecipe?.servings || 1);
    portions.min='1';
    portions.step='1';
    portions.required=true;
    const prompt = el('label','Добавить ингредиенты в список покупок');
    const addIngredients = el('input');
    addIngredients.type='checkbox';
    prompt.prepend(addIngredients);
    const message = el('small');
    form.append(prompt,message);
    const currentRecipe = () => recipes.find(recipe => recipe.id === linked.value);
    function show() {
      const recipe = currentRecipe();
      prompt.hidden = !recipe || !JournalMeals.ingredients(recipe).length || !!meal.shoppingAdded;
      if (prompt.hidden) addIngredients.checked=false;
      message.textContent = meal.shoppingAdded ? 'Ингредиенты уже добавлены. Количество можно изменить в списке покупок.' : '';
    }
    linked.onchange = () => {
      const recipe = currentRecipe();
      if (recipe) {
        name.value=recipe.name;
        portions.value=recipe.servings || 1;
      }
      show();
    };
    show();
    submit(form,'Сохранить',() => {
      if (!name.value.trim()) throw new Error('Введи название блюда.');
      const chosenDate = new Date(date.value+'T12:00:00');
      if (!Number.isFinite(chosenDate.getTime()) || iso(chosenDate) !== date.value) throw new Error('Выбери дату.');
      const legacyLabel = slot.value === 'other' && JournalMeals.mealType(meal.meal) === 'other' ? meal.meal : '';
      Object.assign(meal,{name:name.value.trim(),date:date.value,meal:legacyLabel || slot.value,servings:Number(portions.value),recipeId:linked.value});
      if (!existing) (s.meals ??= []).push(meal);
      if (addIngredients.checked && currentRecipe()) JournalMeals.addMealShopping(s.shopping ??= [],meal,currentRecipe());
      mealWeek=weekStart(chosenDate);
      save();
      close();
      go('Меню');
    });
  });
}

function weekStart(day) {
  return add(day,-(day.getDay()+6)%7);
}

function renderMeals() {
  const page = section('Меню на неделю');
  const first = mealWeek || weekStart(new Date());
  const controls = el('div');
  controls.className='row';
  controls.append(btn('Предыдущая неделя',() => { mealWeek=add(first,-7); render(); }),
    btn('Текущая неделя',() => { mealWeek=weekStart(new Date()); render(); }),
    btn('Следующая неделя',() => { mealWeek=add(first,7); render(); }),
    btn('Рецепты',() => go('Рецепты')),btn('Список покупок',() => go('Покупки')));
  page.append(el('p',fmt(first)+' — '+fmt(add(first,6))),controls);
  const grid = el('div');
  grid.className='meal-grid';
  const meals = s.meals || [];
  function row(meal,parent) {
    const card = el('article');
    card.className='meal-dish';
    card.append(el('p',meal.name+(meal.servings ? ' · '+meal.servings+' порц.' : '')));
    const kind = JournalMeals.mealType(meal.meal);
    if (kind === 'other' && meal.meal && meal.meal !== 'other') card.append(el('small',meal.meal));
    const actions = el('div');
    actions.className='row';
    actions.append(btn('Изменить',() => mealEditor(meal,meal.date || iso(new Date()),kind)),btn('Убрать из меню',() => {
      if (!confirm('Убрать блюдо из меню? Уже добавленные продукты останутся в списке покупок.')) return;
      meals.splice(meals.indexOf(meal),1);
      save();
      render();
    }));
    const recipe = s.recipes?.find(item => item.id === meal.recipeId);
    if (recipe && !meal.shoppingAdded && JournalMeals.ingredients(recipe).length) actions.append(btn('В покупки',() => {
      if (JournalMeals.addMealShopping(s.shopping ??= [],meal,recipe)) { save(); render(); }
    }));
    card.append(actions);
    parent.append(card);
  }
  for (let index=0;index<7;index++) {
    const day = add(first,index);
    const key = iso(day);
    const card = el('section');
    card.className='meal-day';
    card.append(el('h3',day.toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'short'})));
    const dayMeals = meals.filter(meal => meal.date === key);
    for (const [kind,label] of [...JournalMeals.labels,['other','Другое']]) {
      const matching = dayMeals.filter(meal => JournalMeals.mealType(meal.meal) === kind);
      if (kind === 'other' && !matching.length) continue;
      const slot = el('div');
      slot.className='meal-slot';
      slot.append(el('strong',label));
      for (const meal of matching) row(meal,slot);
      const button = btn('Добавить',() => mealEditor(null,key,kind));
      button.setAttribute('aria-label','Добавить · '+label+' · '+fmt(day));
      slot.append(button);
      card.append(slot);
    }
    grid.append(card);
  }
  page.append(grid);
  const unscheduled = meals.filter(meal => !meal.date || !/^\d{4}-\d{2}-\d{2}$/.test(meal.date));
  if (unscheduled.length) {
    const open = section('Без даты');
    for (const meal of unscheduled) row(meal,open);
  }
}

function shoppingEditor(existing) {
  editor(existing ? 'Изменить продукт' : 'Добавить продукт',(form,close) => {
    const fields = ingredientFields(form,existing);
    fields.name.required=true;
    const status = choose(form,'Статус',[['open','Купить'],['done','Куплено'],['home','Есть дома']],
      existing?.home ? 'home' : existing?.done ? 'done' : 'open');
    submit(form,'Сохранить',() => {
      const item = fields.read();
      if (!item.name) throw new Error('Введи название продукта.');
      Object.assign(item,{done:status.value === 'done',home:status.value === 'home'});
      if (existing) Object.assign(existing,item);
      else if (item.home || item.done) (s.shopping ??= []).push(item);
      else JournalMeals.addToList(s.shopping ??= [],[item]);
      save();
      close();
      render();
    });
  });
}

function renderShopping() {
  const page = section('Список покупок');
  const entries = s.shopping || [];
  page.append(btn('Добавить продукт',() => shoppingEditor()),btn('Меню на неделю',() => go('Меню')));
  if (entries.some(item => item.done && !item.home)) page.append(btn('Удалить купленное',() => {
    if (!confirm('Удалить все купленные позиции?')) return;
    s.shopping=entries.filter(item => !item.done || item.home);
    save();
    render();
  }));
  const blocks = new Map();
  for (const item of entries) {
    const category = item.category || 'Без категории';
    if (!blocks.has(category)) blocks.set(category,[]);
    blocks.get(category).push(item);
  }
  for (const [category,items] of [...blocks].sort(([a],[b]) => a.localeCompare(b,'ru'))) {
    const group = section(category);
    for (const item of items) {
      const row = el('div');
      row.className='row grocery-row';
      const label = el('label', [item.name,amountLabel(item)].filter(Boolean).join(' · '));
      const check = el('input');
      check.type='checkbox';
      check.checked=!!item.done && !item.home;
      check.disabled=!!item.home;
      check.setAttribute('aria-label','Куплено · '+item.name);
      check.onchange = () => {
        item.done=check.checked;
        save();
        render();
      };
      label.prepend(check);
      row.append(label,btn(item.home ? 'Вернуть в покупки' : 'Есть дома',() => {
        item.home=!item.home;
        item.done=false;
        save();
        render();
      }),btn('Изменить',() => shoppingEditor(item)),btn('Удалить',() => {
        if (!confirm('Удалить продукт из списка?')) return;
        entries.splice(entries.indexOf(item),1);
        save();
        render();
      }));
      group.append(row);
    }
  }
  if (!entries.length) page.append(el('p','Список пока пуст.'));
}
