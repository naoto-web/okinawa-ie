// geo.js — 町の形（沖縄地図クイズと同じデータ）を読んで、「この場所はどの町か」を答える
// 町キー＝「市町村コード:町名」（シートの「町」「町メモ」と同じ）
var Geo = (function () {
  // 相場と時間を出す範囲（那覇〜南部〜中部の沖縄市まで）。tools/build.py の RANGE と同じ
  var RANGE = ['47201', '47208', '47205', '47212', '47210', '47350', '47348', '47329', '47328', '47327',
    '47326', '47325', '47211', '47215', '47362'];
  var cities = OKI.cities.features, cityById = {};
  cities.forEach(function (f) { cityById[f.properties.id] = f; });
  var towns = [], byKey = {}, ready = false, waitFns = [];

  function bboxOf(geom) {
    var b = [180, 90, -180, -90];
    geom.coordinates.forEach(function (poly) {
      poly[0].forEach(function (p) {
        if (p[0] < b[0]) b[0] = p[0];
        if (p[1] < b[1]) b[1] = p[1];
        if (p[0] > b[2]) b[2] = p[0];
        if (p[1] > b[3]) b[3] = p[1];
      });
    });
    return b;
  }

  function inRing(ring, x, y) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function inGeom(geom, x, y) {
    return geom.coordinates.some(function (poly) {
      if (!inRing(poly[0], x, y)) return false;
      for (var i = 1; i < poly.length; i++) if (inRing(poly[i], x, y)) return false;
      return true;
    });
  }

  function loadOne(code) {
    return new Promise(function (ok, ng) {
      var s = document.createElement('script');
      s.src = 'data/machi/' + code + '.js';
      s.onload = function () { ok(); };
      s.onerror = function () { ng(new Error('町の地図を読み込めませんでした')); };
      document.head.appendChild(s);
    });
  }

  function load() {
    return Promise.all(RANGE.map(loadOne)).then(function () {
      RANGE.forEach(function (code) {
        var cityN = cityById[code].properties.n;
        OKI.machi[code].features.forEach(function (f) {
          var p = f.properties;
          var t = { key: code + ':' + p.id, code: code, cityN: cityN, id: p.id, n: p.n, y: p.y || '', c: p.c, p: p.p, f: p.f || [], geom: f.geometry, b: bboxOf(f.geometry) };
          towns.push(t);
          byKey[t.key] = t;
        });
      });
      ready = true;
      waitFns.splice(0).forEach(function (f) { f(); });
    });
  }
  function whenReady(f) { if (ready) f(); else waitFns.push(f); }

  // 場所 → { 町（範囲の中なら）, 市町村 }
  function find(lng, lat) {
    for (var i = 0; i < towns.length; i++) {
      var t = towns[i];
      if (lng < t.b[0] || lng > t.b[2] || lat < t.b[1] || lat > t.b[3]) continue;
      if (inGeom(t.geom, lng, lat)) return { town: t, code: t.code, cityN: t.cityN };
    }
    for (var j = 0; j < cities.length; j++) {
      var p = cities[j].properties;
      if (lng < p.b[0] || lng > p.b[2] || lat < p.b[1] || lat > p.b[3]) continue;
      if (inGeom(cities[j].geometry, lng, lat)) return { town: null, code: p.id, cityN: p.n };
    }
    return { town: null, code: '', cityN: '' };
  }

  function rangeCities() { return RANGE.map(function (c) { return { id: c, n: cityById[c].properties.n, b: cityById[c].properties.b }; }); }
  function townsOf(code) { return towns.filter(function (t) { return t.code === code; }); }
  function rangeBounds() {
    var b = [180, 90, -180, -90];
    RANGE.forEach(function (c) {
      var x = cityById[c].properties.b;
      b[0] = Math.min(b[0], x[0]); b[1] = Math.min(b[1], x[1]); b[2] = Math.max(b[2], x[2]); b[3] = Math.max(b[3], x[3]);
    });
    return b;
  }

  return {
    load: load, whenReady: whenReady, find: find, town: function (k) { return byKey[k]; }, towns: function () { return towns; },
    rangeCities: rangeCities, townsOf: townsOf, rangeBounds: rangeBounds, cities: cities,
    inRange: function (code) { return RANGE.indexOf(code) >= 0; }
  };
})();
