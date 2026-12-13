const CACHE = 'dopamine-local-v17';
const ASSETS = [
  './', './index.html', './manifest.json', './icon.svg', './storage.js',
  './journal-db.js', './ledger.js', './dreams-ui.js', './habits.js', './today.js', './tasks-ui.js', './planner-ui.js', './habit-ui.js', './diary-ui.js', './plans.js', './plans-ui.js', './books-ui.js', './activities.js', './activity-ui.js', './workouts-ui.js', './hobbies-ui.js', './meals.js', './meals-ui.js', './care.js', './care-ui.js', './cycle.js', './cycle-ui.js', './finance.js', './finance-ui.js', './payments-ui.js', './theme.css'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('dopamine-local-') && key !== CACHE)
    .map(key => caches.delete(key)))));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  if (request.mode === 'navigate') {
    event.respondWith(caches.open(CACHE).then(async cache => {
      const home = await cache.match('./index.html');
      return home || fetch(request);
    }));
    return;
  }
  event.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(request);
    return cached || fetch(request);
  }));
});
