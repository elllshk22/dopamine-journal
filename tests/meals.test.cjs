const {test} = require('node:test');
const assert = require('node:assert/strict');
const meals = require('../meals.js');

test('legacy recipes and meal labels remain readable without inventing quantities', () => {
  const recipe = {ingredients:'Творог, сахар,\n яйцо',instructions:'Смешать\n\nИспечь'};
  assert.deepEqual(meals.ingredients(recipe).map(item=>[item.name,item.quantity]),[['Творог',null],['сахар',null],['яйцо',null]]);
  assert.deepEqual(meals.instructions(recipe),['Смешать','Испечь']);
  assert.equal(meals.mealType(' Завтрак '),'breakfast');
  assert.equal(meals.mealType('Поздний обед'),'other');
});

test('scaling uses portions and preserves ingredient text and qualitative quantities', () => {
  const recipe = {servings:4,ingredients:[{name:'Молоко',quantity:1,unit:'л'},{name:'Соль',quantity:null,unit:''}]};
  assert.deepEqual(meals.scaled(recipe,2).map(item=>item.quantity),[0.5,null]);
  assert.equal(recipe.ingredients[0].quantity,1);
});

test('shopping merges compatible quantities without altering purchases or household stock', () => {
  const list = [
    {name:'мука',quantity:1,unit:'кг',done:false},
    {name:'Мука',quantity:5,unit:'г',done:true},
    {name:'Мука',quantity:20,unit:'г',home:true},
    {name:'Мука',quantity:2,unit:'шт'}
  ];
  meals.addToList(list,[{name:' МУКА ',quantity:500,unit:'г',category:'Крупы и бакалея'},{name:'Мука',quantity:100,unit:'мл'}]);
  assert.equal(list.length,5);
  assert.equal(list[0].quantity,1.5);
  assert.equal(list[0].category,'Крупы и бакалея');
  assert.equal(list[1].quantity,5);
  assert.equal(list[2].quantity,20);
  assert.equal(list[3].quantity,2);
  assert.equal(list[4].unit,'мл');
});

test('each planned meal sends its ingredients once; another meal may share the same list', () => {
  const recipe = {servings:2,ingredients:[{name:'Яйцо',quantity:2,unit:'шт'}]};
  const meal = {servings:3};
  const shopping = [];
  assert.equal(meals.addMealShopping(shopping,meal,recipe),true);
  assert.equal(meals.addMealShopping(shopping,meal,recipe),false);
  assert.equal(meals.addMealShopping(shopping,{servings:1},recipe),true);
  assert.equal(shopping.length,1);
  assert.equal(shopping[0].quantity,4);
});
