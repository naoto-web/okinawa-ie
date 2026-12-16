// ui.js — 画面の切り替えと小さい道具
var UI = (function () {
  var TABS = ['map', 'list', 'kurabe', 'settei'];
  var toastTimer = null, tab = 'map', onShow = {};

  function $(id) { return document.getElementById(id); }

  function show(name) {
    tab = name;
    TABS.forEach(function (v) { $('view-' + v).hidden = v !== name; });
    document.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === name); });
    $('fab').hidden = name === 'settei';
    if (onShow[name]) onShow[name]();
  }
  function current() { return tab; }
  // PCの並び（style.css の @media (min-width: 900px) と同じ境目）
  var wideMq = window.matchMedia('(min-width: 900px)');
  function wide() { return wideMq.matches; }
  function whenShown(name, f) { onShow[name] = f; }
  function rerender() { if (onShow[tab]) onShow[tab](); }

  function toast(msg, ms) {
    var t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, ms || 4000);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function comma(n) { return Number(n).toLocaleString('ja-JP'); }
  // 円 → 「8.4万」
  function man(yen) {
    if (!yen) return '—';
    var m = Math.round(yen / 1000) / 10;
    return m + '万';
  }

  // 下から出るシート（物件・町のくわしい中身）
  var sheetKind = null;
  function openSheet(html, kind) {
    $('sheetBody').innerHTML = html;
    $('sheet').hidden = false;
    $('sheet').scrollTop = 0;
    sheetKind = kind || null;
  }
  function closeSheet() { $('sheet').hidden = true; $('sheetBody').innerHTML = ''; sheetKind = null; }
  function sheetIs() { return sheetKind; }

  function opts(list, cur) {
    return list.map(function (o) {
      var v = typeof o === 'string' ? o : o[0], t = typeof o === 'string' ? o : o[1];
      return '<option value="' + esc(v) + '"' + (String(cur == null ? '' : cur) === String(v) ? ' selected' : '') + '>' + esc(t) + '</option>';
    }).join('');
  }

  return {
    $: $, show: show, current: current, wide: wide, whenShown: whenShown, rerender: rerender, toast: toast, esc: esc, comma: comma, man: man,
    openSheet: openSheet, closeSheet: closeSheet, sheetIs: sheetIs, opts: opts
  };
})();
