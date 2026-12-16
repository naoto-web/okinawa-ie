// mapview.js — 地図（MapLibre）。下地＝地理院の淡色地図、その上に町の区切り（色分け）・物件のピン・起点
var MapView = (function () {
  var map = null, loaded = false, waitFns = [];
  var measure = 'bal', photoOn = false, pickFn = null;
  var pins = [], kpins = [], tlabels = [], mpins = [];
  var EMPTY = { type: 'FeatureCollection', features: [] };
  // お店の印は、このズームより大きくしたときだけ。出す・出さないはこのスマホに覚える（小さい設定なので localStorage）
  var SHOP_ZOOM = 14, shopsOn = true;
  try { shopsOn = localStorage.getItem('iesagashi_shops') !== '0'; } catch (e) { console.warn(e); }

  function init() {
    if (map) return;
    var rb = Geo.rangeBounds();
    map = new maplibregl.Map({
      container: 'map',
      style: {
        version: 8,
        sources: {
          pale: { type: 'raster', tileSize: 256, minzoom: 5, maxzoom: 18, tiles: ['https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png'] },
          photo: { type: 'raster', tileSize: 256, minzoom: 2, maxzoom: 18, tiles: ['https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg'] },
          city: { type: 'geojson', data: OKI.cities },
          machi: { type: 'geojson', data: EMPTY },
          shops: { type: 'geojson', data: Shops.geojson() }
        },
        layers: [
          { id: 'sea', type: 'background', paint: { 'background-color': '#d7ebf7' } },
          { id: 'pale', type: 'raster', source: 'pale' },
          { id: 'photo', type: 'raster', source: 'photo', layout: { visibility: 'none' } },
          { id: 'machi-fill', type: 'fill', source: 'machi', paint: { 'fill-color': ['to-color', ['get', 'col']], 'fill-opacity': 0.5 } },
          {
            id: 'machi-line', type: 'line', source: 'machi',
            paint: { 'line-color': '#66758a', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.25, 13, 1.1] }
          },
          {
            id: 'city-line', type: 'line', source: 'city',
            paint: { 'line-color': '#3a4757', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1, 13, 2.4] }
          },
          {
            id: 'machi-sel', type: 'line', source: 'machi', filter: ['==', ['get', 'key'], ''],
            paint: { 'line-color': '#0b7fab', 'line-width': 3.5 }
          },
          // 近くのお店（大きくしたときだけ・「お店」ボタンで消せる）
          {
            id: 'shops', type: 'circle', source: 'shops', minzoom: SHOP_ZOOM, layout: { visibility: shopsOn ? 'visible' : 'none' },
            paint: {
              'circle-color': ['match', ['get', 'k'], 'c', Shops.color('c'), 's', Shops.color('s'), Shops.color('d')],
              'circle-radius': ['interpolate', ['linear'], ['zoom'], SHOP_ZOOM, 4, 17, 7],
              'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5
            }
          }
        ]
      },
      bounds: [[rb[0], rb[1]], [rb[2], rb[3]]], fitBoundsOptions: { padding: 20 },
      minZoom: 7, maxZoom: 18, dragRotate: false, pitchWithRotate: false, attributionControl: false
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.AttributionControl({
      compact: true,
      customAttribution: '地図・写真：地理院タイル／町の区切り：国勢調査（Geoshape）／車の時間・お店：© OpenStreetMap contributors'
    }), 'bottom-left');
    var attrib = document.querySelector('#map .maplibregl-ctrl-attrib');
    if (attrib) { attrib.classList.remove('maplibregl-compact-show'); attrib.removeAttribute('open'); }
    map.on('load', function () {
      loaded = true;
      waitFns.splice(0).forEach(function (f) { f(); });
    });
    map.on('click', function (e) {
      var tg = e.originalEvent && e.originalEvent.target;
      if (tg && tg.closest && tg.closest('.pin, .kpin, .mpin')) return;
      if (pickFn) { donePick([e.lngLat.lng, e.lngLat.lat]); return; }
      // お店の印を押したら、名前を出す（押しやすいように少し広めに拾う）
      if (shopsOn && map.getZoom() >= SHOP_ZOOM) {
        var p = e.point, s = map.queryRenderedFeatures([[p.x - 8, p.y - 8], [p.x + 8, p.y + 8]], { layers: ['shops'] });
        if (s.length) {
          var sp = s[0].properties, at = s[0].geometry.coordinates;
          var url = 'https://www.google.com/maps/search/?api=1&query=' + at[1] + ',' + at[0];
          new maplibregl.Popup({ closeButton: false, offset: 8 }).setLngLat(at)
            .setHTML('<div class="shoppop">' + UI.esc(Shops.label(sp.k)) + '<br><b>' + UI.esc(sp.n) + '</b><br><a href="' + url + '" target="_blank" rel="noopener">Googleマップ</a></div>')
            .addTo(map);
          return;
        }
      }
      var f = map.queryRenderedFeatures(e.point, { layers: ['machi-fill'] });
      if (f.length) Machi.open(f[0].properties.key);
    });
    map.on('zoom', showLabels);
    map.on('zoom', shopKey);
    shopKey();
    map.on('zoomend', spread);
    map.on('error', function (e) { if (e && e.error) console.warn(e.error); });
  }

  function whenLoaded(f) { if (loaded) f(); else waitFns.push(f); }

  // ---- 色分け・ピンを描き直す ----
  function refresh() {
    if (!map) return;
    whenLoaded(function () {
      var souba = Stats.byMachi();
      map.getSource('machi').setData({
        type: 'FeatureCollection',
        features: Geo.towns().map(function (t) {
          // ナシの市町村は、色分けに関係なく灰色
          var col = Api.rankOf(t.code) === 'ナシ' ? '#7d8791' : Stats.color(measure, Stats.value(measure, t.key, souba));
          return { type: 'Feature', properties: { key: t.key, col: col || 'rgba(0,0,0,0)' }, geometry: t.geom };
        })
      });
      drawLegend();
      drawPins();
      drawKiten();
      drawMarks();
      drawTownLabels(souba);
    });
  }

  function drawLegend() {
    var lg = Stats.legend(measure), el = UI.$('legend');
    el.hidden = !lg.length;
    el.innerHTML = lg.map(function (x) { return '<span><i style="background:' + x[0] + '"></i>' + UI.esc(x[1]) + '</span>'; }).join('') +
      (measure === 'site' ? '<small>' + UI.esc(Stats.siteName() + '・' + Stats.siteMadori()) + '</small>' :
        measure !== 'souba' && lg.length ? '<small>渋滞なしの目安</small>' : '');
  }

  function clear(list) { list.splice(0).forEach(function (m) { m.remove(); }); }

  function drawPins() {
    clear(pins);
    Stats.shown().forEach(function (b) {
      if (b.lat == null || b.lng == null) return;
      // だれか1人でも×を付けた物件は地図に出さない（一覧には残る・12/16 Naoto）。評価のしぼり込みで×を選んだときだけ出す
      var h = b.hyoka || {}, ws = Object.keys(h).filter(function (w) { return h[w].m; });
      if (!Stats.hyoWantsX() && ws.some(function (w) { return h[w].m === '×'; })) return;
      if (!Stats.hyoOk(b)) return;
      var t = Stats.total(b), el = document.createElement('div');
      el.className = 'pin' + (!b.yachin ? ' wait' : t > Stats.LIMIT ? ' over' : '') + (b.st === '候補' ? ' cand' : '') + (b.approx ? ' approx' : '') + (ws.length ? ' rated' : '');
      // 評価済みは、金額の右に「N◎ひ○」
      el.innerHTML = UI.esc(b.yachin ? String(Math.round(t / 1000) / 10) : '？') + (ws.length ? '<span class="pm">' + ws.map(function (w) {
        return UI.esc((Api.name(w) || w).slice(0, 1)) + UI.esc(h[w].m);
      }).join('') + '</span>' : '');
      el.addEventListener('click', function (ev) { ev.stopPropagation(); Bukken.open(b.id); });
      var mk = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([b.lng, b.lat]).addTo(map);
      // ずらすときに場所を取る順：候補→評価済み→そのほか
      mk._rank = b.st === '候補' ? 0 : ws.length ? 1 : 2;
      pins.push(mk);
    });
    spread();
  }

  // 重なったピンを、押せるようにまわりの空いている所へずらす（12/16 Naoto「近すぎるとタップしづらい」）
  // ずらすのは最大まで拡大したときだけ（Naoto「最大で大きくしたときに押せるぐらいでいい」）。それ以外は本当の場所のまま
  // 画面の上での重なりを見るので、ズームを変えるたびにやり直す。遠くまで空きがなければ重ねたまま
  function spread() {
    if (!pins.length) return;
    if (map.getZoom() < map.getMaxZoom() - 0.5) {
      pins.forEach(function (m) { m.setOffset([0, 0]); m.getElement().classList.remove('moved'); });
      return;
    }
    var boxes = [], R = 24, GAP = 3;
    var order = pins.slice().sort(function (a, b) { return a._rank - b._rank; });
    function hit(x, y, w, h) {
      for (var i = 0; i < boxes.length; i++) {
        var q = boxes[i];
        if (x < q[0] + q[2] + GAP && x + w + GAP > q[0] && y < q[1] + q[3] + GAP && y + h + GAP > q[1]) return true;
      }
      return false;
    }
    order.forEach(function (m) {
      // 地図のタブが隠れているときは大きさが0になる＝だいたいの大きさで計算（タブを開いたときに resize でやり直す）
      var el = m.getElement(), w = el.offsetWidth || 44, h = el.offsetHeight || 22, p = map.project(m.getLngLat());
      var tries = [[0, 0]];
      for (var r = 1; r <= 4; r++) {
        var n = 6 * r;
        for (var k = 0; k < n; k++) {
          var a = -Math.PI / 2 + 2 * Math.PI * k / n;
          tries.push([Math.round(Math.cos(a) * r * R * 1.4), Math.round(Math.sin(a) * r * R)]);
        }
      }
      var got = null;
      for (var i = 0; i < tries.length; i++) {
        var x = p.x + tries[i][0] - w / 2, y = p.y + tries[i][1] - h;
        if (!hit(x, y, w, h)) { got = tries[i]; boxes.push([x, y, w, h]); break; }
      }
      if (!got) got = [0, 0];
      m.setOffset(got);
      el.classList.toggle('moved', got[0] !== 0 || got[1] !== 0);
    });
  }

  function drawKiten() {
    clear(kpins);
    Api.S.kiten.forEach(function (k) {
      var el = document.createElement('div');
      el.className = 'kpin';
      el.textContent = '★' + k.name;
      kpins.push(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([k.lng, k.lat]).addTo(map));
    });
  }

  // 2人が町に付けた評価を、町のまん中の下に「N◎ ひ○」で出す（メモだけなら📝）。押すと町のシート
  function marked(key) {
    var memo = Api.S.memo[key] || {};
    return Object.keys(memo).filter(function (w) { return memo[w].m || memo[w].memo; });
  }
  function drawMarks() {
    clear(mpins);
    Object.keys(Api.S.memo).forEach(function (key) {
      var t = Geo.town(key), ws = marked(key), memo = Api.S.memo[key];
      if (!t || !ws.length) return;
      var ms = ws.map(function (w) { return memo[w].m; });
      var el = document.createElement('div');
      el.className = 'mpin' + (ms.indexOf('◎') >= 0 ? ' good' : '') + (ms.every(function (m) { return m === '×'; }) ? ' bad' : '');
      el.innerHTML = ws.map(function (w) {
        return '<span>' + UI.esc((Api.name(w) || w).slice(0, 1)) + '<b>' + UI.esc(memo[w].m || '📝') + '</b></span>';
      }).join('');
      el.addEventListener('click', function (ev) { ev.stopPropagation(); Machi.open(key); });
      mpins.push(new maplibregl.Marker({ element: el, anchor: 'top', offset: [0, 4] }).setLngLat(t.c).addTo(map));
    });
  }

  // 相場の色分けのときは、物件がある町に「町名 平均（件数）」を出す
  function drawTownLabels(souba) {
    clear(tlabels);
    // サイトの相場のときは、市町村のまん中に「市町村名 金額」を出す
    if (measure === 'site') {
      Geo.rangeCities().forEach(function (c) {
        var v = Stats.siteVal(c.id), el = document.createElement('div');
        el.className = 'tlabel';
        el.textContent = c.n + ' ' + (v == null ? '—' : UI.man(v));
        tlabels.push(new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([(c.b[0] + c.b[2]) / 2, (c.b[1] + c.b[3]) / 2]).addTo(map));
      });
      return;
    }
    if (measure !== 'souba') return;
    Object.keys(souba).forEach(function (key) {
      var t = Geo.town(key);
      if (!t) return;
      var el = document.createElement('div');
      el.className = 'tlabel';
      el.textContent = t.n + ' ' + UI.man(souba[key].avg) + '（' + souba[key].n + '件）';
      // 評価の印がある町は、印の下にずらす
      tlabels.push(new maplibregl.Marker({ element: el, anchor: 'top', offset: [0, marked(key).length ? 30 : 0] }).setLngLat(t.c).addTo(map));
    });
    showLabels();
  }
  function showLabels() {
    var on = measure === 'site' || map.getZoom() >= 11;
    tlabels.forEach(function (m) { m.getElement().style.display = on ? '' : 'none'; });
  }

  function setMeasure(m) { measure = m; refresh(); }

  // ---- 場所を選ぶ（物件・起点）----
  function pick(text, at, fn) {
    UI.show('map');
    UI.closeSheet();
    UI.$('pickText').textContent = text;
    UI.$('pickBar').hidden = false;
    UI.$('fab').hidden = true;
    pickFn = fn;
    if (at) whenLoaded(function () { map.easeTo({ center: at, zoom: Math.max(map.getZoom(), 14), duration: 300 }); });
  }
  function donePick(at) {
    var f = pickFn;
    pickFn = null;
    UI.$('pickBar').hidden = true;
    UI.$('fab').hidden = false;
    if (f) f(at);
  }
  function cancelPick() { donePick(null); }

  // シートが開いているときは、シートにかくれない所に映す（スマホ＝下から出る／PC＝右に出る）
  function sheetCover() {
    var sh = UI.$('sheet');
    if (sh.hidden) return 0;
    if (UI.wide()) return Math.min(sh.offsetWidth, map.getContainer().clientWidth * 0.6);
    return Math.min(sh.offsetHeight, map.getContainer().clientHeight * 0.7);
  }
  function focus(at, zoom) {
    whenLoaded(function () {
      map.resize();
      var c = sheetCover(), off = UI.wide() ? [-c / 2, 0] : [0, -c / 2];
      map.easeTo({ center: at, zoom: Math.max(map.getZoom(), zoom || 14), duration: 400, offset: off });
    });
  }
  function fitTown(key) {
    var t = Geo.town(key);
    if (!t) return;
    whenLoaded(function () {
      map.resize();
      var c = sheetCover(), pad = UI.wide()
        ? { top: 50, bottom: 40, left: 40, right: 40 + c }
        : { top: 50, bottom: 24 + c, left: 40, right: 40 };
      map.fitBounds([[t.b[0], t.b[1]], [t.b[2], t.b[3]]], { padding: pad, maxZoom: 15, duration: 400 });
    });
  }
  function selectTown(key) { whenLoaded(function () { map.setFilter('machi-sel', ['==', ['get', 'key'], key || '']); }); }
  function fitAll() {
    var b = Geo.rangeBounds();
    whenLoaded(function () { map.resize(); map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 20, duration: 400 }); });
  }

  // お店の印：ボタンの色と、色の見方（大きくしているときだけ）
  function shopKey() {
    UI.$('btnShops').classList.toggle('on', shopsOn);
    var el = UI.$('shopKey'), show = shopsOn && map && map.getZoom() >= SHOP_ZOOM;
    el.hidden = !show;
    if (show && !el.innerHTML) {
      el.innerHTML = Shops.KINDS.map(function (k) { return '<span><i style="background:' + k[3] + '"></i>' + k[2] + '</span>'; }).join('');
    }
  }
  function toggleShops() {
    shopsOn = !shopsOn;
    try { localStorage.setItem('iesagashi_shops', shopsOn ? '1' : '0'); } catch (e) { console.warn(e); }
    whenLoaded(function () { map.setLayoutProperty('shops', 'visibility', shopsOn ? 'visible' : 'none'); });
    shopKey();
    if (shopsOn && map.getZoom() < SHOP_ZOOM) UI.toast('地図を大きくすると、お店の印が出ます');
  }

  function togglePhoto() {
    photoOn = !photoOn;
    whenLoaded(function () {
      map.setLayoutProperty('photo', 'visibility', photoOn ? 'visible' : 'none');
      map.setPaintProperty('machi-fill', 'fill-opacity', photoOn ? 0.3 : 0.5);
      map.setPaintProperty('machi-line', 'line-color', photoOn ? '#ffffff' : '#66758a');
      map.setPaintProperty('city-line', 'line-color', photoOn ? '#ffffff' : '#3a4757');
    });
    return photoOn;
  }

  function resize() { if (map) { map.resize(); if (loaded) spread(); } }

  return {
    init: init, refresh: refresh, setMeasure: setMeasure, measure: function () { return measure; },
    pick: pick, cancelPick: cancelPick, picking: function () { return !!pickFn; },
    focus: focus, fitTown: fitTown, selectTown: selectTown, fitAll: fitAll, togglePhoto: togglePhoto, toggleShops: toggleShops, resize: resize
  };
})();
