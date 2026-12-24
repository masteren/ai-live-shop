// 視聴者ページ(index.html)のスクリプト
// ================= 状態 =================
const $ = (id) => document.getElementById(id);
// 認証は HttpOnly Cookie(JS からは読めない)。JS が持つのは表示用のユーザー名と CSRF トークンだけ
let username = '';
let csrf = '';
let products = [], featured = null, cart = [];
let soundOn = false, ws = null;
const audioQueue = []; let playing = false;
let authMode = 'login';
let pendingAfterAuth = null;

const LOW_STOCK = 15;   // 在庫がこれ以下なら色を変える(サーバ側の host_rules.LOW_STOCK と同じ値)
const yen = (n) => '¥' + Number(n).toLocaleString('ja-JP');
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg){
  document.querySelectorAll('.toast').forEach(t=>t.remove());
  const t = document.createElement('div'); t.className='toast'; t.textContent = msg;
  $('toastBox').appendChild(t); setTimeout(()=>t.remove(), 2600);
}
// 更新系のリクエストには CSRF トークンを付ける(Cookie は同一オリジンの fetch に自動で付く)
function authHeaders(){ return { 'Content-Type':'application/json', 'X-CSRF-Token': csrf }; }
function setSession(user, csrfToken){
  username = user || ''; csrf = csrfToken || '';
  $('userBtn').textContent = username ? `${username} さん` : 'ログイン';
}

// ================= モーダルの開閉とフォーカス =================
// 最後に操作した要素。モーダルを閉じたあとの戻り先に使う
// (activeElement では分からない:Safari は押したボタンにフォーカスを移さず、送信ボタンや質問の候補も移さないようにしている)
let lastPressed = null, modalOpener = null;
['click', 'keydown'].forEach(type=>document.addEventListener(type, (e)=>{
  if (e.isTrusted) lastPressed = e.target.closest('a,button,input');
}, true));
// 開くモーダルは常に1つ。カート → 決済のように続けて開いたときは、最初に開いたボタンを戻り先のままにする
function openModal(id){
  const current = document.querySelector('.mask.open');
  if (current) current.classList.remove('open'); else modalOpener = lastPressed;
  $(id).classList.add('open');
  $(id).querySelector('.modal').focus();
}
function closeModal(){
  const current = document.querySelector('.mask.open');
  if (!current) return;
  current.classList.remove('open');
  // スマホで入力欄に戻すと入力中の表示(body.chatting)に切り替わってしまうので、隣の送信ボタンに戻す
  const back = modalOpener === $('input') && chatMQ.matches ? $('sendBtn') : modalOpener;
  modalOpener = null;
  if (back) back.focus({ preventScroll:true });
}
// 中身を描き直してフォーカスのあった要素が消えたとき、モーダルの中に戻す
function refocusModal(){
  const modal = document.querySelector('.mask.open .modal');
  if (modal && !modal.contains(document.activeElement)) modal.focus();
}
// Tab・Shift+Tab をモーダルの中で一周させる(aria-modal だけでは Tab は外に出てしまう)
document.addEventListener('keydown', (e)=>{
  const modal = document.querySelector('.mask.open .modal');
  if (e.key!=='Tab' || !modal) return;
  const items = [...modal.querySelectorAll('button:not(:disabled), a[href], input, [tabindex="0"]')];
  const first = items[0] || modal, last = items[items.length-1] || modal, now = document.activeElement;
  const outside = now===modal || !modal.contains(now);
  if (e.shiftKey ? (outside || now===first) : (!modal.contains(now) || now===last || !items.length)){
    e.preventDefault(); (e.shiftKey ? last : first).focus();
  }
});
document.addEventListener('keydown', (e)=>{ if (e.key==='Escape') closeModal(); });
['drawerMask', 'payMask', 'authMask'].forEach(id=>{
  $(id).addEventListener('click', (e)=>{ if (e.target===$(id)) closeModal(); });
});

// ================= 認証 =================
function openAuth(after){ $('input').blur(); pendingAfterAuth = after || null; $('authErr').textContent=''; openModal('authMask'); }
function setAuthMode(m){
  authMode = m;
  const login = m==='login';
  $('authTitle').textContent = login ? 'ログイン' : '新規登録';
  $('authSubmit').textContent = login ? 'ログイン' : '登録する';
  $('authLead').textContent = login ? 'はじめての方は' : '登録済みの方は';
  $('authToggle').textContent = login ? '新規登録' : 'ログイン';
  $('authPass').autocomplete = login ? 'current-password' : 'new-password';
}
$('authToggle').onclick = () => setAuthMode(authMode==='login' ? 'register' : 'login');
$('authClose').onclick = closeModal;
$('authSubmit').onclick = () => {
  const u = $('authUser').value.trim(), p = $('authPass').value;
  if (!u || !p){ $('authErr').textContent = 'ユーザー名とパスワードを入力してください'; return; }
  postAuth(authMode, { username:u, password:p });
};
$('guestBtn').onclick = async () => {
  $('guestBtn').disabled = true;
  await postAuth('guest');
  $('guestBtn').disabled = false;
};
// ログイン・新規登録・ゲスト参加で共通(path は login / register / guest)
async function postAuth(path, body){
  const opts = body ? { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) } : { method:'POST' };
  const res = await fetch(`/api/auth/${path}`, opts).catch(()=>null);
  if (!res){ $('authErr').textContent = '通信エラーが発生しました'; return; }
  const data = await res.json().catch(()=>({}));
  if (!res.ok){ $('authErr').textContent = data.detail || 'エラーが発生しました'; return; }
  setSession(data.username, data.csrf_token);
  closeModal();
  reconnect();   // WebSocket は接続時に Cookie で認証するため、ログイン後に張り直す
  refreshCart();
  toast(`ようこそ、${username}さん`);
  if (pendingAfterAuth){ const f = pendingAfterAuth; pendingAfterAuth = null; f(); }
}
const isGuest = () => username.startsWith('ゲスト');   // 新規登録では「ゲスト」で始まる名前を使えない
$('userBtn').onclick = async () => {
  if (!username) return openAuth();
  const msg = isGuest()
    ? `${username} さん、ログアウトしますか?\nゲストはパスワードがないため、同じ名前には戻れません(注文履歴も見られなくなります)。`
    : `${username} さん、ログアウトしますか?`;
  if (confirm(msg)){
    await fetch('/api/auth/logout', { method:'POST', headers: authHeaders() }).catch(()=>{});
    setSession('', '');
    cart=[]; renderCartUI();
    reconnect();
  }
};
// ページ読み込み時:Cookie が有効ならログイン状態と CSRF トークンを復元
async function checkSession(){
  const res = await fetch('/api/auth/me').catch(()=>null);
  if (res && res.ok){ const d = await res.json(); setSession(d.username, d.csrf_token); }
  else setSession('', '');
}

// ================= 花奈:表情と発話 =================
let emoTimer=null, talkTimer=null, lastReplyId=null;
function setEmotion(emo){
  showEmotion(emo);
  clearTimeout(emoTimer);
  emoTimer = setTimeout(()=>showEmotion('normal'), 8000);
}
// 3D には表情を渡す。3D がまだ・使えないときは、立ち絵の画像を切り替える(3D 表示中は画像を読み込まない)
function showEmotion(emo){
  window.HANA && window.HANA.setEmotion(emo || 'normal');
  if (window.HANA && window.HANA.ready) return;
  $('hostStill').src = `/static/host/hana_${['happy','excited','troubled','shy'].includes(emo) ? emo : 'normal'}.png`;
}
// 文字は host_reply で先に届き、音声は合成が終わってから host_audio で届く
function hostSpeak(text, emotion, audioPending){
  $('bubbleText').textContent = text;
  setEmotion(emotion);
  $('avatarBox').classList.add('talking');
  clearTimeout(talkTimer);
  if (soundOn && audioPending){
    // 音声がまもなく届く:口パクは音声に合わせるので、ここでは始めない。届かなかったとき(合成の失敗)に備えて時間で解除
    talkTimer = setTimeout(()=>$('avatarBox').classList.remove('talking'), 8000);
  } else {
    const dur = Math.min(text.length*150, 10000);
    window.HANA && window.HANA.talkFor(dur);   // 音声がないとき:文章の長さに合わせて口を動かす
    talkTimer = setTimeout(()=>$('avatarBox').classList.remove('talking'), dur);
  }
}
function hostAudio(audioUrl){
  if (!soundOn) return;
  clearTimeout(talkTimer);
  $('avatarBox').classList.add('talking');
  audioQueue.push(audioUrl); playNext();
}
function playNext(){
  if (playing || !audioQueue.length) return;
  playing = true;
  const a = new Audio(audioQueue.shift());
  window.HANA && window.HANA.attachAudio(a);   // 実際の音声に合わせて口を動かす
  a.onended = a.onerror = () => { playing=false; $('avatarBox').classList.remove('talking'); playNext(); };
  a.play().catch(()=>{ playing=false; $('avatarBox').classList.remove('talking'); });
}
$('soundBtn').onclick = () => {
  soundOn = !soundOn;
  window.HANA && window.HANA.resumeAudio();   // 利用者の操作の中で AudioContext を有効にする(口の動きの解析に使う)
  $('soundBtn').textContent = soundOn ? '音声 オン' : '音声 オフ';
  $('soundBtn').setAttribute('aria-pressed', soundOn);
  updateStageSound();
};
// 配信画面の「音声を聞く」は、音声の合成が使えて、オフのときだけ出す。押したときの処理はナビのボタンと同じ
let ttsReady = false;
function updateStageSound(){ $('stageSound').hidden = !ttsReady || soundOn; }
$('stageSound').onclick = () => { $('soundBtn').click(); $('soundBtn').focus({ preventScroll:true }); };

// ================= コメント =================
// サーバの時刻(ISO 8601、UTC)を、見ている人の地域の「12:34」にする。ないときは今の時刻
const hhmm = (ts) => (ts ? new Date(ts) : new Date()).toLocaleTimeString('ja-JP', { hour:'2-digit', minute:'2-digit' });
function addComment(nick, text, cls='', ts=null){
  const box = $('comments');
  const div = document.createElement('div');
  div.className = 'cm ' + cls;
  div.innerHTML = `<b>${esc(nick)}</b>${esc(text)}<time>${hhmm(ts)}</time>`;
  box.insertBefore(div, typingEl.parentNode===box ? typingEl : null);   // 「入力中」が出ていれば、その上に入れる
  while (box.children.length > 80) box.removeChild(box.firstChild);
  box.scrollTop = box.scrollHeight;
}

// 花奈の「入力中」:自分がコメントを送ったら出し、返答(host_reply)が届いたら消す。
// 雑談などで返答がないときは、8 秒たったら薄くして(.bye)から消す
const typingEl = document.createElement('div');
typingEl.className = 'typing';
typingEl.innerHTML = '花奈が入力中<span aria-hidden="true"><i></i><i></i><i></i></span>';
let typingTimer = null;   // 出している間だけ値が入る
function showTyping(){
  clearTimeout(typingTimer);
  typingEl.classList.remove('bye');
  const box = $('comments');
  box.appendChild(typingEl);
  box.scrollTop = box.scrollHeight;
  typingTimer = setTimeout(()=>{ typingEl.classList.add('bye'); typingTimer = setTimeout(hideTyping, 400); }, 8000);
}
function hideTyping(){ clearTimeout(typingTimer); typingTimer = null; typingEl.remove(); }

// ================= 商品 =================
async function loadProducts(){
  products = await (await fetch('/api/products')).json();
  featured = (featured && products.find(p=>p.id===featured.id)) || products[0] || null;
  renderFeatured(); renderStrip(); renderShelf(); renderRibbon();
}
// 画像のない商品(管理画面で追加したもの)は絵文字で代用する
function thumbHtml(p){
  return p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy">` : esc(p.emoji);
}
// 割引率(%)。通常価格より安いときだけ。計算はここ1か所(サーバ側の host_rules.off_rate と同じ式)
function offRate(p){
  return p.original_price > p.price && p.price > 0 ? Math.round((1 - p.price / p.original_price) * 100) : 0;
}
const offText = (p) => offRate(p) ? `${offRate(p)}%OFF` : '';
const stockText = (p) => p.stock > 0 ? `残り${p.stock}点` : '在庫切れ';

// 配信画面のすぐ下の「紹介中の商品」
function renderFeatured(){
  $('productCard').hidden = !featured;
  if (!featured) return;
  $('pImg').innerHTML = thumbHtml(featured);
  $('pTag').textContent = featured.tag || '紹介中';
  $('pName').textContent = featured.name;
  $('pDesc').textContent = featured.description;
  $('pPrice').textContent = yen(featured.price);
  $('pOrig').textContent = offRate(featured) ? yen(featured.original_price) : '';
  $('pOff').textContent = offText(featured);
  $('pStock').textContent = stockText(featured);
  $('pStock').classList.toggle('low', featured.stock <= LOW_STOCK);
  $('buyBtn').disabled = featured.stock <= 0;
}
function setFeaturedById(id){ const p = products.find(x=>x.id===id); if (p){ featured=p; renderFeatured(); markStrip(); } }
$('buyBtn').onclick = () => featured && addToCart(featured.id);

// 配信画面の下の横並び。押すと紹介中の商品が切り替わる(商品カードが画面の外にあれば、見える位置まで動かす)
function renderStrip(){
  $('productStrip').innerHTML = products.map(p=>`
    <button data-pick="${p.id}">
      <div class="simg">${thumbHtml(p)}</div>
      <div class="sname">${esc(p.name)}</div>
      <div class="sprice">${yen(p.price)}</div>
    </button>`).join('');
  $('productStrip').querySelectorAll('[data-pick]').forEach(b=>{ b.onclick = ()=>{ setFeaturedById(+b.dataset.pick); $('productCard').scrollIntoView({ block:'nearest' }); }; });
  markStrip();
}
// 紹介中の印(aria-pressed。見た目も live.css がこの属性で変える)だけを付け替える。
// 並びごと作り直すと、キーボードで押したボタンが消えてフォーカスが外れる
function markStrip(){
  $('productStrip').querySelectorAll('[data-pick]').forEach(b=>b.setAttribute('aria-pressed', !!featured && featured.id===+b.dataset.pick));
}

// 「本日の商品」の一覧
function renderShelf(){
  $('productsCount').textContent = products.length ? `${products.length}点` : '';
  $('shelf').innerHTML = products.map(p=>`
    <article class="item">
      <div class="item-img">${thumbHtml(p)}</div>
      <div class="item-main">
        ${p.tag ? `<span class="ptag">${esc(p.tag)}</span>` : ''}
        <h3>${esc(p.name)}</h3>
        <p>${esc(p.description)}</p>
      </div>
      <div class="item-buy">
        <div class="item-price"><b>${yen(p.price)}</b>${offRate(p) ? `<em>${offText(p)}</em>` : ''}</div>
        <div class="item-sub">${offRate(p) ? `<s>${yen(p.original_price)}</s>` : ''}<span class="pstock${p.stock <= LOW_STOCK ? ' low' : ''}">${stockText(p)}</span></div>
      </div>
      <div class="item-actions">
        <button class="btn" data-cart="${p.id}" ${p.stock<=0 ? 'disabled' : ''}>カートに入れる</button>
        <button class="linkbtn" data-ask="${p.id}">花奈に質問する</button>
      </div>
    </article>`).join('');
  $('shelf').querySelectorAll('[data-cart]').forEach(b=>{ b.onclick = ()=>addToCart(+b.dataset.cart); });
  $('shelf').querySelectorAll('[data-ask]').forEach(b=>{ b.onclick = ()=>askAbout(+b.dataset.ask); });
}
// 一覧の「花奈に質問する」:その商品を紹介中にして、質問を代わりに送る
function askAbout(id){
  const p = products.find(x=>x.id===id);
  setFeaturedById(id);
  $('live').scrollIntoView();
  trySend(`${p.name}について教えてください`);
}
// 帯の割引率は商品データから計算する(値引き中の商品がなければ出さない)
function renderRibbon(){
  const maxOff = Math.max(0, ...products.map(offRate));
  $('ribbonText').textContent = '全国送料無料・ご注文から3〜5日でお届け' + (maxOff ? `・最大${maxOff}%OFF` : '');
}
function focusAsk(){ $('live').scrollIntoView(); setTimeout(()=>$('input').focus({ preventScroll:true }), 350); }
$('heroAsk').onclick = focusAsk;
$('askBubble').onclick = focusAsk;
// 右下の丸いボタンは、ライブ欄が画面に見えている間は隠す(送信ボタンに重なる。見えているなら不要)
// 対応していないブラウザでは出したままにする(ここで例外になると、このあとのカートや送信の処理まで登録されない)
if ('IntersectionObserver' in window){
  new IntersectionObserver(([e])=>{ $('askBubble').classList.toggle('away', e.isIntersecting); }, { threshold: 0.25 })
    .observe(document.querySelector('.livegrid'));
}

// ================= カート =================
async function refreshCart(){
  if (!username){ cart=[]; renderCartUI(); return; }
  const res = await fetch('/api/cart');
  cart = res.ok ? await res.json() : [];
  renderCartUI();
}
const cartSum = () => cart.reduce((s,c)=>s+c.quantity*c.product.price, 0);
function renderCartUI(){
  const count = cart.reduce((s,c)=>s+c.quantity,0);
  $('cartInfo').textContent = count ? `カートに${count}点` : '';
  $('bagCount').textContent = count || '';
  $('cartCount').textContent = count ? `(${count}点)` : '';
  $('cartTotal').textContent = yen(cartSum());
  $('toPayBtn').disabled = !count;
  $('toPayBtn').hidden = !count;   // 空のときは「レジに進む(¥0)」を出さず、「本日の商品を見る」だけにする
  $('cartList').innerHTML = cart.length
    ? cart.map(c=>`<div class="cartrow">
        <div class="thumb">${thumbHtml(c.product)}</div>
        <span class="nm">${esc(c.product.name)} × ${c.quantity}</span>
        <span>${yen(c.product.price*c.quantity)}</span><button class="linkbtn" data-rm="${c.id}">削除</button></div>`).join('')
    : `<p class="cartempty">${username ? 'カートに商品はありません。' : 'カートを使うには、ログインまたはゲスト参加が必要です。'}<br>
        <a class="btn" href="#products" data-shop>本日の商品を見る</a></p>`;
  $('cartList').querySelectorAll('[data-rm]').forEach(b=>{
    b.onclick = async ()=>{ await fetch(`/api/cart/${b.dataset.rm}`, { method:'DELETE', headers:authHeaders() }); await refreshCart(); refocusModal(); };
  });
  // 「本日の商品を見る」:モーダルを閉じ、あとはリンクの動作で一覧(#products)へ移る
  $('cartList').querySelectorAll('[data-shop]').forEach(a=>{ a.onclick = closeModal; });
}
async function addToCart(productId){
  if (!username) return openAuth(()=>addToCart(productId));
  const res = await fetch('/api/cart', { method:'POST', headers: authHeaders(), body: JSON.stringify({product_id:productId, quantity:1}) });
  if (!res.ok){ const e = await res.json().catch(()=>({})); toast(e.detail||'エラーが発生しました'); return; }
  toast('カートに追加しました');
  refreshCart();
}
const openDrawer = ()=>{ openModal('drawerMask'); refreshCart(); };
$('drawerBtn').onclick = openDrawer;
$('bagBtn').onclick = openDrawer;
$('drawerClose').onclick = closeModal;

// ================= 決済(モック) =================
const PAY_METHODS = [
  { id:'credit_card', label:'クレジットカード' },
  { id:'convenience_store', label:'コンビニ払い' },
  { id:'paypay', label:'PayPay' },
];
let payMethod = 'credit_card';
$('toPayBtn').onclick = () => {
  if (!username) return openAuth();
  if (!cart.length) return;
  renderPayStep1();
  openModal('payMask');
};
function bindClosePay(){
  const b = $('payBody').querySelector('[data-close-pay]');
  b.onclick = closeModal;
  if ($('payMask').classList.contains('open')) b.focus();   // 処理中に閉じられていたら、フォーカスを奪わない
}
function renderPayStep1(){
  $('payBody').innerHTML = `
    <h3 id="payTitle">お支払い方法</h3>
    <div class="note">合計 <b>${yen(cartSum())}</b>(送料無料)</div>
    <div role="radiogroup" aria-labelledby="payTitle">
    ${PAY_METHODS.map(m=>`<div class="payopt" role="radio" data-pay="${m.id}"><span class="radio"></span>${m.label}</div>`).join('')}
    </div>
    <div class="note">※デモのため実際の決済は行われません</div>
    <button class="primarybtn" id="payGo">注文を確定する</button>
    <div class="switchline"><button class="linkbtn" id="payCancel">キャンセル</button></div>`;
  // ラジオボタンと同じ操作:Tab で選択中の1つに移り、矢印キーで選び替える
  const opts = [...$('payBody').querySelectorAll('[data-pay]')];
  const select = (d)=>{
    payMethod = d.dataset.pay;
    opts.forEach(o=>{ const on = o===d; o.classList.toggle('sel', on); o.setAttribute('aria-checked', on); o.tabIndex = on ? 0 : -1; });
  };
  select(opts.find(o=>o.dataset.pay===payMethod));
  opts.forEach((d,i)=>{
    d.onclick = ()=>select(d);
    d.onkeydown = (e)=>{
      const step = { ArrowDown:1, ArrowRight:1, ArrowUp:-1, ArrowLeft:-1, ' ':0, Enter:0 }[e.key];
      if (step===undefined) return;
      e.preventDefault();
      const next = opts[(i + step + opts.length) % opts.length];
      select(next); next.focus();
    };
  });
  $('payCancel').onclick = closeModal;
  $('payGo').onclick = doPay;
}
async function doPay(){
  $('payBody').innerHTML = `<h3 id="payTitle">決済処理中</h3><div class="spinner"></div>
    <div class="note">${PAY_METHODS.find(m=>m.id===payMethod).label}で処理しています…</div>`;
  refocusModal();
  // 決済はモックで、待つ相手がいない。処理中の画面が一瞬で消えないよう 1.2 秒だけ見せる
  await new Promise(r=>setTimeout(r,1200));
  const res = await fetch('/api/orders/checkout', { method:'POST', headers: authHeaders(), body: JSON.stringify({payment_method: payMethod}) });
  const data = await res.json().catch(()=>({}));
  $('payBody').innerHTML = res.ok
    ? `<div class="successcheck">✓</div>
      <h3 id="payTitle">ご注文ありがとうございます</h3>
      <div class="note">注文番号 #${data.id} / ${yen(data.total)}<br>デモのため、商品は発送されません</div>
      <button class="primarybtn" data-close-pay>配信にもどる</button>`
    : `<h3 id="payTitle">決済に失敗しました</h3>
      <div class="note">${esc(data.detail||'エラーが発生しました')}</div>
      <button class="primarybtn" data-close-pay>閉じる</button>`;
  bindClosePay(); refreshCart(); loadProducts();
}

// ================= WebSocket =================
let pendingSend = null;   // 接続確立前に送ろうとしたコメント(ログイン直後など)
function connect(){
  const proto = location.protocol==='https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/ws/live`);
  ws.onopen = ()=>{
    $('connState').textContent = '';
    if (pendingSend){ const t = pendingSend; pendingSend = null; trySend(t); }
  };
  ws.onclose = ()=>{ $('connState').textContent = '再接続中…'; setTimeout(connect, 2000); };
  ws.onmessage = (ev)=>{
    const m = JSON.parse(ev.data);
    switch (m.type){
      case 'history':   // 接続直後に届く最近のコメント。再接続のときに二重にならないよう、一覧を作り直す
        $('comments').replaceChildren();
        m.items.forEach(c=>{
          if (c.kind==='host') addComment('花奈', c.text, 'host', c.ts);
          else addComment(c.nickname, c.text, c.nickname===username ? 'me' : '', c.ts);
        });
        if (typingTimer) showTyping();   // ログイン直後に送ったとき(履歴より先に送信している)は、消えた「入力中」を出し直す
        break;
      case 'viewers':
        $('viewers').textContent = m.count;
        $('stageViewers').textContent = `${m.count}人が視聴中`;
        break;
      case 'comment': addComment(m.nickname, m.text, m.nickname===username?'me':'', m.ts); break;
      case 'host_reply':
        hideTyping();
        addComment('花奈', m.text, 'host', m.ts);   // 表示名は字幕と揃える(m.nickname は読み上げ用のカタカナ表記)
        if (m.product_id) setFeaturedById(m.product_id);
        lastReplyId = m.id;
        hostSpeak(m.text, m.emotion, m.audio_pending);
        break;
      case 'host_audio':
        if (m.id === lastReplyId) hostAudio(m.audio_url);   // すでに次の発言に移っていたら、古い音声は流さない
        break;
      case 'purchase':
        addComment('お知らせ', `${m.nickname}さんが ${m.items.map(i=>`${i.name}×${i.quantity}`).join('、')} を購入しました`, 'sys', m.ts);
        if (m.stocks){ products.forEach(p=>{ if (m.stocks[p.id]!==undefined) p.stock=m.stocks[p.id]; }); renderFeatured(); renderShelf(); }
        break;
      case 'products_changed': loadProducts(); break;
      case 'error': hideTyping(); toast(m.message); if (!username) openAuth(); break;
    }
  };
}
// ログイン/ログアウト後に張り直す(サーバは接続時の Cookie でユーザーを判定するため)
function reconnect(){
  if (ws){ ws.onclose = null; ws.close(); }
  connect();
}
function trySend(text){
  text = (text||'').trim();
  if (!text) return;
  if (!username) return openAuth(()=>trySend(text));
  if (!ws || ws.readyState!==1){ pendingSend = text; return; }
  ws.send(JSON.stringify({ type:'comment', text }));   // トークンは送らない(接続時に Cookie で認証済み)
  showTyping();
}
$('sendBtn').onclick = ()=>{ trySend($('input').value); $('input').value=''; };
$('input').addEventListener('keydown', (e)=>{
  // 日本語入力で変換を確定する Enter は送信にしない(isComposing。古い Safari は keyCode 229 で判定)
  if (e.key==='Enter' && !e.isComposing && e.keyCode!==229){ e.preventDefault(); trySend($('input').value); $('input').value=''; }
});
// 質問の候補:押すと、書いてある文をそのまま送る(入力中の文は消さない)
$('suggest').querySelectorAll('button').forEach(b=>{ b.onclick = ()=>trySend(b.textContent); });

// ================= スマホ:入力中の表示 =================
// キーボードが出ると見える範囲が狭くなり、配信画面が画面外に押し出される。
// 入力中だけ「配信画面(上)+コメント(下)」をキーボードの上に固定して表示する(見た目は live.css の body.chatting)
const chatMQ = matchMedia('(max-width:600px)');
const vv = window.visualViewport;
function fitChat(){
  const s = document.documentElement.style;
  s.setProperty('--vv-top', (vv ? vv.offsetTop : 0) + 'px');
  s.setProperty('--vv-h', (vv ? vv.height : innerHeight) + 'px');
}
let chatScrollY = 0;
function setChatting(on){
  on = on && chatMQ.matches;
  if (on === document.body.classList.contains('chatting')) return;
  // 配信画面とコメント欄が抜けてもページの高さが変わらないようにする
  $('live').style.minHeight = on ? $('live').offsetHeight + 'px' : '';
  document.body.classList.toggle('chatting', on);
  if (on){
    chatScrollY = scrollY;
    fitChat();
    const box = $('comments'); box.scrollTop = box.scrollHeight;
  } else {
    // キーボードを出すときに iOS がページを勝手にスクロールするので、入力前の位置に戻す
    window.scrollTo({ top: chatScrollY, behavior: 'instant' });
  }
}
$('input').addEventListener('focus', ()=>setChatting(true));
$('input').addEventListener('blur', ()=>setChatting(false));
if (vv){ vv.addEventListener('resize', fitChat); vv.addEventListener('scroll', fitChat); }
chatMQ.addEventListener('change', ()=>{ if (!chatMQ.matches) setChatting(false); });
// 送信ボタンや質問の候補を押しても入力欄からフォーカスを外さない(キーボードが閉じず、続けて入力できる)
['sendBtn', 'suggest'].forEach(id=>$(id).addEventListener('mousedown', (e)=>e.preventDefault()));
$('chatClose').onclick = ()=>$('input').blur();

// ================= 起動 =================
setAuthMode('login');
// 音声のクレジット(VOICEVOX の利用規約に従い、キャラクター名を表示する)と、回答生成の表示
fetch('/api/meta').then(r=>r.json()).then(m=>{
  $('ttsCredit').textContent = m.tts_credit || 'なし(文字のみ)';
  ttsReady = !!m.tts_credit; updateStageSound();
  $('llmCredit').textContent = m.llm;
}).catch(()=>{});
// 接続はログイン状態が分かってから(履歴の中の自分のコメントを見分けるため)
checkSession().catch(()=>{}).then(()=>{ refreshCart(); connect(); }); loadProducts();
