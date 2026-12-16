// machi.js — 町のくわしい中身（地図で町を押すと出るシート）と、🏘 町くらべ
var Machi = (function () {
  var MARKS = ['◎', '○', '△', '×'];
  var sort = 'n', openKey = null;

  function timeOf(key, kid) { var t = Api.S.jikan[key]; return t && t[kid] != null ? t[kid] : null; }
  function balOf(key) { return Stats.value('bal', key, {}); }

  // サイトの相場（市町村ごと）。町のシートには1行、町くらべには表で出す
  function siteCell(v) { return v == null ? '<td class="na">—</td>' : '<td><b class="' + (v > Stats.LIMIT ? 'over' : '') + '">' + UI.man(v) + '</b></td>'; }
  function rankChip(r) { return r ? '<span class="rk ' + (r === '本命' ? 'a' : r === 'あり' ? 'b' : 'c') + '">' + r + '</span>' : ''; }
  function siteNote() {
    return '<p class="hint">' + UI.esc(Stats.siteName()) + 'の家賃相場ページの数字です（マンション・掲載中の物件から出したもの）。管理費・駐車場代を含むかは書かれていないので、月の合計はこれより高くなるつもりで見てください。</p>';
  }
  function siteLine(code, cityN) {
    var s = Stats.siteOf(code);
    if (!Stats.hasSite()) return '';
    if (!s) return '<p class="info"><span class="k">サイトの相場</span>' + UI.esc(cityN) + 'は数字が載っていません</p>';
    return '<h3 class="sec">サイトの相場 <small>' + UI.esc(cityN) + '全体・' + UI.esc(s.site) + '</small></h3>' +
      '<table class="tbl"><tr>' + Stats.SITE_COLS.map(function (m) { return '<th>' + m + '</th>'; }).join('') + '</tr><tr>' +
      Stats.SITE_COLS.map(function (m) { return siteCell(Stats.siteVal(code, m)); }).join('') + '</tr></table>' +
      '<p class="hint">家賃だけの数字かもしれません（管理費・駐車場は別の見こみ）。<a href="' + UI.esc(s.url) + '" target="_blank" rel="noopener">元のページ</a>（' + UI.esc(s.at) + 'に読んだ）</p>';
  }
  function siteTable() {
    if (!Stats.hasSite()) return '';
    var md = Stats.madori(), cols = Stats.SITE_COLS.slice();
    if (md && cols.indexOf(md) < 0) cols.push(md);
    var key = Stats.siteMadori();
    var RO = { '本命': 0, 'あり': 1, '': 2, 'ナシ': 3 };
    var cs = Geo.rangeCities().slice().sort(function (a, b) {
      var ra = RO[Api.rankOf(a.id)], rb = RO[Api.rankOf(b.id)];
      if ((ra === 3) !== (rb === 3)) return ra - rb; // ナシは下へ
      var va = Stats.siteVal(a.id, key), vb = Stats.siteVal(b.id, key);
      return (va == null ? 1e12 : va) - (vb == null ? 1e12 : vb);
    });
    return '<h3 class="sec">サイトの相場 <small>市町村ごと・' + UI.esc(key) + 'が安い順</small></h3>' +
      '<table class="tbl"><tr><th>市町村</th>' + cols.map(function (m) { return '<th>' + UI.esc(m) + '</th>'; }).join('') + '</tr>' +
      cs.map(function (c) {
        var r = Api.rankOf(c.id);
        return '<tr class="' + (r === 'ナシ' ? 'nashi' : '') + '"><td>' + UI.esc(c.n) + rankChip(r) + '</td>' + cols.map(function (m) { return siteCell(Stats.siteVal(c.id, m)); }).join('') + '</tr>';
      }).join('') + '</table>' + siteNote();
  }

  function sheetHtml(t) {
    var me = Api.S.who, html = '';
    html += '<div class="mc-top"><b>' + UI.esc(t.n) + '</b>' + (t.y ? '<small>' + UI.esc(t.y) + '</small>' : '') +
      '<span class="mc-city">' + UI.esc(t.cityN) + rankChip(Api.rankOf(t.code)) + '</span></div>';

    var rows = Stats.machiByMadori(t.key);
    html += '<h3 class="sec">相場 <small>月の合計（家賃＋管理費＋駐車場）</small></h3>';
    if (rows.length) {
      html += '<table class="tbl"><tr><th>間取り</th><th>件数</th><th>平均</th><th>幅</th></tr>' + rows.map(function (r) {
        return '<tr><td>' + UI.esc(r.madori) + '</td><td>' + r.n + '件</td><td><b class="' + (r.avg > Stats.LIMIT ? 'over' : '') + '">' + UI.man(r.avg) + '</b></td><td>' +
          (r.n > 1 ? UI.man(r.min) + '〜' + UI.man(r.max) : '—') + '</td></tr>';
      }).join('') + '</table>';
      var total = 0;
      rows.forEach(function (r) { total += r.n; });
      if (total < 3) html += '<p class="hint">まだ' + total + '件です。3件より少ないうちは目安ていどに。</p>';
    } else {
      html += '<p class="empty">この町の物件はまだ入っていません。</p>';
    }
    html += siteLine(t.code, t.cityN);

    if (Api.S.kiten.length) {
      html += '<h3 class="sec">車の時間 <small>町のまん中から・渋滞なしの目安</small></h3><ul class="times">' + Api.S.kiten.map(function (k) {
        var v = timeOf(t.key, k.id);
        var url = 'https://www.google.com/maps/dir/?api=1&origin=' + t.c[1] + ',' + t.c[0] + '&destination=' + k.lat + ',' + k.lng + '&travelmode=driving';
        return '<li><span>★' + UI.esc(k.name) + '</span><b>' + (v == null ? '—' : v + '分') + '</b><a href="' + url + '" target="_blank" rel="noopener">Googleマップ</a></li>';
      }).join('') + '</ul>';
    }

    if (t.f.length) html += '<p class="tane"><span class="k">ここにあるもの</span><br>' + t.f.map(UI.esc).join('／') + '</p>';
    if (t.p != null) html += '<p class="info"><span class="k">人口</span>' + UI.comma(t.p) + '人（2020年の国勢調査）</p>';

    html += '<h3 class="sec">2人の評価 <small>走ってみた感想など</small></h3>';
    var memo = Api.S.memo[t.key] || {};
    Object.keys(memo).forEach(function (w) {
      if (w === me) return;
      var h = memo[w];
      html += '<div class="hy other"><span class="who">' + UI.esc(Api.name(w)) + '</span><b>' + UI.esc(h.m || '—') + '</b>' +
        (h.memo ? '<span class="hm">' + UI.esc(h.memo) + '</span>' : '') + '</div>';
    });
    var mine = memo[me] || { m: '', memo: '' };
    html += '<div class="hy mine"><span class="who">' + UI.esc(Api.name(me) || '自分') + '</span>' +
      '<div class="marks">' + MARKS.map(function (m) {
        return '<button type="button" data-mark="' + m + '" class="' + (mine.m === m ? 'on' : '') + '">' + m + '</button>';
      }).join('') + '</div>' +
      '<textarea id="mcMemo" rows="2" placeholder="この町のメモ（道の広さ・店・雰囲気など）">' + UI.esc(mine.memo) + '</textarea>' +
      '<button type="button" class="btn small" data-act="memo">評価を保存</button></div>';

    var list = Stats.shown().filter(function (b) { return Stats.mkey(b) === t.key; });
    if (list.length) html += '<h3 class="sec">この町の物件（' + list.length + '件）</h3><ul class="blist">' + list.map(Bukken.rowHtml).join('') + '</ul>';

    html += '<div class="acts2"><button type="button" class="btn primary" data-act="add">この町に物件を足す</button>' +
      '<a class="btn" href="https://www.google.com/maps/search/?api=1&query=' + t.c[1] + ',' + t.c[0] + '" target="_blank" rel="noopener">Googleマップで見る</a></div>';
    return '<div class="mc" data-key="' + UI.esc(t.key) + '">' + html + '</div>';
  }

  function open(key, fit) {
    var t = Geo.town(key);
    if (!t) return;
    openKey = key;
    draftMark = null;
    UI.openSheet(sheetHtml(t), 'machi');
    MapView.selectTown(key);
    if (fit) MapView.fitTown(key);
  }
  // 押したけれどまだ保存していない評価の印（null＝さわっていない）。描き直しても消さない（物件のシートと同じ・12/16）
  var draftMark = null;
  function refreshOpen() {
    if (UI.sheetIs() !== 'machi' || !openKey) return;
    var ta = UI.$('mcMemo'), draft = ta ? ta.value : null, top = UI.$('sheet').scrollTop;
    var focused = document.activeElement && document.activeElement.id === 'mcMemo';
    UI.openSheet(sheetHtml(Geo.town(openKey)), 'machi');
    if (draft != null && UI.$('mcMemo')) UI.$('mcMemo').value = draft;
    if (draftMark !== null) {
      UI.$('sheetBody').querySelectorAll('[data-mark]').forEach(function (x) { x.classList.toggle('on', x.dataset.mark === draftMark); });
    }
    UI.$('sheet').scrollTop = top;
    if (focused && UI.$('mcMemo')) UI.$('mcMemo').focus({ preventScroll: true });
  }

  // ---- 町くらべ ----
  function marks(key) {
    var memo = Api.S.memo[key] || {};
    return Object.keys(memo).filter(function (w) { return memo[w].m; }).map(function (w) {
      return '<span class="mk">' + UI.esc(Api.name(w).slice(0, 1)) + memo[w].m + '</span>';
    }).join('');
  }

  function render() {
    var souba = Stats.byMachi(), city = Stats.byCity(), html = '';
    html += '<div class="filters in"><select id="kMadori">' + UI.opts([['', '間取り：全部']].concat(Stats.MADORI_SHOWN), Stats.madori()) + '</select>' +
      '<select id="kSort">' + UI.opts([['n', '件数が多い順'], ['yasui', '相場が安い順'], ['bal', '実家の遠いほうが近い順']], sort) + '</select></div>';

    html += siteTable();
    html += '<h3 class="sec">入れた物件の相場 <small>市町村ごと・月の合計</small></h3>';
    var cs = Geo.rangeCities().filter(function (c) { return city[c.id]; });
    if (cs.length) {
      cs.sort(function (a, b) { return city[a.id].avg - city[b.id].avg; });
      html += '<table class="tbl"><tr><th>市町村</th><th>件数</th><th>平均</th><th>幅</th></tr>' + cs.map(function (c) {
        var s = city[c.id];
        return '<tr><td>' + UI.esc(c.n) + '</td><td>' + s.n + '件</td><td><b class="' + (s.avg > Stats.LIMIT ? 'over' : '') + '">' + UI.man(s.avg) + '</b></td><td>' +
          (s.n > 1 ? UI.man(s.min) + '〜' + UI.man(s.max) : '—') + '</td></tr>';
      }).join('') + '</table>';
    } else {
      html += '<p class="empty">物件を入れると、ここに市町村ごとの平均が出ます。</p>';
    }

    // 町：物件がある町と、評価を付けた町
    var keys = {};
    Object.keys(souba).forEach(function (k) { keys[k] = 1; });
    Object.keys(Api.S.memo).forEach(function (k) { keys[k] = 1; });
    var list = Object.keys(keys).map(Geo.town).filter(Boolean);
    list.sort(function (a, b) {
      var sa = souba[a.key] || { n: 0, avg: 1e12 }, sb = souba[b.key] || { n: 0, avg: 1e12 };
      if (sort === 'yasui') return sa.avg - sb.avg;
      if (sort === 'bal') return (balOf(a.key) == null ? 1e9 : balOf(a.key)) - (balOf(b.key) == null ? 1e9 : balOf(b.key));
      return sb.n - sa.n || sa.avg - sb.avg;
    });
    html += '<h3 class="sec">町ごと <small>物件がある町・評価を付けた町</small></h3>';
    if (list.length) {
      html += '<ul class="mlist">' + list.map(function (t) {
        var s = souba[t.key];
        var times = Api.S.kiten.map(function (k) {
          var v = timeOf(t.key, k.id);
          return v == null ? '' : '<span class="tm">★' + UI.esc(k.name) + ' <b>' + v + '</b>分</span>';
        }).join('');
        return '<li data-key="' + UI.esc(t.key) + '"><div class="r1"><b class="nm">' + UI.esc(t.n) + '</b><span class="sp">' + UI.esc(t.cityN) + '</span>' +
          (s ? '<b class="pr' + (s.avg > Stats.LIMIT ? ' over' : '') + '">' + UI.man(s.avg) + '</b><span class="sp">' + s.n + '件</span>' : '<span class="sp">物件なし</span>') + '</div>' +
          '<div class="r3">' + times + marks(t.key) + '</div></li>';
      }).join('') + '</ul>';
    } else {
      html += '<p class="empty">まだありません。地図で町を押して評価を付けるか、物件を入れると並びます。</p>';
    }
    UI.$('kurabe').innerHTML = html;
  }

  document.addEventListener('click', function (e) {
    var li = e.target.closest('.mlist li');
    if (li) { UI.show('map'); open(li.dataset.key, true); return; }
    var box = e.target.closest('.mc');
    if (!box) return;
    var key = box.dataset.key, t = Geo.town(key);
    var mk = e.target.closest('[data-mark]');
    if (mk) {
      var was = mk.classList.contains('on');
      box.querySelectorAll('[data-mark]').forEach(function (x) { x.classList.remove('on'); });
      if (!was) mk.classList.add('on');
      draftMark = was ? '' : mk.dataset.mark;
      return;
    }
    var act = e.target.closest('[data-act]');
    if (!act) return;
    if (act.dataset.act === 'memo') {
      var on = box.querySelector('[data-mark].on');
      act.disabled = true;
      draftMark = on ? on.dataset.mark : '';
      Api.saveMemo(key, t.cityN + ' ' + t.n, on ? on.dataset.mark : '', UI.$('mcMemo').value.trim()).then(function () {
        draftMark = null;
        UI.toast('評価を保存しました');
      }).catch(function (err) { UI.toast('保存できませんでした：' + err.message); act.disabled = false; });
    } else if (act.dataset.act === 'add') {
      Form.open(null, { town: t });
    }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'kSort') { sort = e.target.value; render(); }
    else if (e.target.id === 'kMadori') { Main.setMadori(e.target.value); }
  });

  return { open: open, refreshOpen: refreshOpen, render: render };
})();
