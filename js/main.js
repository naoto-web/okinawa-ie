// main.js — 起動・タブ・地図まわりのボタン・インストールボタン・オフライン用の先読み
var Main = (function () {
  function fillSelects() {
    var ms = Stats.measures(), cur = MapView.measure();
    if (!ms.some(function (m) { return m[0] === cur; })) cur = 'bal';
    UI.$('selMeasure').innerHTML = UI.opts(ms, cur);
    UI.$('selMadori').innerHTML = UI.opts([['', '全部']].concat(Stats.MADORI_SHOWN), Stats.madori());
  }

  // 間取りのしぼり込みは、地図の相場・物件の一覧・町くらべで共通
  function setMadori(m) {
    Stats.setMadori(m);
    fillSelects();
    MapView.refresh();
    UI.rerender();
  }

  UI.whenShown('map', function () { MapView.resize(); });
  UI.whenShown('list', Bukken.render);
  UI.whenShown('kurabe', Machi.render);
  UI.whenShown('settei', Settei.render);

  document.querySelector('.tabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]');
    if (!b) return;
    if (MapView.picking()) MapView.cancelPick();
    UI.closeSheet();
    MapView.selectTown('');
    UI.show(b.dataset.tab);
  });
  UI.$('sheetClose').addEventListener('click', function () { UI.closeSheet(); MapView.selectTown(''); });
  UI.$('fab').addEventListener('click', function () {
    if (!Api.hasKey()) { UI.toast('先に合言葉を入れてください（設定タブ）'); UI.show('settei'); return; }
    Form.open(null);
  });
  UI.$('selMeasure').addEventListener('change', function (e) { MapView.setMeasure(e.target.value); });
  UI.$('selMadori').addEventListener('change', function (e) { setMadori(e.target.value); });
  UI.$('btnFit').addEventListener('click', function () { MapView.fitAll(); });
  UI.$('btnPhoto').addEventListener('click', function () { UI.$('btnPhoto').classList.toggle('on', MapView.togglePhoto()); });
  UI.$('btnShops').addEventListener('click', function () { MapView.toggleShops(); });
  UI.$('btnPickCancel').addEventListener('click', function () { MapView.cancelPick(); });

  // データが変わるたびに、地図・いまのタブ・開いているシートを描き直す
  var geoReady = false;
  Api.onChange(function () {
    if (!geoReady) return;
    fillSelects();
    MapView.refresh();
    if (UI.current() !== 'map') UI.rerender();
    Bukken.refreshOpen();
    Machi.refreshOpen();
  });

  // ---- 共有ボタンから来たURL（不動産サイトの物件ページで「共有 → 家探し」）----
  // manifest の share_target が ?st=題名&sx=文&su=URL を付けて開く。URLは sx に入ってくることも多い
  var shared = (function () {
    var q = new URLSearchParams(location.search), all = [q.get('su'), q.get('sx'), q.get('st')].filter(Boolean).join(' ');
    if (!all) return null;
    q.delete('su'); q.delete('sx'); q.delete('st');
    var rest = q.toString();
    history.replaceState(null, '', location.pathname + (rest ? '?' + rest : ''));
    var m = /https?:\/\/[^\s]+/.exec(all);
    return m ? m[0] : '';
  })();
  var started = false;
  function takeShared() {
    if (shared == null || !geoReady || !started) return;
    var url = shared;
    shared = null;
    if (!url) { UI.toast('共有された中にURLが見つかりませんでした'); return; }
    if (!Api.hasKey()) { UI.toast('先に合言葉を入れてください（設定タブ）'); return; }
    var had = Api.S.bukken.filter(function (b) { return b.url === url; })[0];
    if (had) { UI.toast('この物件はもう入っています'); UI.show('list'); if (had.yachin) Bukken.open(had.id); return; }
    Form.open(null, { url: url });
  }

  Geo.load().then(function () {
    geoReady = true;
    MapView.init();
    fillSelects();
    MapView.refresh();
    if (!Api.hasKey()) UI.show('settei');
    takeShared();
  }).catch(function (e) { UI.toast(String(e.message || e), 8000); });
  Api.start().then(function () { started = true; if (geoReady && !Api.hasKey()) UI.show('settei'); takeShared(); });

  // アプリに戻ってきたら最新を読む（もう1人が入れた物件を出す）
  var lastLoad = Date.now();
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !Api.hasKey() || Form.isOpen() || Date.now() - lastLoad < 60000) return;
    lastLoad = Date.now();
    Api.load().catch(function () {});
  });

  // ---- アプリとしてインストール（Pixel の Chrome は「ホーム画面に追加」だと誤判定するので、ページ内にボタンを置く）----
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    UI.$('btnInstall').hidden = false;
  });
  UI.$('btnInstall').addEventListener('click', function () {
    if (!deferred) return;
    deferred.prompt();
    deferred.userChoice.then(function () { deferred = null; UI.$('btnInstall').hidden = true; });
  });
  window.addEventListener('appinstalled', function () { UI.$('btnInstall').hidden = true; });

  // ---- オフライン：sw.js が見たファイルの写しを取る。初めて開いた回は写しが残らないので、あとからもう1回取りにいく ----
  // 🔴画面のファイルを足したら、ここにも足す
  var SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'css/style.css',
    'lib/maplibre-gl.css', 'lib/maplibre-gl.js', 'data/cities.js', 'data/shops.js',
    'js/ui.js', 'js/shops.js','js/api.js', 'js/geo.js', 'js/stats.js', 'js/mapview.js', 'js/bukken.js', 'js/form.js', 'js/machi.js', 'js/settei.js', 'js/main.js'];
  var isLocal = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || isLocal)) {
    navigator.serviceWorker.register('sw.js').then(function () {
      return navigator.serviceWorker.ready;
    }).then(function () {
      setTimeout(function () {
        var urls = SHELL.concat(Geo.rangeCities().map(function (c) { return 'data/machi/' + c.id + '.js'; }));
        (function step() {
          var u = urls.shift();
          if (!u || !navigator.onLine) return;
          fetch(u).then(step, step);
        })();
      }, 3000);
    }).catch(function (e) { console.warn('sw', e); });
  }

  return { setMadori: setMadori };
})();
