// Changer ce numéro à chaque modification d'un fichier.
const VERSION = 'courses-v2';
const FICHIERS = ['./', './index.html', './style.css', './app.js', './logique.js', './manifest.webmanifest', './icon.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  // « reload » : sans cela, le cache HTTP de GitHub Pages peut fournir l'ancienne version.
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  // Le domaine github.io est commun à tous vos dépôts : ne supprimer que nos caches.
  e.waitUntil(caches.keys().then(cles => Promise.all(
    cles.filter(c => c.startsWith('courses-') && c !== VERSION).map(c => caches.delete(c))
  )));
});

self.addEventListener('fetch', e => {
  e.respondWith(
    caches.open(VERSION)
      .then(c => c.match(e.request, { ignoreSearch: true }))
      .then(reponse => reponse ?? fetch(e.request))
  );
});
