// stats.js — 物件から相場を出す・色分けの値を出す
var Stats = (function () {
  var LIMIT = 110000; // 家賃の上限（月の合計・円）＝12/3 に決めた「家賃は11万まで」
  var MADORI = ['1R', '1K', '1DK', '1LDK', '2K', '2DK', '2LDK', '3K', '3DK', '3LDK', '4DK', '4LDK', '5LDK以上', 'その他'];
  var madori = ''; // 相場を出す間取り（空＝全部）

  function yen(v) { var n = Number(v); return isFinite(n) && n > 0 ? n : 0; }
  // 月の合計＝家賃＋管理費＋駐車場代
  function total(b) { return yen(b.yachin) + yen(b.kanri) + yen(b.chusha); }
  function mkey(b) { return b.city && b.machi ? b.city + ':' + b.machi : ''; }

  // 相場に数える物件（家賃が入っているもの・間取りのしぼり込みに合うもの）
  function samples() {
    return Api.S.bukken.filter(function (b) { return yen(b.yachin) && (!madori || b.madori === madori); });
  }

  function summarize(list) {
    if (!list.length) return { n: 0 };
    var ts = list.map(total), sum = 0;
    ts.forEach(function (t) { sum += t; });
    return { n: list.length, avg: Math.round(sum / list.length), min: Math.min.apply(null, ts), max: Math.max.apply(null, ts) };
  }

  // 町ごと・市町村ごとにまとめる → { 町キー: {n, avg, min, max} }
  function byMachi() {
    var g = {};
    samples().forEach(function (b) { var k = mkey(b); if (k) (g[k] = g[k] || []).push(b); });
    var out = {};
    Object.keys(g).forEach(function (k) { out[k] = summarize(g[k]); });
    return out;
  }
  function byCity() {
    var g = {};
    samples().forEach(function (b) { if (b.city) (g[b.city] = g[b.city] || []).push(b); });
    var out = {};
    Object.keys(g).forEach(function (k) { out[k] = summarize(g[k]); });
    return out;
  }
  // 1つの町を、間取りごとに（町のシート用・間取りのしぼり込みは無視して全部出す）
  function machiByMadori(key) {
    var g = {};
    Api.S.bukken.forEach(function (b) { if (mkey(b) === key && yen(b.yachin)) (g[b.madori || '間取り不明'] = g[b.madori || '間取り不明'] || []).push(b); });
    return Object.keys(g).sort(function (a, b) { return MADORI.indexOf(a) - MADORI.indexOf(b); }).map(function (m) {
      var s = summarize(g[m]);
      s.madori = m;
      return s;
    });
  }

  // 色分けの値。measure＝'none'／'souba'（相場）／'bal'（✓の起点の遠いほう）／'k:起点id'
  function value(measure, key, soubaMap) {
    if (measure === 'souba') return soubaMap[key] ? soubaMap[key].avg : null;
    var t = Api.S.jikan[key];
    if (!t) return null;
    if (measure === 'bal') {
      var ks = Api.S.kiten.filter(function (k) { return k.bal; }), mx = null;
      for (var i = 0; i < ks.length; i++) {
        var v = t[ks[i].id];
        if (v == null) return null;
        if (mx == null || v > mx) mx = v;
      }
      return mx;
    }
    if (measure.indexOf('k:') === 0) { var x = t[measure.slice(2)]; return x == null ? null : x; }
    return null;
  }

  var TIME_STEPS = [[10, '#4fbf85'], [20, '#a3d977'], [30, '#e6dc6b'], [40, '#f4b860'], [50, '#ec8a78'], [1e9, '#c56a92']];
  var YEN_STEPS = [[70000, '#4fbf85'], [90000, '#c3df74'], [110000, '#f4b860'], [1e12, '#ec8a78']];
  function color(measure, v) {
    if (v == null) return null;
    var steps = measure === 'souba' ? YEN_STEPS : TIME_STEPS;
    for (var i = 0; i < steps.length; i++) if (v <= steps[i][0]) return steps[i][1];
    return null;
  }
  function legend(measure) {
    if (measure === 'souba') return [['#4fbf85', '〜7万'], ['#c3df74', '〜9万'], ['#f4b860', '〜11万'], ['#ec8a78', '11万超']];
    if (measure === 'none') return [];
    return [['#4fbf85', '〜10分'], ['#a3d977', '〜20'], ['#e6dc6b', '〜30'], ['#f4b860', '〜40'], ['#ec8a78', '〜50'], ['#c56a92', '50分超']];
  }

  function measures() {
    var out = [['bal', '実家の遠いほう（✓の起点）'], ['souba', '相場（月の合計）']];
    Api.S.kiten.forEach(function (k) { out.push(['k:' + k.id, k.name + 'まで']); });
    out.push(['none', '色分けなし']);
    return out;
  }

  return {
    LIMIT: LIMIT, MADORI: MADORI, total: total, mkey: mkey, byMachi: byMachi, byCity: byCity, machiByMadori: machiByMadori,
    value: value, color: color, legend: legend, measures: measures,
    madori: function () { return madori; }, setMadori: function (m) { madori = m || ''; }
  };
})();
