const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const count=(items,status)=>items.filter(r=>r.status===status).length;
const stamp=time=>new Date(time).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',hour12:false});
const pill=status=>'<b class="pill '+(status==='OK'?'pass':'fail')+'">'+esc(status)+'</b>';
function item(row) {
  const detail=[['前提条件',row.pre],['操作・入力値',row.steps],['期待結果',row.expected],['確認記録',row.note],
    ['確認した画面',row.url],['仕様・関連ケース',row.ref],['Excelの位置',row.title+'　'+row.index+'行目']];
  return `<details class="case" data-status="${row.status}" data-review="${row.review?'yes':'no'}">
  <summary><code>${row.key}</code><span>${esc(row.name)}</span><span>${row.review?'<b class="pill warn">要確認</b> ':''}${pill(row.status)}</span></summary>
  <div class="detail">${row.review?'<p class="notice">'+esc(row.review)+'</p>':''}
  <dl>${detail.filter(([,v])=>v).map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('')}</dl>
${row.image?'<details class="capture"><summary>実行時の画面を見る</summary><img loading="lazy" src="data:image/png;base64,'+row.image+'" alt="実行時の画面"></details>':''}
  </div></details>`;
}
export function report({started,finished,versions,hashes,rows,existing,errors}) {
  const ok=count(rows,'OK'), ng=count(rows,'NG'), skip=count(rows,'未実施');
  const review=rows.filter(r=>r.review);
  const passed=ok===rows.length && !errors.length && existing.every(x=>x.status==='OK');
  const blocks=Array.from({length:10},(_,i)=>{
    const part=rows.filter(r=>r.sheet===i+1);
    return `<section class="sheet" id="T${i+1}">
      <h2>${esc(part[0].title)}<small>${i===5?'JUnit':'ブラウザー'}　${count(part,'OK')} / ${part.length} 件 OK</small></h2>
      ${part.map(item).join('')}</section>`;
  });
  const overview=review.length?`<aside><b>確認しておきたい表示</b>${[...new Set(review.map(x=>x.review))].map(msg=>
    '<p>'+esc(msg)+' <strong>'+review.filter(x=>x.review===msg).length+'件</strong></p>').join('')}
    <button data-filter="review">該当ケースを表示</button></aside>`:'';
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>EIMS 総合演習　テスト実施結果</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f7fa;color:#183349;font:15px/1.65 "Yu Gothic UI",Meiryo,sans-serif}
main{width:min(1100px,94%);margin:28px auto 56px}header{background:#11385a;color:white;padding:27px 30px;border-radius:13px}
h1{font-size:clamp(22px,3vw,30px);line-height:1.5;margin:4px 0}header small{color:#cfdfef}
.stats{display:grid;grid-template-columns:1.5fr 1fr 1fr 1fr;gap:12px;margin-top:19px}
.stats div{padding:10px 14px;background:#ffffff14;border-radius:7px;font-weight:600}.stats strong{display:block;font-size:27px}
.stats .good{background:#b4efdc;color:#114c43}.stats .bad,.fail{color:#941d2e;background:#ffe3e5}
header p{margin:15px 0 0}aside,.notice{margin:16px 0;background:#fff5dc;color:#724400;padding:15px 20px;border-left:4px solid #d08a10}
aside p{margin:4px 0}section,.box{background:white;border:1px solid #d5e0ea;border-radius:9px;margin-top:15px;overflow:hidden}
h2,.box>summary{background:#e8eff6;margin:0;font-size:17px;font-weight:700;padding:12px 18px}
h2 small{float:right;font-size:14px;color:#496176;font-weight:500;padding-top:2px}
.toolbar{display:flex;align-items:center;gap:7px;flex-wrap:wrap;position:sticky;top:0;background:#f4f7fa;z-index:1;padding:13px 0}
input,button,select{background:white;border:1px solid #b6c7d6;border-radius:6px;padding:8px 11px;color:#183349;font:inherit}
input{flex:1;min-width:150px}button,summary{cursor:pointer}button.active{color:white;background:#1b547d}
#shown{padding-left:4px;color:#425c74}.case>summary{display:grid;grid-template-columns:155px 1fr auto;align-items:center;gap:8px;padding:11px 18px;border-top:1px solid #e2ebf1}
summary:hover,.case[open]>summary{background:#edf6fc}.case[open]>summary{font-weight:700}code{font-size:14px;color:#31577c}
.pill{display:inline-block;font-size:13px;border-radius:4px;padding:2px 9px}.pass{color:#11604d;background:#d8f3ea}.warn{color:#815000;background:#ffedc0}
.detail,.box>div{padding:5px 18px 14px}.detail{border-left:4px solid #79a6c9}dl{display:grid;grid-template-columns:130px 1fr;gap:8px}
dt{font-weight:700;color:#45637a}dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;min-width:0}.capture img{display:block;max-width:100%;margin:12px auto;border:1px solid #ccc}
.capture summary{color:#195987}.box code{overflow-wrap:anywhere;display:block}.box p{margin:8px 0}small{font-size:14px}footer{color:#47647a;margin-top:20px}
[hidden]{display:none!important}
@media(max-width:720px){.stats{grid-template-columns:1fr 1fr}header{padding:18px}h2 small{float:none;display:block}.case>summary{grid-template-columns:1fr auto;padding:10px}.case>summary>span:first-of-type{grid-row:2;grid-column:1/3}.toolbar{position:static}dl{display:block}dd{margin-bottom:9px}}
@media print{.toolbar,button{display:none}body{background:white}header{background:white;color:#123}header small{color:#123}.case{break-inside:avoid}}
</style></head><body><main>
<header><small>Spring Boot 総合演習　／　講師用　　${stamp(started)} ～ ${stamp(finished)}（日本時間）</small>
<h1>${passed?'全'+rows.length+'件の自動テストに合格しました':'テスト結果に未達成の項目があります'}</h1>
<div class="stats"><div class="${passed?'good':'bad'}">仕様書の合格数<strong>${ok} / ${rows.length}</strong></div><div>NG<strong>${ng} 件</strong></div><div>未実施<strong>${skip} 件</strong></div><div>OKのうち要確認<strong>${review.length} 件</strong></div></div>
<p>共通画面 130件　／　コンポーネント 45件　／　追加画面 76件<br>解答に付属する既存JUnitは別集計で ${count(existing,'OK')} / ${existing.length} 件 OK</p></header>
${errors.map(e=>'<p class="notice">'+esc(e)+'</p>').join('')}${overview}
<details class="box"><summary>実施条件と対象ファイル</summary><div>
<p>解答ZIPを毎回展開し、共通機能と追加機能のそれぞれで一時MySQLを作成。初期社員20名・6部署で開始しました。重複する共通6シートは1回だけ集計します。</p>
<p>検索結果が0件のとき、期待結果の「employees は空」には、Modelにemployeesを設定しない場合も含みます。検索結果画面に所定のメッセージが表示され、結果の表と件数が表示されないことを確認します。</p>
<p>Playwrightで画面を操作し、表示内容・リンク先・入力結果を確認します。幅1400・768・390pxで氏名リンクを開きます。配置や寸法の差だけでNGにはしません。写真の大きさや文字の重なりは目視でも確認してください。Bootstrapとアイコンは教材と同じ版を手元から読み込みます。</p>
<p>${esc(versions.java)}　／　MySQL ${esc(versions.mysql)}　／　Node.js ${esc(versions.node)}　／　ブラウザー ${esc(versions.browser)}</p>
<p>対象のファイルとSHA-256</p>${hashes.map(([n,h])=>'<p>'+esc(n)+'<code>'+h+'</code></p>').join('')}</div></details>
<details class="box"><summary>既存のJUnitテスト　${count(existing,'OK')} / ${existing.length} 件 OK</summary><div>
${existing.map(e=>'<p>'+pill(e.status)+'　'+(e.kind==='basic'?'共通':'追加')+'　'+esc(e.note)+'</p>').join('')}</div></details>
<div class="toolbar">
<button data-filter="all" class="active">全件</button><button data-filter="error">NG・未実施</button>
<button data-filter="review">要確認</button>
<select id="section" aria-label="対象シート"><option value="">全シート</option>${rows.filter(r=>r.index===6).map(r=>'<option value="T'+r.sheet+'">'+esc(r.title)+'</option>').join('')}</select>
<input id="keyword" placeholder="ID・テスト項目・メッセージを検索" aria-label="キーワード検索"><span id="shown"></span></div>
<small>項目をクリックすると、Excelの行番号、入力値、期待結果、実際の確認記録が開きます。</small>
${blocks.join('')}
<footer>「要確認」は自動判定に合格した項目のうち、表示を目視で確認したいものです。受講者の実装を採点する場合は、テストが想定する画面構造や文言の違いにもご注意ください。</footer>
<script>
let filter='all';
const input=document.querySelector('#keyword'),sel=document.querySelector('#section');
function update(){
 let visible=0;
 const key=input.value.toLowerCase().trim();
 const byId=/^(t[0-9]{4}-)?(at|tc)[0-9]{3}$/.test(key);
 for(const group of document.querySelectorAll('.sheet')){
  let any=false;
  for(const r of group.querySelectorAll('.case')){
   const match=(!sel.value||sel.value===group.id) && (byId?r.querySelector('code').textContent:r.textContent).toLowerCase().includes(key) &&
    (filter==='all'||(filter==='error'&&r.dataset.status!=='OK')||(filter==='review'&&r.dataset.review==='yes'));
   r.hidden=!match;
   if(match){visible++;any=true;}
  }
  group.hidden=!any;
 }
 document.querySelector('#shown').textContent=visible+' 件';
 document.querySelectorAll('.toolbar button').forEach(b=>b.classList.toggle('active',b.dataset.filter===filter));
}
document.querySelectorAll('button[data-filter]').forEach(b=>b.onclick=()=>{
 filter=b.dataset.filter;
 if(b.closest('aside')||filter==='all'){input.value='';sel.value='';}
 update(); document.querySelector('.toolbar').scrollIntoView();
});
input.oninput=sel.onchange=update;update();
</script></main></body></html>`;
}
