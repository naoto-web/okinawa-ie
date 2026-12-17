// bukken.js — 物件の一覧（📋タブ）と、1件のくわしい中身（下から出るシート）
var Bukken = (function () {
  var MARKS = ['◎', '○', '△', '×'];
  var f = { limit: false, park: false, cand: false, city: '', sort: 'new' };

  function byId(id) { return Api.S.bukken.find(function (b) { return b.id === id; }); }
  function place(b) { return (b.machiN || '町不明') + (b.cityN ? '（' + b.cityN + '）' : ''); }

  function timesHtml(t) {
    if (!t) return '';
    return Api.S.kiten.map(function (k) {
      return t[k.id] == null ? '' : '<span class="tm">★' + UI.esc(k.name) + ' <b>' + t[k.id] + '</b>分</span>';
    }).join('');
  }
  function marksHtml(h) {
    if (!h) return '';
    return Object.keys(h).filter(function (w) { return h[w].m; }).map(function (w) {
      return '<span class="mk">' + UI.esc(Api.name(w).slice(0, 1)) + h[w].m + '</span>';
    }).join('');
  }
  function balTime(b) {
    var ks = Api.S.kiten.filter(function (k) { return k.bal; }), mx = -1;
    if (!b.t || !ks.length) return 1e9;
    for (var i = 0; i < ks.length; i++) { var v = b.t[ks[i].id]; if (v == null) return 1e9; if (v > mx) mx = v; }
    return mx;
  }

  // ---- 一覧 ----
  function filtered() {
    var md = Stats.madori();
    var list = Stats.shown().filter(function (b) {
      if (md && b.madori !== md) return false;
      if (f.limit && !(b.yachin && Stats.total(b) <= Stats.LIMIT)) return false;
      if (f.park && !(Number(b.dai) > 0 || Number(b.chusha) > 0)) return false;
      if (f.cand && b.st !== '候補') return false;
      if (f.city && b.city !== f.city) return false;
      if (!Stats.hyoOk(b)) return false;
      return true;
    });
    var s = f.sort;
    list.sort(function (a, b) {
      if (s === 'yasui') return (Stats.total(a) || 1e12) - (Stats.total(b) || 1e12);
      if (s === 'hiroi') return (Number(b.hirosa) || 0) - (Number(a.hirosa) || 0);
      if (s === 'bal') return balTime(a) - balTime(b);
      if (s.indexOf('k:') === 0) {
        var id = s.slice(2);
        return ((a.t || {})[id] == null ? 1e9 : a.t[id]) - ((b.t || {})[id] == null ? 1e9 : b.t[id]);
      }
      return String(b.at || '').localeCompare(String(a.at || ''));
    });
    return list;
  }

  function renderFilter() {
    var sorts = [['new', '新しい順'], ['yasui', '安い順'], ['hiroi', '広い順'], ['bal', '実家の遠いほうが近い順']];
    Api.S.kiten.forEach(function (k) { sorts.push(['k:' + k.id, k.name + 'に近い順']); });
    var cities = [['', '市町村：全部']].concat(Geo.rangeCities().map(function (c) { return [c.id, c.n]; }));
    UI.$('listFilter').innerHTML =
      '<select id="fSort">' + UI.opts(sorts, f.sort) + '</select>' +
      '<select id="fCity">' + UI.opts(cities, f.city) + '</select>' +
      '<select id="fMadori">' + UI.opts([['', '間取り：全部']].concat(Stats.MADORI_SHOWN), Stats.madori()) + '</select>' +
      '<button type="button" class="chip' + (f.limit ? ' on' : '') + '" data-f="limit">11万以下</button>' +
      '<button type="button" class="chip' + (f.park ? ' on' : '') + '" data-f="park">駐車場あり</button>' +
      '<button type="button" class="chip' + (f.cand ? ' on' : '') + '" data-f="cand">候補だけ</button>' +
      hyoHtml();
  }

  // 2人の評価でしぼる（地図の「評価」ボタンの中身と共通）。何も選ばない＝しぼらない
  function hyoHtml() {
    return '<div class="hyof">' + Stats.HYO_PEOPLE.map(function (p) {
      return '<div class="hyrow"><span class="who">' + UI.esc(Api.name(p)) + '</span>' + Stats.HYO_MARKS.map(function (m) {
        return '<button type="button" class="chip sm' + (Stats.hyoF[p].indexOf(m) >= 0 ? ' on' : '') + '" data-hp="' + p + '" data-hm="' + m + '">' +
          (m === '未' ? '未評価' : m) + '</button>';
      }).join('') + '</div>';
    }).join('') + (Stats.hyoCount() ? '<button type="button" class="chip sm clr" data-hclear="1">評価のしぼり込みを外す</button>' : '') + '</div>';
  }
  function renderHyoPanel() {
    var n = Stats.hyoCount(), btn = UI.$('btnHyo');
    btn.textContent = n ? '評価 ' + n : '評価';
    btn.classList.toggle('on', n > 0);
    var pn = UI.$('hyoPanel');
    if (!pn.hidden) pn.innerHTML = hyoHtml();
  }
  function hyoChanged() {
    MapView.refresh();
    if (UI.current() === 'list') render();
    renderHyoPanel();
  }

  function rowHtml(b) {
    var t = Stats.total(b), over = b.yachin && t > Stats.LIMIT;
    var head = b.yachin ? '<b class="pr' + (over ? ' over' : '') + '">' + UI.man(t) + '</b>' : '<b class="pr wait">' + (b.yomi === '失敗' ? '読めず・手で入れる' : b.yomi === '待ち' ? '読み取り待ち' : '家賃なし') + '</b>';
    var spec = [b.madori, b.hirosa ? b.hirosa + '㎡' : '', Number(b.dai) > 0 ? '駐' + b.dai + '台' : ''].filter(Boolean).join('・');
    // 評価済みかどうかを右上に（評価済み＝「N◎ ひ○」・まだ＝「未評価」）。×が付いたものは地図に出ない
    var mk = marksHtml(b.hyoka);
    var hy = mk ? '<span class="hyo' + (/×/.test(mk) ? ' bad' : '') + '">' + mk + '</span>' : '<span class="hyo none">未評価</span>';
    return '<li data-id="' + UI.esc(b.id) + '" class="' + (mk ? 'rated' : '') + '"><div class="r1">' + head + '<span class="sp">' + UI.esc(spec) + '</span>' +
      (b.st === '候補' ? '<span class="tag cand">候補</span>' : '') + hy + '</div>' +
      '<div class="r2">' + UI.esc(b.name ? b.name + '・' : '') + UI.esc(b.machiN || b.cityN ? place(b) : (b.site || 'URLだけ') + '・場所はまだ') + '</div>' +
      '<div class="r3">' + timesHtml(b.t) + (/×/.test(mk) ? '<span class="tm">×なので地図には出していません</span>' : '') + '</div></li>';
  }

  function render() {
    renderFilter();
    var list = filtered(), all = Stats.shown().length, hid = Api.S.bukken.length - all;
    UI.$('listCount').textContent = list.length + '件' + (list.length !== all ? '（全部で' + all + '件）' : '') +
      (hid ? '・' + UI.man(Stats.HIDE) + '以上と1LDK以下の' + hid + '件は出していません' : '');
    UI.$('list').innerHTML = list.length
      ? '<ul class="blist">' + list.map(rowHtml).join('') + '</ul>'
      : '<p class="empty">' + (all ? '条件に合う物件がありません。' : 'まだ物件がありません。右下の「＋」から入れます。') + '</p>';
  }

  // ---- 1件のくわしい中身 ----
  function yn(label, v) { return v ? '<span class="yn ' + (v === 'あり' ? 'y' : v === 'なし' ? 'n' : '') + '">' + label + '：' + UI.esc(v) + '</span>' : ''; }

  function detailHtml(b) {
    var t = Stats.total(b), over = b.yachin && t > Stats.LIMIT, me = Api.S.who, html = '';
    html += '<div class="bk-top"><span class="tag' + (b.st === '候補' ? ' cand' : '') + '">' + UI.esc(b.st || '見本') + '</span>' +
      '<span class="bk-place">' + UI.esc(place(b)) + '</span></div>';
    if (b.name) html += '<div class="bk-name">' + UI.esc(b.name) + '</div>';
    if (b.yachin) {
      var parts = ['家賃 ' + UI.man(b.yachin)];
      if (Number(b.kanri) > 0) parts.push('管理費 ' + UI.comma(b.kanri) + '円');
      if (Number(b.chusha) > 0) parts.push('駐車場 ' + UI.comma(b.chusha) + '円');
      html += '<div class="bk-total' + (over ? ' over' : '') + '">' + UI.man(t) + '<small>／月</small></div>' +
        '<div class="bk-parts">' + UI.esc(parts.join('＋')) + '</div>';
      if (over) html += '<div class="bk-over">上限の11万を ' + UI.comma(t - Stats.LIMIT) + '円 こえる</div>';
    } else {
      html += '<div class="bk-wait">' + (b.yomi === '失敗' ? '⚠️ ページを読めませんでした。「直す」から手で入れてください。' : '⏳ 読み取り待ち（毎日9時・21時ごろにクロコがページを読んで数字を入れます。PCが寝ていたら起きたとき）') + '</div>';
    }
    var year = Number(b.chiku), age = year ? new Date().getFullYear() - year : null;
    var spec = [b.madori, b.hirosa ? b.hirosa + '㎡' : '', year ? year + '年築（築' + age + '年）' : '',
      b.shurui, b.kai ? b.kai + '階' : '', b.dai !== undefined && b.dai !== '' ? '駐車 ' + b.dai + '台' : ''].filter(Boolean);
    if (spec.length) html += '<div class="chips">' + spec.map(function (s) { return '<span>' + UI.esc(s) + '</span>'; }).join('') + '</div>';
    var money = [b.shiki ? '敷金 ' + b.shiki : '', b.rei ? '礼金 ' + b.rei : ''].filter(Boolean).join('／');
    if (money) html += '<p class="info">' + UI.esc(money) + '</p>';
    var yns = yn('ひょいの作業部屋', b.heya_h) + yn('Naotoの仕事部屋', b.heya_n) + yn('エアコン', b.aircon) + yn('ガス', b.gas) +
      yn('ネット無料', b.netfree) + yn('光回線', b.hikari) + yn('ペット', b.pet);
    if (yns) html += '<div class="yns">' + yns + '</div>';
    if (b.t && Api.S.kiten.length) {
      html += '<h3 class="sec">車の時間 <small>渋滞なしの目安' + (b.approx ? '・だいたいの場所（丁目か町のまん中）から' : '') + '</small></h3><ul class="times">' +
        Api.S.kiten.map(function (k) {
          var url = 'https://www.google.com/maps/dir/?api=1&origin=' + b.lat + ',' + b.lng + '&destination=' + k.lat + ',' + k.lng + '&travelmode=driving';
          return '<li><span>★' + UI.esc(k.name) + '</span><b>' + (b.t[k.id] == null ? '—' : b.t[k.id] + '分') + '</b>' +
            '<a href="' + url + '" target="_blank" rel="noopener">Googleマップ</a></li>';
        }).join('') + '</ul>';
    } else if (b.tErr) {
      html += '<p class="info">⚠️ 車の時間を計算できませんでした（設定の「時間を計算し直す」）</p>';
    }
    html += Shops.html(b);
    if (b.memo) html += '<p class="memo">' + UI.esc(b.memo).replace(/\n/g, '<br>') + '</p>';

    html += '<h3 class="sec">2人の評価</h3>';
    Object.keys(b.hyoka || {}).forEach(function (w) {
      if (w === me) return;
      var h = b.hyoka[w];
      html += '<div class="hy other"><span class="who">' + UI.esc(Api.name(w)) + '</span><b>' + UI.esc(h.m || '—') + '</b>' +
        (h.memo ? '<span class="hm">' + UI.esc(h.memo) + '</span>' : '') + '</div>';
    });
    var mine = (b.hyoka || {})[me] || { m: '', memo: '' };
    html += '<div class="hy mine" data-id="' + UI.esc(b.id) + '"><span class="who">' + UI.esc(Api.name(me) || '自分') + '</span>' +
      '<div class="marks">' + MARKS.map(function (m) {
        return '<button type="button" data-mark="' + m + '" class="' + (mine.m === m ? 'on' : '') + '">' + m + '</button>';
      }).join('') + '</div>' +
      '<textarea id="hyMemo" rows="2" placeholder="ひとことメモ（見た感想など）">' + UI.esc(mine.memo) + '</textarea>' +
      '<button type="button" class="btn small" data-act="hyoka">評価を保存</button></div>';

    html += '<div class="acts2">' +
      (b.url ? '<a class="btn" href="' + UI.esc(b.url) + '" target="_blank" rel="noopener">元のページ</a>' : '') +
      (b.lat != null ? '<button type="button" class="btn" data-act="map">地図で見る</button>' : '') +
      '<button type="button" class="btn" data-act="edit">直す</button>' +
      '<button type="button" class="btn danger" data-act="del">消す</button></div>';
    html += '<p class="by">' + UI.esc(Api.name(b.by)) + 'が ' + UI.esc(String(b.at || '').slice(5, 16)) + ' に入れた' +
      (b.site ? '・' + UI.esc(b.site) : '') + '</p>';
    return '<div class="bk" data-id="' + UI.esc(b.id) + '">' + html + '</div>';
  }

  var openId = null;
  // 押したけれどまだ保存していない評価の印（null＝さわっていない／''＝外した）。描き直しても消さない（12/16 Naoto「メモ欄を開くと評価が消える」）
  var draftMark = null;
  function open(id) {
    var b = byId(id);
    if (!b) return;
    openId = id;
    draftMark = null;
    UI.openSheet(detailHtml(b), 'bukken');
    MapView.selectTown(Stats.mkey(b));
  }
  // データが変わったら、開いているシートも描き直す（書きかけのメモは残す）
  function refreshOpen() {
    if (UI.sheetIs() !== 'bukken' || !openId) return;
    var b = byId(openId);
    if (!b) { UI.closeSheet(); return; }
    var ta = UI.$('hyMemo'), draft = ta ? ta.value : null, top = UI.$('sheet').scrollTop;
    var focused = document.activeElement && document.activeElement.id === 'hyMemo';
    UI.openSheet(detailHtml(b), 'bukken');
    if (draft != null && UI.$('hyMemo')) UI.$('hyMemo').value = draft;
    if (draftMark !== null) {
      UI.$('sheetBody').querySelectorAll('[data-mark]').forEach(function (x) { x.classList.toggle('on', x.dataset.mark === draftMark); });
    }
    UI.$('sheet').scrollTop = top;
    // 書いている途中なら、キーボードを閉じさせない
    if (focused && UI.$('hyMemo')) UI.$('hyMemo').focus({ preventScroll: true });
  }

  document.addEventListener('click', function (e) {
    var li = e.target.closest('.blist li');
    if (li) { open(li.dataset.id); return; }
    var chip = e.target.closest('#listFilter [data-f]');
    if (chip) { f[chip.dataset.f] = !f[chip.dataset.f]; render(); return; }
    var hp = e.target.closest('[data-hp]');
    if (hp) { Stats.hyoToggle(hp.dataset.hp, hp.dataset.hm); hyoChanged(); return; }
    if (e.target.closest('[data-hclear]')) { Stats.hyoClear(); hyoChanged(); return; }
    if (e.target.closest('#btnHyo')) {
      var pn = UI.$('hyoPanel');
      pn.hidden = !pn.hidden;
      renderHyoPanel();
      return;
    }
    var box = e.target.closest('.bk');
    if (!box) return;
    var b = byId(box.dataset.id);
    if (!b) return;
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
    var a = act.dataset.act;
    if (a === 'hyoka') {
      var on = box.querySelector('[data-mark].on');
      act.disabled = true;
      var sentMark = on ? on.dataset.mark : '';
      draftMark = sentMark;
      Api.hyoka(b.id, sentMark, UI.$('hyMemo').value.trim()).then(function () {
        draftMark = null;
        UI.toast('評価を保存しました');
      }).catch(function (err) { UI.toast('保存できませんでした：' + err.message); act.disabled = false; });
    } else if (a === 'map') {
      UI.show('map');
      UI.closeSheet();
      MapView.focus([b.lng, b.lat], 15);
    } else if (a === 'edit') {
      Form.open(b);
    } else if (a === 'del') {
      if (!confirm('この物件を消します。よいですか？\n（シートには「消した」として残ります）')) return;
      Api.delBukken(b.id).then(function () { UI.closeSheet(); UI.toast('消しました'); })
        .catch(function (err) { UI.toast('消せませんでした：' + err.message); });
    }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'fSort') { f.sort = e.target.value; render(); }
    else if (e.target.id === 'fCity') { f.city = e.target.value; render(); }
    else if (e.target.id === 'fMadori') { Main.setMadori(e.target.value); }
  });

  return { render: render, open: open, refreshOpen: refreshOpen, byId: byId, rowHtml: rowHtml, place: place };
})();
