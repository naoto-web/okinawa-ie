// stats.js — 物件から相場を出す・色分けの値を出す
var Stats = (function () {
  var LIMIT = 110000; // 家賃の上限（月の合計・円）＝12/3 に決めた「家賃は11万まで」
  var MADORI = ['1R', '1K', '1DK', '1LDK', '2K', '2DK', '2LDK', '3K', '3DK', '3LDK', '4DK', '4LDK', '5LDK以上', 'その他'];
  var madori = ''; // 相場を出す間取り（空＝全部）

  function yen(v) { var n = Number(v); return isFinite(n) && n > 0 ? n : 0; }
  // 月の合計＝家賃＋管理費＋駐車場代
  function total(b) { return yen(b.yachin) + yen(b.kanri) + yen(b.chusha); }
  function mkey(b) { return b.city && b.machi ? b.city + ':' + b.machi : ''; }

  // 画面に出す物件。月の合計が HIDE 以上のものはどこにも出さない（シートには残る）＝12/15 Naoto「15万以上は外す」
  var HIDE = 150000;
  // 部屋が1つの間取りも出さない（寝室とNaotoの仕事部屋を分ける＝2LDKが下限・12/16 Naoto）。「候補」にしたものだけは出す
  var HIDE_MADORI = ['1R', '1K', '1DK', '1LDK'];
  function hidden(b) {
    if (yen(b.yachin) && total(b) >= HIDE) return true;
    return HIDE_MADORI.indexOf(b.madori) >= 0 && b.st !== '候補';
  }
  function shown() {
    return Api.S.bukken.filter(function (b) { return !hidden(b); });
  }
  // ---- 2人の評価でしぼる（地図と一覧で共通・12/16 Naoto「複数チェック・チェックなしも」）----
  // hyoF[人] ＝ 選んだ印の一覧（'◎','○','△','×','未'＝まだ付けていない）。空＝その人ではしぼらない。2人とも選んだら両方に合うもの
  var HYO_PEOPLE = ['naoto', 'hyoi'], HYO_MARKS = ['◎', '○', '△', '×', '未'];
  var hyoF = { naoto: [], hyoi: [] };
  function markOf(b, p) { var h = (b.hyoka || {})[p]; return h && h.m ? h.m : '未'; }
  function hyoOk(b) {
    return HYO_PEOPLE.every(function (p) { return !hyoF[p].length || hyoF[p].indexOf(markOf(b, p)) >= 0; });
  }
  function hyoToggle(p, m) {
    var a = hyoF[p], i = a.indexOf(m);
    if (i >= 0) a.splice(i, 1); else a.push(m);
  }
  function hyoClear() { hyoF.naoto = []; hyoF.hyoi = []; }
  function hyoCount() { return hyoF.naoto.length + hyoF.hyoi.length; }
  // ×を選んでいるときは、地図でも×の物件を出す（ふだんは×が1つでも付いたら地図に出さない）
  function hyoWantsX() { return hyoF.naoto.indexOf('×') >= 0 || hyoF.hyoi.indexOf('×') >= 0; }

  // しぼり込みの選択肢（出さない間取りは並べない）
  var MADORI_SHOWN = MADORI.filter(function (m) { return HIDE_MADORI.indexOf(m) < 0; });

  // 相場に数える物件（家賃が入っているもの・間取りのしぼり込みに合うもの）
  function samples() {
    return shown().filter(function (b) { return yen(b.yachin) && (!madori || b.madori === madori); });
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
    shown().forEach(function (b) { if (mkey(b) === key && yen(b.yachin)) (g[b.madori || '間取り不明'] = g[b.madori || '間取り不明'] || []).push(b); });
    return Object.keys(g).sort(function (a, b) { return MADORI.indexOf(a) - MADORI.indexOf(b); }).map(function (m) {
      var s = summarize(g[m]);
      s.madori = m;
      return s;
    });
  }

  // ---- サイトの相場（不動産サイトの「家賃相場」ページの数字・市町村ごと）----
  var SITE_COLS = ['2DK', '2LDK', '3LDK']; // 町くらべの表に並べる間取り
  // 見る間取り。しぼり込みが「全部」のときは 2LDK（2人＋仕事部屋の目安）
  function siteMadori() { return madori || '2LDK'; }
  function siteOf(code) { return Api.S.site ? Api.S.site[code] : null; }
  function siteVal(code, md) {
    var s = siteOf(code), v = s && s.m ? s.m[md || siteMadori()] : null;
    return v == null ? null : v;
  }
  function hasSite() { return !!Api.S.site && Object.keys(Api.S.site).length > 0; }
  function siteName() {
    var ks = Object.keys(Api.S.site || {});
    return ks.length ? Api.S.site[ks[0]].site : '';
  }

  // 色分けの値。measure＝'none'／'souba'（自分たちの物件の相場）／'site'（サイトの相場）／'bal'（✓の起点の遠いほう）／'k:起点id'
  function value(measure, key, soubaMap) {
    if (measure === 'souba') return soubaMap[key] ? soubaMap[key].avg : null;
    if (measure === 'site') return siteVal(key.split(':')[0]);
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
    var steps = measure === 'souba' || measure === 'site' ? YEN_STEPS : TIME_STEPS;
    for (var i = 0; i < steps.length; i++) if (v <= steps[i][0]) return steps[i][1];
    return null;
  }
  function legend(measure) {
    if (measure === 'souba' || measure === 'site') return [['#4fbf85', '〜7万'], ['#c3df74', '〜9万'], ['#f4b860', '〜11万'], ['#ec8a78', '11万超']];
    if (measure === 'none') return [];
    return [['#4fbf85', '〜10分'], ['#a3d977', '〜20'], ['#e6dc6b', '〜30'], ['#f4b860', '〜40'], ['#ec8a78', '〜50'], ['#c56a92', '50分超']];
  }

  function measures() {
    var out = [['bal', '実家の遠いほう（✓の起点）'], ['souba', '相場（入れた物件）']];
    if (hasSite()) out.push(['site', 'サイトの相場（市町村）']);
    Api.S.kiten.forEach(function (k) { out.push(['k:' + k.id, k.name + 'まで']); });
    out.push(['none', '色分けなし']);
    return out;
  }

  return {
    HYO_PEOPLE: HYO_PEOPLE, HYO_MARKS: HYO_MARKS, hyoF: hyoF, hyoOk: hyoOk, hyoToggle: hyoToggle, hyoClear: hyoClear, hyoCount: hyoCount, hyoWantsX: hyoWantsX,
    LIMIT: LIMIT, HIDE: HIDE, shown: shown, MADORI: MADORI, MADORI_SHOWN: MADORI_SHOWN, total: total, mkey: mkey, byMachi: byMachi, byCity: byCity, machiByMadori: machiByMadori,
    SITE_COLS: SITE_COLS, siteMadori: siteMadori, siteOf: siteOf, siteVal: siteVal, hasSite: hasSite, siteName: siteName,
    value: value, color: color, legend: legend, measures: measures,
    madori: function () { return madori; }, setMadori: function (m) { madori = m || ''; }
  };
})();
