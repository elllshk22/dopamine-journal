(function (root) {
  'use strict';
  const unitGroups = {
    'г':['г',1], 'кг':['г',1000], 'мг':['г',0.001],
    'мл':['мл',1], 'л':['мл',1000],
    'шт':['шт',1], 'ч. л.':['ч. л.',1], 'ст. л.':['ст. л.',1], 'уп.':['уп.',1]
  };
  const labels = [['breakfast','Завтрак'],['lunch','Обед'],['dinner','Ужин'],['snack','Перекус']];

  function key(value) {
    return String(value || '').trim().toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/\s+/g,' ');
  }

  function mealType(value) {
    const clean = key(value);
    return labels.find(([id,label]) => id === clean || key(label) === clean)?.[0] || 'other';
  }

  function ingredients(recipe) {
    if (Array.isArray(recipe.ingredients)) return recipe.ingredients.filter(item => item?.name);
    return String(recipe.ingredients || '').split(/[,\n]+/).map(name => name.trim()).filter(Boolean)
      .map(name => ({name,quantity:null,unit:'',category:''}));
  }

  function instructions(recipe) {
    if (Array.isArray(recipe.instructions)) return recipe.instructions.filter(step => typeof step === 'string' && step.trim());
    return String(recipe.instructions || '').split(/\n+/).map(step => step.trim()).filter(Boolean);
  }

  function amount(quantity) {
    const number = Number(quantity);
    return quantity !== '' && quantity !== null && quantity !== undefined && Number.isFinite(number) && number > 0 ? number : null;
  }

  function canonical(unit) {
    const normalized = key(unit).replace(/^(шт)\.$/,'$1');
    return Object.hasOwn(unitGroups,normalized) ? unitGroups[normalized] : [normalized,1];
  }

  function number(value) {
    return Math.round((value+Number.EPSILON)*1e9)/1e9;
  }

  function scaled(recipe, servings) {
    const ratio = (amount(servings) || amount(recipe.servings) || 1)/(amount(recipe.servings) || 1);
    return ingredients(recipe).map(item => ({...item,quantity:amount(item.quantity) === null ? null : number(amount(item.quantity)*ratio)}));
  }

  function addToList(list, ingredientsToAdd) {
    for (const item of ingredientsToAdd) {
      const name = String(item.name || '').trim();
      if (!name) continue;
      const incoming = amount(item.quantity);
      const [unit,factor] = canonical(item.unit);
      const match = list.find(entry => {
        if (entry.done || entry.home || key(entry.name) !== key(name)) return false;
        return canonical(entry.unit)[0] === unit && (amount(entry.quantity) === null) === (incoming === null);
      });
      if (match) {
        if (incoming !== null) {
          const [,oldFactor] = canonical(match.unit);
          match.quantity = number(amount(match.quantity)+incoming*factor/oldFactor);
        }
        if (!match.category && item.category) match.category = item.category;
      } else {
        list.push({name,quantity:incoming,unit:String(item.unit || '').trim(),category:item.category || '',done:false,home:false});
      }
    }
    return list;
  }

  function addMealShopping(list, meal, recipe) {
    if (meal.shoppingAdded || !ingredients(recipe).length) return false;
    addToList(list,scaled(recipe,meal.servings));
    meal.shoppingAdded = true;
    return true;
  }

  const api = {labels,key,mealType,ingredients,instructions,scaled,addToList,addMealShopping};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JournalMeals = api;
})(globalThis);
