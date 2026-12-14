// settei.js — ⚙ 設定：だれのスマホか・起点（車の時間を測る場所）・読み直し
var Settei = (function () {
  function render() {
    var S = Api.S, html = '';
    html += '<div class="card"><h2>このスマホ</h2>';
    if (!Api.hasKey()) {
      html += '<p class="desc">まだ合言葉が入っていません。クロコが渡した「合言葉つきのURL」を1回開くか、下から入れてください。</p>' +
        '<button type="button" class="btn primary wide" data-set="key">合言葉を入れる</button>';
    } else {
      html += '<p class="desc"><b>' + UI.esc(Api.name(S.who) || '（読みこみ中）') + '</b> として使っています。' +
        (S.err ? '<br>⚠️ ' + UI.esc(S.err) : (S.time ? '<br>最後に読んだ時刻：' + UI.esc(S.time.slice(5, 16)) : '')) + '</p>' +
        '<div class="two"><button type="button" class="btn" data-set="reload">最新を読み直す</button>' +
        '<button type="button" class="btn" data-set="key">合言葉を入れ直す</button></div>';
    }
    html += '</div>';

    // iPhone：インストールのボタンと「共有 → 家探し」が使えない（Safari のしくみ）。代わりのやり方を出す
    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
      var home = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
      html += '<div class="card"><h2>iPhoneでの使い方</h2>' +
        (home ? '' : '<p class="desc"><b>ホーム画面に置く</b>：Safari の下の共有ボタン（□に↑）→「ホーム画面に追加」。置いたあと、ホーム画面のアイコンから開いて、もう一度「合言葉を入れる」をしてください（ホーム画面のアプリは Safari と保存場所が別です）。</p>') +
        '<p class="desc"><b>物件を入れる</b>：iPhoneは共有ボタンから「家探し」を選べません。物件ページで共有 →「コピー」→ 家探しの「＋」→ URLの欄に貼り付け →「URLだけで入れる」。</p></div>';
    }

    html += '<div class="card"><h2>起点（ここから車で何分か）</h2>' +
      '<p class="desc">✓を付けた起点は、地図の色分け「実家の遠いほう」に入ります。</p>';
    if (S.kiten.length) {
      html += '<ul class="klist">' + S.kiten.map(function (k) {
        return '<li data-id="' + UI.esc(k.id) + '"><label><input type="checkbox" data-set="bal"' + (k.bal ? ' checked' : '') + '> <b>' + UI.esc(k.name) + '</b></label>' +
          '<button type="button" class="btn small" data-set="kmap">地図</button>' +
          '<button type="button" class="btn small danger" data-set="kdel">消す</button></li>';
      }).join('') + '</ul>';
    } else {
      html += '<p class="empty">まだありません。</p>';
    }
    html += '<div class="two"><button type="button" class="btn" data-set="kadd">起点を足す（地図で押す）</button>' +
      '<button type="button" class="btn" data-set="recalc">時間を計算し直す</button></div></div>';

    html += '<div class="card"><h2>市町村のランク</h2>' +
      '<p class="desc">2人で1つです。<b>本命</b>＝見本を先に集める／<b>あり</b>＝条件しだい／<b>ナシ</b>＝地図で灰色・見本は集めない。もう1回押すと外れます。</p>' +
      '<ul class="rlist">' + Geo.rangeCities().map(function (c) {
        var cur = Api.rankOf(c.id);
        return '<li data-code="' + c.id + '" data-name="' + UI.esc(c.n) + '"><b>' + UI.esc(c.n) + '</b><span class="rbtns">' + ['本命', 'あり', 'ナシ'].map(function (r) {
          return '<button type="button" data-rank="' + r + '" class="' + (cur === r ? 'on r-' + (r === '本命' ? 'a' : r === 'あり' ? 'b' : 'c') : '') + '">' + r + '</button>';
        }).join('') + '</span></li>';
      }).join('') + '</ul></div>';

    html += '<div class="card"><h2>このアプリについて</h2><p class="credit">' +
      '物件・評価・起点はスプレッドシートに保存されます（2人で同じものを見ます）。書きこみは電波があるときだけできます。<br>' +
      '車の時間は道路データから計算した「渋滞なし」の目安です。朝夕の時間はGoogleマップで確かめてください。<br>' +
      '相場は、自分たちで入れた物件の平均です（月の合計＝家賃＋管理費＋駐車場代）。<br>' +
      '地図・写真：<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>／' +
      '町の区切り・人口：令和2年国勢調査（<a href="https://geoshape.ex.nii.ac.jp/ka/" target="_blank" rel="noopener">Geoshape</a>）／' +
      '車の時間・町の目印：© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors（OSRM）' +
      '</p></div>';
    UI.$('settei').innerHTML = html;
  }

  function busy(btn, p, okMsg) {
    btn.disabled = true;
    UI.toast('通信しています…（時間の計算は30秒ほどかかります）', 30000);
    return p.then(function (r) { UI.toast(okMsg || (r && r.note) || 'できました'); }, function (err) { UI.toast('できませんでした：' + err.message, 6000); })
      .then(function () { btn.disabled = false; });
  }

  UI.$('settei').addEventListener('click', function (e) {
    var rb = e.target.closest('[data-rank]');
    if (rb) {
      var rli = rb.closest('li'), next = rb.classList.contains('on') ? '' : rb.dataset.rank;
      rli.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
      Api.setRank(rli.dataset.code, rli.dataset.name, next).then(render, function (err) {
        UI.toast('保存できませんでした：' + err.message, 6000);
        render();
      });
      return;
    }
    var b = e.target.closest('[data-set]');
    if (!b || b.type === 'checkbox') return;
    var a = b.dataset.set, li = b.closest('li'), id = li ? li.dataset.id : null;
    var k = id ? Api.S.kiten.find(function (x) { return x.id === id; }) : null;
    if (a === 'key') {
      var s = prompt('合言葉を入れてください（クロコが渡したもの）', '');
      if (s == null) return;
      s = s.replace(/\s+/g, '');
      var m = /[?&]k=([^&]+)/.exec(s);
      if (m) s = decodeURIComponent(m[1]);
      Api.setKey(s).then(function () { UI.toast('合言葉を保存しました（' + Api.name(Api.S.who) + '）'); })
        .catch(function (err) { UI.toast('確かめられませんでした：' + err.message, 6000); });
    } else if (a === 'reload') {
      busy(b, Api.load(), '読み直しました');
    } else if (a === 'recalc') {
      busy(b, Api.recalc());
    } else if (a === 'kmap' && k) {
      UI.show('map');
      MapView.focus([k.lng, k.lat], 13);
    } else if (a === 'kdel' && k) {
      if (!confirm('起点「' + k.name + '」を消します。よいですか？')) return;
      busy(b, Api.delKiten(k.id), '消しました');
    } else if (a === 'kadd') {
      MapView.pick('起点にする場所を押してください', null, function (at) {
        UI.show('settei');
        if (!at) return;
        var name = prompt('この起点の名前（例：職場・病院）', '');
        if (!name) return;
        UI.toast('時間を計算しています…（30秒ほど）', 30000);
        Api.saveKiten({ name: name.trim(), lng: Math.round(at[0] * 1e6) / 1e6, lat: Math.round(at[1] * 1e6) / 1e6, bal: false })
          .then(function (r) { UI.toast(r.note || '足しました'); }, function (err) { UI.toast('足せませんでした：' + err.message, 6000); });
      });
    }
  });
  UI.$('settei').addEventListener('change', function (e) {
    if (e.target.dataset.set !== 'bal') return;
    var id = e.target.closest('li').dataset.id;
    var k = Api.S.kiten.find(function (x) { return x.id === id; });
    Api.saveKiten({ id: k.id, name: k.name, bal: e.target.checked }).catch(function (err) { UI.toast('保存できませんでした：' + err.message); });
  });

  return { render: render };
})();
