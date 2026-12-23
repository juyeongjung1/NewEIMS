import assert from 'node:assert/strict';
import {group,context,at,visit,click,has,lacks,field,labels,cells,colheads,entry,numbers,
  initial,deptOptions,searchForms,search,warning,emptyResult,countDB} from './browser.mjs';
import {maintenance} from './maintenance.mjs';

export async function basic(browser,base,query,record,dir) {
  const ctx=await context(browser,base);
  const p=await ctx.newPage();
  const detail=async no=>visit(p,'/detail/'+no);
  const list=async()=>visit(p,'/employeeList');
  const top=async()=>has(p,'メインメニュー','社員一覧','社員検索','新規登録');
  const headings=['社員番号','氏名 (カナ)','性別','部署名'];
  const checkSearch=async()=>{
    await has(p,'社員検索','社員番号で検索','氏名で検索','部署で検索');
    await searchForms(p);
    assert.equal(await p.locator('form[action^="/selectBy"] button:visible').count(),3);
  };
  const row=async no=>entry(p,no).locator('td').allInnerTexts();
  const open=async no=>click(p,entry(p,no).locator('a'));
  const name=async value=>search(p,'keyword',value);
  const person=async()=>assert.deepEqual(await cells(p),['10002','中田','結衣','ナカタ','ユイ','女性','総務部']);
  const t=group(1,p,record,dir);
  await t(1,async()=>{
    for(const path of ['/','/index']) {
      await visit(p,path); await top();
      for(const dest of ['/employeeList','/search','/input']) assert(await p.locator('a[href="'+dest+'"]').isVisible());
    }
  });
  await t(2,async()=>{
    await visit(p,'/'); await click(p,'社員一覧'); at(p,'/employeeList');
    await has(p,'社員一覧','新規登録','検索画面へ','メニューに戻る');
  });
  await t(3,async()=>{await list(); await numbers(p,initial); return '社員番号10001～10020が各1行、計20件';});
  await t(4,async()=>{assert.deepEqual(await colheads(p),headings); await lacks(p,'パスワード','password');});
  await t(5,async()=>{
    const text=await entry(p,10001).locator('a').textContent();
    assert.equal(text.trim(),'長嶋 陽翔 (ナガシマ ヒナタ)'); return text;
  });
  await t(6,async()=>{assert.equal((await row(10001))[2],'男性');assert.equal((await row(10002))[2],'女性');return '10001 男性、10002 女性';});
  await t(7,async()=>{assert.equal((await row(10001))[3],'人事部');assert.equal((await row(10002))[3],'総務部');return '10001 人事部、10002 総務部';});
  await t(8,async()=>{await open(10002); at(p,'/detail/10002'); await person();});
  await t(9,async()=>{await person(); await lacks(p,'パスワード','password'); return (await cells(p)).join(' / ');});
  await t(10,async()=>{
    await click(p,'情報を変更する');at(p,'/changeInput/10002');await has(p,'10002');
    assert.equal(await field(p,'lastName').inputValue(),'中田');assert.equal(await field(p,'firstName').inputValue(),'結衣');
    assert.equal(await field(p,'password').inputValue(),'');
  });
  await t(11,async()=>{
    await detail(10002);await click(p,'削除する');at(p,'/deleteConfirm/10002');await person();
    await click(p,'詳細に戻る'); at(p,'/detail/10002'); await person();assert.equal(await countDB(query),20);
  });
  await t(12,async()=>{await list();await click(p,'メニューに戻る');await top();});
  await t(13,async()=>{await list();await click(p,'検索画面へ');at(p,'/search');await checkSearch();});
  await t(14,async()=>{
    await name('中村');await numbers(p,[10006,10014]);await open(10014);await click(p,'一覧に戻る');
    at(p,'/employeeList');await numbers(p,initial);return '検索結果2件 → 10014の詳細 → 全20名';
  });
  await t(15,async()=>{await detail(10002);await click(p,'検索画面に戻る');at(p,'/search');await checkSearch();});
  await t(16,async()=>{await detail(10002);await click(p,'メニューに戻る');await top();});
  await t(17,async()=>{
    await list();await click(p,'新規登録');at(p,'/input');
    assert((await p.locator('input[type=text],input[type=password]').evaluateAll(items=>items.map(i=>i.value))).every(v=>v===''));
  });

  const s=group(2,p,record,dir);
  const ids=async expected=>{
    await has(p,'検索結果一覧');
    const actual=await numbers(p,expected);return actual.length+'件　'+actual.join('、');
  };
  const hr=[10001,10003,10004,10006,10013,10019],plan=[10012,10018];
  const empty=async (key,value)=>{await search(p,key,value);await warning(p,key);};
  const fillAll=async (no='10001')=>{
    await visit(p,'/search');await field(p,'empNo').fill(no);await field(p,'keyword').fill('中村');
    await field(p,'deptNo').selectOption('600');
  };
  const exact=async()=>{
    assert.deepEqual(await cells(p),['10001','長嶋','陽翔','ナガシマ','ヒナタ','男性','人事部']);
    await has(p,'社員詳細情報');
  };
  await s(1,async()=>{await visit(p,'/');await click(p,'社員検索');await checkSearch();await lacks(p,'社員番号を入力してください。','社員名を入力してください。','部署を選択してください。');});
  await s(2,async()=>{await deptOptions(p);assert.equal(await field(p,'deptNo').inputValue(),'');});
  await s(3,async()=>{await search(p,'empNo',10001);await exact();return '10001 長嶋 陽翔 人事部の詳細';});
  await s(4,async()=>{await search(p,'empNo',99999);await emptyResult(p);});
  await s(5,()=>empty('empNo',''));
  for (const [id,word,no] of [[6,'嶋',[10001]],[7,'翔',[10001,10003]],[8,'田',[10002,10010,10017,10018]]]) {
    await s(id,async()=>{await name(word);return ids(no);});
  }
  await s(9,async()=>{await name('該当なし');await emptyResult(p);});
  await s(10,()=>empty('keyword',''));
  await s(11,async()=>{await name('中村');await numbers(p,[10006,10014]);await name(' 中村 ');await emptyResult(p);});
  await s(24,()=>empty('keyword','  '));
  await s(25,()=>empty('keyword','　'));
  for(const [id,word] of [[26,'あいうえおかきくけこさ'],[27,'あ'.repeat(256)],[28,'長嶋陽翔'],[29,'ナガシマ']]){
    await s(id,async()=>{
      await visit(p,'/search');assert.equal(await field(p,'keyword').getAttribute('maxlength'),null);
      await search(p,'keyword',word,false);await emptyResult(p);
      return new URL(p.url()).searchParams.get('keyword').length+'文字で検索、0件の案内あり、表なし';
    });
  }
  await s(12,async()=>{
    await search(p,'deptNo','100');const note=await ids(hr);
    assert.deepEqual(await labels(p,'tbody td:last-child'),Array(6).fill('人事部'));return note;
  });
  await s(13,async()=>{await click(p,'検索画面に戻る');await search(p,'deptNo','600',false);await has(p,'渡辺 六郎','山田 十二郎');return ids(plan);});
  await s(14,()=>empty('deptNo',''));
  await s(15,async()=>{
    await name('中村');assert.deepEqual(await colheads(p),headings);
    assert.deepEqual(await row(10014),['10014','中村 八郎 (ナカムラ ハチロウ)','男性','経理部']);return (await row(10014)).join(' / ');
  });
  await s(16,async()=>{await open(10014);at(p,'/detail/10014');await has(p,'10014','中村','八郎');await lacks(p,'10006','一郎');});
  await s(17,async()=>{
    await name('田');await numbers(p,[10002,10010,10017,10018]);await click(p,'検索画面に戻る');
    await search(p,'empNo',10001,false);await exact();await lacks(p,'検索結果一覧');
  });
  await s(18,async()=>{await name('田');await click(p,'メニューに戻る');await top();});
  await s(19,async()=>{
    await name('該当なし');await emptyResult(p);await click(p,'検索画面に戻る');
    await search(p,'keyword','中村',false);await lacks(p,'見つかりません');return ids([10006,10014]);
  });
  await s(20,async()=>{await fillAll();await search(p,'empNo','10001',false);await exact();});
  await s(22,async()=>{await fillAll();await search(p,'keyword','中村',false);return ids([10006,10014]);});
  await s(23,async()=>{await fillAll();await search(p,'deptNo','600',false);return ids(plan);});
  await s(30,async()=>{await empty('empNo','');await search(p,'deptNo','600',false);await lacks(p,'社員番号を入力してください。');return ids(plan);});
  await s(31,async()=>{await fillAll('');await search(p,'empNo','',false);await warning(p,'empNo');await lacks(p,'検索結果一覧');});
  await s(32,async()=>{await visit(p,'/search');await field(p,'keyword').fill('田');await click(p,'メニューに戻る');await top();});
  await maintenance(p,query,record,dir);
  await ctx.close();
}
