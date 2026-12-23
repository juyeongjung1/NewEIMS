import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {context,group,visit,click,at,has,lacks,clean,field,labels,cells,numbers,entry,initial,searchForms,search,warning,
  emptyResult,registered,fill,retained,masked,rowDB,countDB,deptOptions,
  passwordError,blankPasswords,lengthError} from './browser.mjs';
import {retirement} from './retirement.mjs';

const names={10001:'長嶋 陽翔',10002:'中田 結衣'};
const general=['トップページ','社員情報検索','社員情報登録'];
const management=['全社員一覧','退職者管理'];
const authError='社員番号またはパスワードが正しくありません。';
const headerArea=p=>p.locator('header,nav,[role="banner"]').filter({has:p.getByText('EIMS',{exact:true})}).last();
const sidebar=p=>p.locator('aside,nav,[role="navigation"]').filter({has:p.getByText('社員情報検索',{exact:true})}).last();
async function menus(p,who) {
  const items=(await sidebar(p).locator('a:visible').allInnerTexts()).map(clean);
  assert.deepEqual(items,who===10001?[...general,...management]:general);
  const header=clean(await headerArea(p).innerText());
  if(who) {
    assert(header.replaceAll(' ','').includes('ようこそ、'+names[who].replace(' ','')+'さん'));
    assert(header.includes('ログアウト') && !header.includes('ログイン'));
  } else {
    assert(header.includes('ログイン') && !header.includes('ログアウト') && !header.includes('ようこそ'));
    assert.equal(await headerArea(p).locator('a[href^="/detail/"]').count(),0);
  }
  return items.join('、');
}
async function submit(p,no,password) {
  await field(p,'empNo').fill(String(no));await field(p,'password').fill(password);
  await click(p,p.locator('form[action^="/login"] button'));
}
async function login(p,no,password='password') {
  await p.context().clearCookies();
  await visit(p,'/login');await submit(p,no,password);
}
async function as(p,no) {
  await login(p,no);at(p,'/index');await menus(p,no);
}
async function logout(p) {
  await click(p,'ログアウト');at(p,'/login');await has(p,'EIMS ログイン');
}
async function anonymous(p) {
  await p.context().clearCookies();await visit(p,'/index');
}
async function actions(p,change,retire) {
  const expected=['戻る',...(change?['変更']:[]),...(retire?['退職処理']:[])];
  assert.deepEqual((await labels(p,'main a:visible,main button:visible')).sort(),expected.sort());
  return expected.join('、');
}
async function count(p,n) {
  const text=clean(await p.locator('main').innerText()).replaceAll(' ','');
  assert(text.includes('検索件数：'+n+'件'),'表示件数が'+n+'件と一致しません');
  assert.equal(await p.locator('tbody tr:visible').count(),n);
}
async function photo(p,id,root,inTable=true) {
  const image=inTable?entry(p,id).locator('img'):p.locator('main img');
  const url='/images/'+id+'.png';
  assert.equal(await image.getAttribute('src'),url);
  assert(await image.isVisible());
  const size=await image.evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight];});
  assert(size.every(v=>v>0));
  const png=await p.request.get(url);
  assert(png.ok());
  assert((await png.body()).equals(fs.readFileSync(path.join(root,'src/main/resources/static',url))),'画像の内容が不一致 '+url);
  return url;
}
const allColumns=['顔写真','社員番号','氏名','部署','権限','状態'];
async function columns(p) {
  assert.deepEqual(await labels(p,'main thead th'),allColumns);
  assert.equal(await p.locator('main tbody button:visible').count(),0);
}
// 表示や操作の欠落はNG。配置と寸法は目視確認の参考にする。
async function layout(p,review) {
  const areas=[headerArea(p),sidebar(p),p.getByRole('main')];
  for(const area of areas) assert(await area.isVisible(),'ヘッダー、メニューまたは本文が非表示');
  const [header,side,main]=await Promise.all(areas.map(area=>area.boundingBox()));
  if(header.y>=main.y+main.height/2 || side.x+side.width/2>=main.x)
    review('ヘッダーと左メニューの配置を確認してください。');
}
async function responsive(p,kind,dir,review) {
  const widths=[];
  try {
    for(const width of [1400,768,390,1400]) {
      await p.setViewportSize({width,height:900});
      await p.evaluate(()=>document.fonts.ready);
      const result=await p.locator('main table').evaluate(table=>{
        const rows=[...table.tBodies[0].rows];
        const complete=rows.length>0 && rows.every(row=>row.cells.length===6 &&
          ['img','a'].every(tag=>row.querySelector(tag)?.checkVisibility()));
        const separated=complete && rows.every((row,i)=>{
          const box=row.getBoundingClientRect();
          const img=row.querySelector('img').getBoundingClientRect();
          const link=row.querySelector('a').getBoundingClientRect();
          return (!i || box.top>=rows[i-1].getBoundingClientRect().bottom-1)
            && img.top>=box.top-1 && img.bottom<=box.bottom+1 && link.top>=box.top-1 && link.bottom<=box.bottom+1
            && link.width>0 && link.height>0
            && [...row.cells].every(c=>c.scrollWidth<=c.clientWidth+1);
        });
        return {complete,separated,width:document.documentElement.scrollWidth};
      });
      widths.push(width+'→'+result.width);
      if(width===390 || width===768) await p.screenshot({path:path.join(dir,kind+'-'+width+'.png'),fullPage:true});
      assert(result.complete,kind+' 表の列・写真・氏名リンクが不足 '+width+'px');
      if(!result.separated) review(width+'pxで表の重なりや文字のはみ出しを確認してください。');
      if(result.width>width) review(width+'pxで表が画面幅を超えます。折り返しの見やすさを確認してください。');
      const no=kind==='list'?10002:10014;
      const url=p.url();await click(p,entry(p,no).locator('a'));at(p,'/detail/'+no);
      await p.goto(url);
    }
  } finally {await p.setViewportSize({width:1400,height:900});}
  return widths.join('、');
}

export async function additional(browser,base,query,record,dir,root) {
  const ctx=await context(browser,base);
  const p=await ctx.newPage();
  const loginTest=group(7,p,record,dir);
  const admin=()=>as(p,10001);
  const user=()=>as(p,10002);
  const find=no=>search(p,'empNo',no);
  const list=()=>click(p,'全社員一覧');
  const results=()=>search(p,'keyword','中村');
  await loginTest(1,async()=>{
    await anonymous(p);await click(p,'ログイン');at(p,'/login');
    assert.equal(await field(p,'empNo').getAttribute('type'),'number');
    assert.equal(await field(p,'password').getAttribute('type'),'password');
    assert.equal(await field(p,'password').getAttribute('placeholder'),'password');
    assert.equal(await p.locator('form button').innerText(),'ログイン');
    assert.equal(await p.locator('a[href*="input"],[formaction*="input"]').count(),0);await lacks(p,'会員登録','社員登録');
  });
  const emp='社員番号を入力してください',pw='パスワードを入力してください';
  for(const [id,no,pass,expected] of [
    [2,'','',[emp,pw]],[48,'','password',[emp]],[49,10002,'',[pw]],
    [3,10002,'abc',[lengthError]],[50,10002,'abcd',[]],[51,10002,'1234567890123456',[]],
    [4,10002,'12345678901234567',[lengthError]],[5,99999,'password',[]],[6,10001,'wrongpass',[]]
  ]) {
    await loginTest(id,async()=>{
      await login(p,no,pass);at(p,'/login');
      if (expected.length) {
        await has(p,...expected);
        if(expected.includes(pw) || expected.includes(lengthError)) await passwordError(p,pass,pw);
        if(expected.includes(emp)) assert.equal((await p.locator('body').innerText()).split(emp).length-1,1);
        await lacks(p,authError,...[emp,pw,lengthError].filter(m=>!expected.includes(m)));
      } else {await has(p,authError);await lacks(p,emp,pw,lengthError);}
      await lacks(p,'ログアウト','会員登録');
      if(id===49) {
        for(const blank of blankPasswords.slice(1)) {
          await login(p,no,blank);at(p,'/login');await passwordError(p,blank,pw);
          await lacks(p,emp,authError,'ログアウト');
        }
        return '空欄・半角空白1個・全角空白4個とも「'+pw+'」の1件のみ';
      }
      return expected.join(' / ') || authError;
    });
  }
  await loginTest(52,async()=>{await submit(p,10001,'password');at(p,'/index');await menus(p,10001);await lacks(p,authError);});
  await loginTest(7,async()=>{await admin();return menus(p,10001);});
  await loginTest(8,async()=>{await user();return menus(p,10002);});
  await loginTest(9,async()=>{
    await click(p,'社員情報検索');await menus(p,10002);await search(p,'empNo',10001,false);
    await menus(p,10002);await has(p,'長嶋 陽翔');await click(p,'戻る');at(p,'/search');await menus(p,10002);
    return '検索・他社員の詳細・検索へ戻った後も中田 結衣';
  });
  await loginTest(10,async()=>{await admin();await logout(p);await visit(p,'/index');return menus(p,null);});
  await loginTest(53,async()=>{
    await click(p,'ログイン');await submit(p,10002,'password');await menus(p,10002);
    await click(p,names[10002]);at(p,'/detail/10002');return actions(p,true,false);
  });

  const d=group(8,p,record,dir);
  await d(11,async review=>{await anonymous(p);await menus(p,null);await has(p,'EIMS','社員検索','新規登録');await layout(p,review);});
  await d(12,async review=>{
    await admin();await layout(p,review);
    for(const [name,url] of [['社員情報検索','/search'],['社員情報登録','/input'],['全社員一覧','/employeeList']]){
      await click(p,name);at(p,url);await menus(p,10001);await layout(p,review);
    }
    return '検索・登録・一覧に切り替えてもヘッダーとメニューを表示し、ログイン中の氏名が一致';
  });
  await d(13,async()=>{
    await click(p,'社員情報検索');assert.deepEqual(await labels(p,'main h2'),['社員検索']);
    await searchForms(p);
    await search(p,'keyword','中村',false);assert.deepEqual(await labels(p,'main h2'),['検索結果一覧']);
    await count(p,2);await numbers(p,[10006,10014]);return '検索件数：2件　10006、10014';
  });
  await d(54,async()=>{
    await search(p,'keyword','嶋');await count(p,1);await numbers(p,[10001]);
    await click(p,entry(p,10001).locator('a'));at(p,'/detail/10001');await has(p,'長嶋 陽翔');
  });
  await d(55,async()=>{await search(p,'keyword','該当なし');await emptyResult(p,true);await click(p,'検索画面に戻る');at(p,'/search');});
  await d(14,async()=>{await results();return [await photo(p,10006,root),await photo(p,10014,root)].join(' / ');});
  await d(15,async()=>{await list();return [await photo(p,10001,root),await photo(p,10002,root)].join(' / ');});
  await d(16,async review=>{
    for(const page of ['list','hr']){
      if(page==='list') await list();else await search(p,'deptNo','100');
      const rects=await p.locator('tbody tr').evaluateAll(rows=>rows.map(row=>{
        const img=row.querySelector('img');
        return [img.width,img.height,row.offsetHeight,img.checkVisibility() && img.naturalWidth>0];
      }));
      assert.equal(rects.length,page==='list'?20:6);
      assert(rects.every(([w,h,,visible])=>visible && w>0 && h>0),'表示されない写真があります');
      const heights=rects.map(x=>x[2]);
      if(rects.some(([w,h])=>Math.abs(w-60)>12 || Math.abs(h-70)>14) ||
          Math.max(...heights)>Math.min(...heights)*1.25) review('写真の大きさと行の高さを確認してください。');
    }
    return '全社員20行・人事部6行に写真を表示。写真サイズと行高は目安として確認';
  });
  await d(17,async()=>{await results();await photo(p,10014,root);await click(p,entry(p,10014).locator('a'));await has(p,'10014','中村 八郎');return photo(p,10014,root,false);});
  await d(18,async()=>{
    await search(p,'deptNo','100');await columns(p);
    const hr=[10001,10003,10004,10006,10013,10019];
    await count(p,hr.length);await numbers(p,hr);await has(p,'佐々木 十三郎');
    for(const no of hr){
      const role=no===10001?'管理者':'一般ユーザー';
      const cols=await entry(p,no).locator('td').allInnerTexts();
      assert.deepEqual(cols.slice(3).map(clean),['人事部',role,'在籍']);
    }
    return '人事部6件（'+hr.join('、')+'）。6列、操作列なし。全員在籍、管理者は10001のみ';
  });
  await d(19,async review=>{
    await list();const a=await responsive(p,'list',dir,review);await results();const b=await responsive(p,'search',dir,review);
    return '表示幅→文書幅（px）　一覧 '+a+' / 結果 '+b+'。各幅で詳細へ移動';
  });
  await d(20,async review=>{
    await click(p,'退職者管理');at(p,'/retireeList');await menus(p,10001);await layout(p,review);
    assert.deepEqual(await labels(p,'main h2'),['退職者管理']);assert.equal(await p.locator('main img').count(),0);
    assert.equal(await p.getByText('戻る',{exact:true}).count(),1);await lacks(p,'検索件数');
  });
  await d(56,async()=>{
    for(const open of [()=>visit(p,'/index'),list,results]){
      await open();assert.deepEqual(await labels(p,'footer:visible'),['© Trainocate EIMS']);
    }
    return '3画面とも © Trainocate EIMS を1か所表示';
  });
  await d(57,async()=>{await list();await columns(p);await numbers(p,initial);await click(p,entry(p,10002).locator('a'));at(p,'/detail/10002');});
  await d(58,async()=>{await results();await click(p,'検索画面に戻る');at(p,'/search');await results();await click(p,'トップに戻る');at(p,'/index');});

  const r=group(9,p,record,dir);
  await r(21,async()=>{await admin();await list();at(p,'/employeeList');await click(p,'退職者管理');at(p,'/retireeList');return menus(p,10001);});
  await r(22,async()=>{await user();await click(p,'社員情報検索');return menus(p,10002);});
  await r(23,async()=>{await logout(p);await visit(p,'/index');return menus(p,null);});
  await r(59,async()=>{await click(p,'社員情報登録');at(p,'/input');await click(p,'戻る');at(p,'/index');await click(p,'登録画面へ');at(p,'/input');await menus(p,null);});
  await r(24,async()=>{await user();await find(10001);await click(p,names[10002]);at(p,'/detail/10002');assert((await cells(p)).includes('中田 結衣'));});
  for(const [id,who,no,role] of [[25,10002,10001,'管理者'],[26,10001,10003,'一般ユーザー']]){
    await r(id,async review=>{
      await as(p,who);await find(no);await menus(p,who);
      const main=p.getByRole('main');
      const badge=main.getByText(/^(管理者|一般ユーザー)$/);
      assert(await badge.isVisible());assert.equal(clean(await badge.innerText()),role);
      const pos=await badge.boundingBox(),area=await main.boundingBox();
      if(pos.x<area.x+area.width/2 || pos.y>area.y+area.height/3) review('権限バッジが詳細の右上にあるか確認してください。');
      return no+' 人事部 / '+role+'　ログイン中 '+names[who];
    });
  }
  await r(27,async()=>{await admin();await list();await click(p,entry(p,10002).locator('a'));assert((await cells(p)).includes('在籍'));await click(p,'戻る');at(p,'/search');});
  await r(28,async()=>{await admin();await click(p,names[10001]);at(p,'/detail/10001');return actions(p,true,false);});
  await r(29,async()=>{
    await admin();await find(10002);const note=await actions(p,true,true);await click(p,'変更');at(p,'/changeInput/10002');
    await click(p,'戻る');at(p,'/detail/10002');return note;
  });
  await r(30,async()=>{await user();await click(p,names[10002]);const note=await actions(p,true,false);await click(p,'変更');at(p,'/changeInput/10002');return note;});
  await r(31,async()=>{await user();await find(10001);return actions(p,false,false);});
  await r(32,async()=>{await logout(p);await visit(p,'/index');await click(p,'社員情報検索');await search(p,'empNo',10002,false);await has(p,'中田 結衣');return actions(p,false,false);});
  await r(33,async()=>{
    await admin();await click(p,'社員情報登録');
    for(const edit of [false,true]){
      if(edit){await find(10002);await click(p,'変更');}
      assert.equal(await p.locator('main form [name=role]').count(),0);await lacks(p,'権限');
    }
    return '登録・変更に権限入力欄なし';
  });
  await r(60,async()=>{
    await anonymous(p);await click(p,'社員情報登録');assert.equal(await field(p,'password').inputValue(),'');
    await fill(p,registered);await click(p,'登録確認');await masked(p,registered.password);
    await click(p,'修正する');await retained(p,registered);assert.equal(await countDB(query),20);
  });
  await r(61,async()=>{
    await user();await click(p,names[10002]);await click(p,'変更');const before=await rowDB(query,10002);assert.equal(await field(p,'password').inputValue(),'');
    await deptOptions(p);assert.equal(await field(p,'deptNo').inputValue(),'400');
    await fill(p,{firstName:'泉',password:'edit5678'});await click(p,'変更確認');await masked(p,'edit5678');
    await click(p,'修正する');await retained(p,{lastName:'中田',firstName:'泉',lastKana:'ナカタ',firstKana:'ユイ',gender:'2',deptNo:'400'});
    assert.deepEqual(await rowDB(query,10002),before);return '修正時の名は泉、パスワードは空。DBは中田 結衣のまま';
  });
  for(const [id,key,value] of [[62,'empNo',''],[74,'keyword','　'],[75,'deptNo','']]){
    await r(id,async()=>{await anonymous(p);await search(p,key,value);await warning(p,key);});
  }
  async function blankOnForm(button,firstName) {
    for(const password of blankPasswords) {
      await fill(p,{firstName,password});await click(p,button);
      await passwordError(p,password);await lacks(p,'名は必須項目です','部署は必須項目です');
      assert.equal(await field(p,'password').inputValue(),'');
    }
  }
  await r(76,async()=>{
    await anonymous(p);await click(p,'社員情報登録');const data={...registered,firstName:''};
    await fill(p,data);await click(p,'登録確認');await has(p,'名は必須項目です');await retained(p,data);assert.equal(await countDB(query),20);
    await blankOnForm('登録確認',registered.firstName);assert.equal(await countDB(query),20);
    return '名のエラーと入力値保持を確認。パスワード空欄・空白のみでは必須の1件だけ。DBは20名のまま';
  });
  await r(77,async()=>{
    await user();await click(p,names[10002]);await click(p,'変更');const before=await rowDB(query,10002);
    await fill(p,{firstName:'',deptNo:'600',password:'edit5678'});await click(p,'変更確認');await has(p,'名は必須項目です');
    await retained(p,{lastName:'中田',firstName:'',lastKana:'ナカタ',firstKana:'ユイ',gender:'2',deptNo:'600'});
    await blankOnForm('変更確認','結衣');assert.deepEqual(await rowDB(query,10002),before);
    await fill(p,{deptNo:'',password:'edit5678'});await click(p,'変更確認');
    await has(p,'部署は必須項目です');await lacks(p,'名は必須項目です','パスワードは必須項目です',lengthError);
    assert.equal(await field(p,'deptNo').inputValue(),'');
    assert.deepEqual(await rowDB(query,10002),before);
    return '名・パスワード・部署を順に確認。空欄・空白のパスワードは必須の1件だけ。部署未選択でV012、DBは未更新';
  });
  await retirement(p,browser,base,query,record,dir,{admin,login,logout,menus,authError,count,find,list});
  await ctx.close();
}
