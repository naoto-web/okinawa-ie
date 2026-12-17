// shops.js — 近くのお店（コンビニ・スーパー・ドラッグストア）。データは data/shops.js（tools/shops.py が OpenStreetMap から作る）
// 物件のシートに「いちばん近いお店」を種類ごとに2件、地図には大きくしたときだけ印を出す（12/16 Naoto）
var Shops = (function () {
  var KINDS = [['c', '🏪', 'コンビニ', '#2e9e5b'], ['s', '🛒', 'スーパー', '#e07b1f'], ['d', '💊', 'ドラッグストア', '#8a4fbf']];
  var EACH = 2, MAX_M = 2000;
  var list = (window.SHOPS && SHOPS.list) || [];

  // 2点の距離（m）。沖縄の中だけなので平面で近似
  function dist(lat1, lng1, lat2, lng2) {
    var x = (lng2 - lng1) * 111320 * Math.cos((lat1 + lat2) / 2 * Math.PI / 180), y = (lat2 - lat1) * 110570;
    return Math.sqrt(x * x + y * y);
  }
  function near(lat, lng, k) {
    var out = [];
    list.forEach(function (s) {
      if (s[0] !== k || Math.abs(s[3] - lat) > 0.02 || Math.abs(s[2] - lng) > 0.025) return;
      var d = dist(lat, lng, s[3], s[2]);
      if (d <= MAX_M) out.push({ name: s[1], lng: s[2], lat: s[3], d: d });
    });
    out.sort(function (a, b) { return a.d - b.d; });
    return out.slice(0, EACH);
  }
  function meter(d) { return d < 1000 ? Math.round(d / 10) * 10 + 'm' : (Math.round(d / 100) / 10) + 'km'; }

  // 物件のシートに入れる「近くのお店」
  function html(b) {
    if (b.lat == null || b.lng == null || !list.length) return '';
    var rows = KINDS.map(function (k) {
      var ns = near(Number(b.lat), Number(b.lng), k[0]);
      var body = ns.length ? ns.map(function (s) {
        var url = 'https://www.google.com/maps/search/?api=1&query=' + s.lat + ',' + s.lng;
        return '<a href="' + url + '" target="_blank" rel="noopener">' + UI.esc(s.name) + '</a> <b>' + meter(s.d) + '</b>';
      }).join('<br>') : '<span class="na">' + meter(MAX_M) + '以内に見つかりません</span>';
      return '<li><span class="sk">' + k[1] + ' ' + k[2] + '</span><span class="sv">' + body + '</span></li>';
    }).join('');
    return '<h3 class="sec">近くのお店 <small>直線の距離' + (b.approx ? '・<b class="warn">だいたいの場所（丁目か町のまん中）から測った目安</b>' : '') + '</small></h3>' +
      '<ul class="shops">' + rows + '</ul>' +
      '<p class="hint">地図のデータ（OpenStreetMap）にあるお店だけ。載っていない店や閉店した店もあります。</p>';
  }

  // 地図に出す点（種類 k で色を変える）
  function geojson() {
    return {
      type: 'FeatureCollection',
      features: list.map(function (s) {
        return { type: 'Feature', properties: { k: s[0], n: s[1] }, geometry: { type: 'Point', coordinates: [s[2], s[3]] } };
      })
    };
  }
  function color(k) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0] === k) return KINDS[i][3]; return '#666'; }
  function label(k) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0] === k) return KINDS[i][1] + ' ' + KINDS[i][2]; return ''; }

  return { KINDS: KINDS, html: html, geojson: geojson, color: color, label: label, at: (window.SHOPS && SHOPS.at) || '' };
})();
