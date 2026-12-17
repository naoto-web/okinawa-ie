// form.js — 物件を足す・直すフォーム
// 入れ方は2つ：①URLだけ貼って保存（あとでクロコがページを読んで数字を入れる）②手で数字を入れる
var Form = (function () {
  var cur = null; // いま編集中の物件（場所まわりだけここに持つ。ほかの項目は入力欄が持つ）
  var YN = [['', '—'], 'あり', 'なし'];
  var SITES = [['suumo.jp', 'SUUMO'], ['homes.co.jp', 'ホームズ'], ['e-uchina.net', 'うちなーらいふ'], ['goohome.jp', 'グーホーム'],
    ['myhome.nifty.com', 'ニフティ不動産'], ['eheya.net', 'いい部屋ネット'], ['athome.co.jp', 'アットホーム'], ['chintai.net', 'CHINTAI']];

  function siteOf(url) {
    for (var i = 0; i < SITES.length; i++) if (url.indexOf(SITES[i][0]) >= 0) return SITES[i][1];
    var m = /^https?:\/\/([^\/]+)/.exec(url);
    return m ? m[1].replace(/^www\./, '') : '';
  }

  function row(label, inner, cls) { return '<label class="fr' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span>' + inner + '</label>'; }
  function num(name, v, ph, step) {
    return '<input type="number" inputmode="decimal" step="' + (step || 'any') + '" data-f="' + name + '" value="' + UI.esc(v == null ? '' : v) + '" placeholder="' + UI.esc(ph || '') + '">';
  }
  function txt(name, v, ph) { return '<input type="text" data-f="' + name + '" value="' + UI.esc(v == null ? '' : v) + '" placeholder="' + UI.esc(ph || '') + '">'; }
  function sel(name, list, v) { return '<select data-f="' + name + '">' + UI.opts(list, v) + '</select>'; }

  function locHtml() {
    var s;
    if (cur.lat == null) s = '<b class="warn">まだ決めていません</b>';
    else s = '<b>' + UI.esc((cur.cityN || '') + ' ' + (cur.machiN || '')) + '</b>' + (cur.approx ? '<small>（丁目か町のまん中・だいたいの場所）</small>' : '<small>（ピンを置いた場所）</small>');
    var cities = [['', '市町村を選ぶ']].concat(Geo.rangeCities().map(function (c) { return [c.id, c.n]; }));
    var towns = cur.selCity ? [['', '町を選ぶ']].concat(Geo.townsOf(cur.selCity).map(function (t) { return [t.id, t.n + (t.y ? '（' + t.y + '）' : '')]; })) : [['', '先に市町村']];
    return '<div class="loc-now">' + s + '</div>' +
      '<div class="loc-btns"><button type="button" class="btn small" data-form="pick">地図で場所を押す</button>' +
      '<span>または</span></div>' +
      '<div class="two"><select id="fSelCity">' + UI.opts(cities, cur.selCity || '') + '</select>' +
      '<select id="fSelTown">' + UI.opts(towns, cur.approx ? cur.machi : '') + '</select></div>';
  }

  // 一覧ページ（検索結果）のURLか。1部屋のページでないと、クロコが数字を読めない
  function isListUrl(u) {
    if (!u) return false;
    if (/suumo\.jp\/chintai\//.test(u)) return !/\/(jnc|bc)_\d+/.test(u);
    if (/goohome\.jp\/chintai\//.test(u)) return !/\/chintai\/[a-z]+\/[\d]+-[\d]+\/?/.test(u);
    return /\/list\/|[?&]page=/.test(u);
  }
  function urlWarn(u) {
    var el = document.getElementById('fUrlWarn');
    if (el) el.hidden = !isListUrl(u);
  }
  document.addEventListener('input', function (e) {
    if (e.target.matches && e.target.matches('input[data-f="url"]')) urlWarn(e.target.value.trim());
  });

  function html(b) {
    var isNew = !b.id, man = b.yachin ? Math.round(b.yachin / 100) / 100 : '';
    return '<div class="form-top"><button type="button" class="iconbtn" data-form="close" aria-label="閉じる">×</button>' +
      '<h2>' + (isNew ? '物件を足す' : '物件を直す') + '</h2>' +
      '<button type="button" class="btn primary small" data-form="save">保存</button></div>' +
      '<div class="form-body">' +
      '<section class="fs"><h3>ページのURL</h3>' +
      '<input type="url" data-f="url" value="' + UI.esc(b.url || '') + '" placeholder="https://…（SUUMO・ホームズなどの物件ページ）">' +
      '<p class="hint warn" id="fUrlWarn"' + (isListUrl(b.url) ? '' : ' hidden') + '>これは一覧（検索結果）のページのようです。部屋を1つ開いて、そのページで共有してください（一覧のURLでは数字を読めません）。</p>' +
      (isNew ? '<button type="button" class="btn wide" data-form="urlonly">URLだけで入れる（数字はクロコがあとで読む）</button>' +
        '<p class="hint">下の数字を自分で入れれば、すぐ地図と相場に出ます。</p>' : '') +
      '</section>' +
      '<section class="fs"><h3>場所</h3><div id="fLoc">' + locHtml() + '</div></section>' +
      '<section class="fs"><h3>お金（月々）</h3><div class="grid">' +
      row('家賃（万円）', num('yachinMan', man, '7.8', '0.01')) +
      row('管理費・共益費（円）', num('kanri', b.kanri, '3000', '1')) +
      row('駐車場代（円）', num('chusha', b.chusha, '0＝込み', '1')) +
      row('駐車場の台数', sel('dai', [['', '—'], ['0', '0台（なし）'], ['1', '1台'], ['2', '2台'], ['3', '3台以上']], b.dai)) +
      row('敷金', txt('shiki', b.shiki, '1か月・5万 など')) +
      row('礼金', txt('rei', b.rei, '1か月・なし など')) +
      '</div></section>' +
      '<section class="fs"><h3>部屋</h3><div class="grid">' +
      row('間取り', sel('madori', [['', '—']].concat(Stats.MADORI), b.madori)) +
      row('広さ（㎡）', num('hirosa', b.hirosa, '55', '0.01')) +
      row('建った年（西暦）', num('chiku', b.chiku, '2010', '1')) +
      row('建物', sel('shurui', [['', '—'], 'アパート', 'マンション', '一戸建て', 'その他'], b.shurui)) +
      row('階', txt('kai', b.kai, '2')) +
      row('ペット', sel('pet', [['', '—'], '可', '不可', '相談'], b.pet)) +
      '</div></section>' +
      '<section class="fs"><h3>2人の条件</h3><div class="grid">' +
      row('ひょいの作業部屋', sel('heya_h', YN, b.heya_h)) +
      row('Naotoの仕事部屋', sel('heya_n', YN, b.heya_n)) +
      row('エアコン', sel('aircon', YN, b.aircon)) +
      row('ガス', sel('gas', [['', '—'], '都市ガス', 'プロパン', 'オール電化'], b.gas)) +
      row('ネット無料', sel('netfree', YN, b.netfree)) +
      row('光回線（建物に入っている回線）', txt('hikari', b.hikari, 'フレッツ光・auひかり ちゅら・不明')) +
      '</div></section>' +
      '<section class="fs"><h3>そのほか</h3>' +
      row('あつかい', sel('st', [['見本', '見本（相場を知るため）'], ['候補', '候補（住みたい）']], b.st || '見本'), 'wide') +
      row('建物の名前', txt('name', b.name, '（なくてもよい）'), 'wide') +
      '<label class="fr wide"><span>メモ</span><textarea data-f="memo" rows="3">' + UI.esc(b.memo || '') + '</textarea></label>' +
      '</section>' +
      '<button type="button" class="btn primary wide" data-form="save">保存</button>' +
      '</div>';
  }

  // b＝直す物件（なければ新しく足す）／preset＝{ town } この町に足す・{ url } 共有ボタンから来たURL
  function open(b, preset) {
    cur = b ? JSON.parse(JSON.stringify(b)) : { st: '見本' };
    if (preset && preset.town) setTown(preset.town);
    if (preset && preset.url) cur.url = preset.url;
    if (cur.approx && cur.city) cur.selCity = cur.city;
    UI.closeSheet();
    UI.$('form').innerHTML = html(cur);
    UI.$('form').hidden = false;
    UI.$('form').scrollTop = 0;
  }
  function close() { UI.$('form').hidden = true; UI.$('form').innerHTML = ''; cur = null; }

  function setTown(t) {
    cur.city = t.code; cur.cityN = t.cityN; cur.machi = t.id; cur.machiN = t.n;
    cur.lng = t.c[0]; cur.lat = t.c[1]; cur.approx = true; cur.selCity = t.code;
  }
  function setPoint(at) {
    var r = Geo.find(at[0], at[1]);
    cur.lng = Math.round(at[0] * 1e6) / 1e6;
    cur.lat = Math.round(at[1] * 1e6) / 1e6;
    cur.approx = false;
    cur.city = r.code; cur.cityN = r.cityN;
    cur.machi = r.town ? r.town.id : ''; cur.machiN = r.town ? r.town.n : '';
    cur.selCity = '';
  }

  function val(name) { var el = UI.$('form').querySelector('[data-f="' + name + '"]'); return el ? el.value.trim() : ''; }

  function collect() {
    var b = {};
    if (cur.id) b.id = cur.id;
    ['url', 'dai', 'shiki', 'rei', 'madori', 'shurui', 'kai', 'pet', 'heya_h', 'heya_n', 'aircon', 'gas', 'netfree', 'hikari', 'st', 'name', 'memo'].forEach(function (k) { b[k] = val(k); });
    ['kanri', 'chusha', 'hirosa', 'chiku'].forEach(function (k) { var v = val(k); b[k] = v === '' ? '' : Number(v); });
    var man = val('yachinMan');
    b.yachin = man === '' ? '' : Math.round(Number(man) * 10000);
    b.site = b.url ? siteOf(b.url) : '';
    ['lat', 'lng', 'city', 'cityN', 'machi', 'machiN'].forEach(function (k) { b[k] = cur[k] == null ? '' : cur[k]; });
    b.approx = cur.lat != null && cur.approx ? 1 : '';
    return b;
  }

  function save(urlOnly) {
    var b = collect();
    if (b.url && !/^https?:\/\//.test(b.url)) { UI.toast('URLは https:// から始まる形で入れてください'); return; }
    if (urlOnly) {
      if (!b.url) { UI.toast('URLを貼ってください'); return; }
      b.yomi = '待ち';
    } else {
      if (b.yachin === '' && !b.url) { UI.toast('家賃かURLのどちらかは入れてください'); return; }
      if (b.yachin !== '' && (b.yachin < 10000 || b.yachin > 1000000)) { UI.toast('家賃は万円で入れます（例：7.8）'); return; }
      if (b.yachin !== '' && b.lat === '') { UI.toast('場所を決めてください（地図で押す・町から選ぶ）'); return; }
      // 数字が入ったら読み取り待ちを外す／数字なしでURLだけなら待ちのまま
      b.yomi = b.yachin === '' ? '待ち' : '';
    }
    var btns = UI.$('form').querySelectorAll('[data-form="save"], [data-form="urlonly"]');
    btns.forEach(function (x) { x.disabled = true; });
    Api.saveBukken(b).then(function (saved) {
      close();
      UI.toast(urlOnly || !saved.yachin ? 'URLを入れました（読み取り待ち）' : '保存しました');
      if (saved.yachin) Bukken.open(saved.id);
    }).catch(function (err) {
      UI.toast('保存できませんでした：' + err.message, 6000);
      btns.forEach(function (x) { x.disabled = false; });
    });
  }

  UI.$('form').addEventListener('click', function (e) {
    var b = e.target.closest('[data-form]');
    if (!b) return;
    var a = b.dataset.form;
    if (a === 'close') {
      if (confirm('入力をやめます。よいですか？')) close();
    } else if (a === 'save') save(false);
    else if (a === 'urlonly') save(true);
    else if (a === 'pick') {
      UI.$('form').hidden = true;
      MapView.pick('物件の場所を押してください（寄ってから押すと正確です）', cur.lat != null ? [cur.lng, cur.lat] : null, function (at) {
        UI.$('form').hidden = false;
        if (!at || !cur) return;
        setPoint(at);
        UI.$('fLoc').innerHTML = locHtml();
        if (!cur.machi) UI.toast('相場を出す範囲の外です（地図には出ます）');
      });
    }
  });
  UI.$('form').addEventListener('change', function (e) {
    if (e.target.id === 'fSelCity') { cur.selCity = e.target.value; UI.$('fLoc').innerHTML = locHtml(); }
    else if (e.target.id === 'fSelTown') {
      var t = Geo.town(cur.selCity + ':' + e.target.value);
      if (t) { setTown(t); UI.$('fLoc').innerHTML = locHtml(); }
    }
  });

  return { open: open, close: close, isOpen: function () { return !!cur; } };
})();
