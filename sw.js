// sw.js — ホーム画面アプリ用。いつもネットの最新を先に取り、つながらないときだけ前回の写しを出す
// 電波が弱くて返事が来ないときは、3秒待ったら前回の写しを出す
// 写しを取るのはこのアプリの画面のファイルだけ（地図のタイルとシートとの通信は素通し）
var CACHE = 'ie-v1';
var WAIT_MS = 3000;

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(new Promise(function (resolve) {
    var done = false;
    function give(res) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(res);
    }
    function fromCache(orElse) {
      caches.match(req).then(function (c) {
        if (c) give(c);
        else if (orElse) give(orElse());
      });
    }
    var timer = setTimeout(function () { fromCache(null); }, WAIT_MS);
    fetch(req, { cache: 'no-cache' }).then(function (res) {
      if (res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      give(res);
    }, function () {
      fromCache(function () { return Response.error(); });
    });
  }));
});
