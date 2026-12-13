function availableHabits() {
  return templates().filter(habit => !habit.archived);
}

function habitMarkPicker(form,suggested) {
  const habits = availableHabits();
  const select = choose(form,'Отметить привычку за этот день',[['','Без отметки'],...habits.map(habit => [habit.id,habit.name])],'');
  const hint = habits.find(habit => habit.id === suggested);
  if (hint) form.append(el('small','Подходящая привычка · '+hint.name+'. Выбери её, если хочешь отметить выполнение.'));
  return () => habits.find(habit => habit.id === select.value);
}

function completeActivityHabit(habit, day) {
  if (!habit) return false;
  return JournalActivities.completeOnce(tasks(day),habit,item => ({...automaticTask(item),automatic:false}),
    task => applyTaskStatus(task,'done'));
}

function activityDay(value) {
  const day = new Date(value+'T12:00:00');
  if (!Number.isFinite(day.getTime()) || iso(day) !== value || value > iso(new Date())) throw new Error('Выбери сегодняшнюю или прошедшую дату.');
  return day;
}
