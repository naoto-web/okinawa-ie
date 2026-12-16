// api.js — スプレッドシート（GAS）との行き来と、手元の写し
// ・本物のデータはシート。スマホには「前回読んだ写し」だけ置く（IndexedDB `iesagashi`）＝電波がなくても見られる。書きこみは電波があるときだけ
// ・🔴合言葉は公開リポジトリに置かない＝最初の1回だけ ?k=合言葉 付きのURLで開く → IndexedDB に保存してURLから消す
// ・合言葉は人ごと＝だれが入れたか・だれの評価かはサーバーが決める
var Api = (function () {
  var URL = 'https://script.google.com/macros/s/AKfycbxs3EKsHB9HJVqjbIh1jPOvXm7pbgAhiGtMSJpdEF7AtmYC0Z93lx4ewJRV5mm1OIJnEQ/exec';
  var key = null, fns = [];
  var S = { who: '', people: {}, kiten: [], bukken: [], memo: {}, jikan: {}, site: {}, rank: {}, time: '', url: '', err: '' };

  function db() {
    return new Promise(function (ok, ng) {
      var rq = indexedDB.open('iesagashi', 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore('kv'); };
      rq.onsuccess = function () { ok(rq.result); };
      rq.onerror = function () { ng(rq.error); };
    });
  }
  function get(name) {
    return db().then(function (d) {
      return new Promise(function (ok, ng) {
        var rq = d.transaction('kv').objectStore('kv').get(name);
        rq.onsuccess = function () { ok(rq.result); };
        rq.onerror = function () { ng(rq.error); };
      });
    });
  }
  function put(name, v) {
    return db().then(function (d) {
      return new Promise(function (ok, ng) {
        var tx = d.transaction('kv', 'readwrite');
        if (v == null) tx.objectStore('kv').delete(name); else tx.objectStore('kv').put(JSON.parse(JSON.stringify(v)), name);
        tx.oncomplete = function () { ok(); };
        tx.onerror = function () { ng(tx.error); };
      });
    });
  }

  function emit() { fns.forEach(function (f) { f(); }); }
  function onChange(f) { fns.push(f); }
  function keep() { put('cache', S).catch(function (e) { UI.toast('手元の写しを保存できません：' + e); }); }

  // サーバーで「ほかの保存の順番待ち」が時間切れになったときの印（API.gs の withLock_ と、古い言い方の両方）
  // 時間切れのときは何も書かれていない＝もう1回送っても二重にならない（12/16 評価が保存できなかった件）
  var BUSY = /混んでいます|ロックのタイムアウト|Lock timeout/i;
  function call(action, body, tried) {
    if (!key) return Promise.reject(new Error('合言葉が未設定です（設定タブ）'));
    body = body || {};
    body.key = key;
    body.action = action;
    return fetch(URL, { method: 'POST', body: JSON.stringify(body) }).then(function (r) {
      if (!r.ok) throw new Error('通信エラー ' + r.status);
      return r.json();
    }, function () {
      throw new Error('つながりません（電波を確かめてください）');
    }).then(function (res) {
      if (!res.ok && BUSY.test(res.error || '')) {
        if (!tried) {
          UI.toast('混んでいるので、もう一度送っています…', 30000);
          return new Promise(function (ok) { setTimeout(ok, 3000); }).then(function () { return call(action, body, true); });
        }
        throw new Error('混んでいました。少し待ってからもう一度押してください');
      }
      if (!res.ok) throw new Error(res.error || '失敗');
      return res;
    });
  }

  function apply(res) {
    ['people', 'kiten', 'bukken', 'memo', 'jikan', 'site', 'rank', 'time', 'url'].forEach(function (k) { if (res[k] !== undefined) S[k] = res[k]; });
    if (res.who) S.who = res.who;
    S.err = '';
    keep();
    emit();
    return res;
  }

  function load() {
    return call('load').then(apply).catch(function (e) {
      S.err = String(e.message || e);
      emit();
      throw e;
    });
  }

  function putBukken(b) {
    var i = S.bukken.findIndex(function (x) { return x.id === b.id; });
    if (i >= 0) S.bukken[i] = b; else S.bukken.push(b);
    keep();
    emit();
    return b;
  }

  function saveBukken(b) { return call('saveBukken', { b: b }).then(function (res) { return putBukken(res.b); }); }
  function hyoka(id, m, memo) { return call('hyoka', { id: id, m: m, memo: memo }).then(function (res) { return putBukken(res.b); }); }
  function delBukken(id) {
    return call('delBukken', { id: id }).then(function () {
      S.bukken = S.bukken.filter(function (x) { return x.id !== id; });
      keep();
      emit();
    });
  }
  function saveMemo(mkey, name, m, memo) {
    return call('saveMemo', { mkey: mkey, name: name, m: m, memo: memo }).then(function (res) {
      S.memo[mkey] = res.memo;
      keep();
      emit();
    });
  }
  function setRank(code, name, rank) { return call('setRank', { code: code, name: name, rank: rank }).then(apply); }
  function rankOf(code) { return (S.rank || {})[code] || ''; }
  function saveKiten(k) { return call('saveKiten', { k: k }).then(apply); }
  function delKiten(id) { return call('delKiten', { id: id }).then(apply); }
  function recalc() { return call('recalc').then(function (r) { return load().then(function () { return r; }); }); }

  function setKey(k) {
    key = k;
    return put('key', k).then(function () { return load(); });
  }
  function clearKey() {
    key = null;
    S.who = '';
    return put('key', null).then(function () { return put('cache', null); }).then(emit);
  }

  // 起動：手元の写しを先に出す → ?k= があれば合言葉として保存してURLから消す → シートの最新を読む
  function start() {
    return Promise.all([get('key'), get('cache')]).then(function (r) {
      key = r[0] || null;
      if (r[1]) Object.keys(S).forEach(function (k) { if (r[1][k] !== undefined) S[k] = r[1][k]; });
      S.err = '';
    }).catch(function (e) { UI.toast('手元の保存が読めません：' + e); }).then(function () {
      emit();
      var m = location.search.match(/[?&]k=([^&]+)/);
      if (m) {
        history.replaceState(null, '', location.pathname);
        return setKey(decodeURIComponent(m[1])).then(function () {
          UI.toast('合言葉を保存しました（' + (S.people[S.who] || S.who) + '）');
        });
      }
      if (key) return load();
    }).catch(function (e) { UI.toast(String(e.message || e)); });
  }

  function name(who) { return S.people[who] || who || ''; }

  return {
    S: S, start: start, load: load, onChange: onChange, hasKey: function () { return !!key; }, setKey: setKey, clearKey: clearKey,
    saveBukken: saveBukken, hyoka: hyoka, delBukken: delBukken, saveMemo: saveMemo, saveKiten: saveKiten, delKiten: delKiten,
    recalc: recalc, name: name, setRank: setRank, rankOf: rankOf
  };
})();
