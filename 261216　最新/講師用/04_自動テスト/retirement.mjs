import assert from 'node:assert/strict';
import {group,context,visit,at,click,has,lacks,cells,entry,numbers,initial,search,emptyResult,retired,
  fill,checkDB,countDB} from './browser.mjs';

export async function retirement(p,browser,base,query,record,dir,ops) {
  const {admin,login,logout,menus,authError,count,find,list}=ops;
  const secondary=await context(browser,base);
  const q=await secondary.newPage();
  const t=group(10,p,record,dir), other=group(10,q,record,dir);
  const open=async()=>{await click(p,'退職者管理');at(p,'/retireeList');};
  const nobody='現在、退職済みの社員はいません。';
  let no;
  const confirm=async()=>{
    assert(Number.isInteger(no)&&no>10020,'対象が専用のテスト社員ではありません');
    await find(no);await has(p,'検証 花音','在籍');await click(p,'退職処理');at(p,'/deleteConfirm/'+no);
    assert.deepEqual(await cells(p),[String(no),'検証 花音','ケンショウ カノン','女性','企画部']);
  };
  const stored=async flag=>{
    const row=await checkDB(query,no,retired);assert.equal(row.role,0);assert.equal(row.delete_flg,flag);
    assert.equal(await countDB(query),21);return '社員番号 '+row.emp_no+'、role=0、delete_flg='+row.delete_flg+'、DB 21件';
  };
  await t(63,async()=>{
    await admin();assert.equal(await countDB(query),20);await open();
    await has(p,nobody);assert.equal(await p.locator('main tbody tr').count(),0);
    await click(p,'戻る');at(p,'/index');return '退職者0名、戻るとトップ';
  });
  await t(34,async()=>{
    for(const word of ['検証','花音']){await search(p,'keyword',word);await emptyResult(p,true);}
    await click(p,'社員情報登録');await fill(p,retired);await click(p,'登録確認');await click(p,'登録確定');
    await has(p,'社員情報の登録が完了しました');
    await search(p,'keyword','検証');await count(p,1);
    no=Number(await p.locator('main tbody tr td:nth-child(2)').innerText());assert(no>10020);
    await has(p,'検証 花音','一般ユーザー','在籍');return stored(0);
  });
  await t(64,async()=>{
    await search(p,'deptNo','600');await count(p,3);await numbers(p,[10012,10018,no]);
    await login(q,no,retired.password);at(q,'/index');await has(q,'検証 花音');await logout(q);
    return '企画部は3名。新規社員でログイン・ログアウト成功';
  });
  await t(35,async()=>{
    await confirm();await has(p,'社員退職処理の確認','参照・復元が可能');return (await cells(p)).join(' / ');
  });
  await t(65,async()=>{
    await click(p,'キャンセル');at(p,'/detail/'+no);await has(p,'在籍');await find(no);
    await has(p,'検証 花音','在籍');await open();await has(p,nobody);return stored(0);
  });
  await t(36,async()=>{
    await confirm();await click(p,'退職処理を実行');await has(p,'社員情報の退職処理が完了しました');return stored(1);
  });
  await t(37,async()=>{
    await click(p,'検索画面に戻る');await search(p,'empNo',no,false);await emptyResult(p,true);
  });
  for(const [id,word] of [[66,'検証'],[67,'花音']]) {
    await t(id,async()=>{await search(p,'keyword',word);await emptyResult(p,true);});
  }
  await t(68,async()=>{
    await search(p,'deptNo','600');await count(p,2);await numbers(p,[10012,10018]);await lacks(p,'検証 花音');
    return '企画部は10012、10018の計2名';
  });
  await t(38,async()=>{await list();await numbers(p,initial);return '全社員一覧20名、退職社員の行なし';});
  await t(39,async()=>{
    await open();await numbers(p,[no]);await has(p,'検証 花音','企画部','復元','完全削除');
    assert.equal(await entry(p,no).locator('a').getAttribute('href'),'/detail/'+no);
    assert.equal(await p.locator('main img').count(),0);
    assert.equal(await p.getByText('戻る',{exact:true}).count(),1);await lacks(p,'検索件数');
    return '退職者は検証 花音1名。氏名リンク・復元・完全削除あり、写真と件数なし';
  });
  await t(40,async()=>{
    await click(p,entry(p,no).locator('a'));at(p,'/detail/'+no);
    const role=p.getByRole('main').getByText(/^(管理者|一般ユーザー)$/);
    assert(await role.isVisible());assert.equal((await role.innerText()).trim(),'一般ユーザー');
    assert.deepEqual(await cells(p),[String(no),'検証 花音','ケンショウ カノン','女性','企画部','退職']);
    return no+' 検証 花音、一般ユーザー、退職状態「退職」';
  });
  await t(69,async()=>{await click(p,'戻る');at(p,'/retireeList');await numbers(p,[no]);await has(p,'復元','完全削除');});
  await other(41,async()=>{await login(q,no,retired.password);at(q,'/login');await has(q,authError);await lacks(q,'ログアウト');});
  await other(46,async()=>{
    await login(q,10002);await menus(q,10002);await search(q,'empNo',10003);await menus(q,10002);
    await lacks(q,'退職処理','復元','完全削除','退職者管理');await logout(q);return '一般ユーザーには管理者の導線なし';
  });
  await t(42,async()=>{
    await open();await numbers(p,[no]);await click(p,entry(p,no).getByText('復元',{exact:true}));
    at(p,'/retireeList');await has(p,nobody);return stored(0);
  });
  await t(43,async()=>{
    await find(no);await has(p,'検証 花音');assert((await cells(p)).includes('在籍'));
    await click(p,'戻る');at(p,'/search');return '在籍に戻り、詳細の戻り先は社員検索';
  });
  await t(70,async()=>{
    await search(p,'keyword','花音');await count(p,1);await numbers(p,[no]);await click(p,'検索画面に戻る');
    await search(p,'deptNo','600',false);await count(p,3);await numbers(p,[10012,10018,no]);return '花音1件、企画部3件';
  });
  await t(71,async()=>{
    await list();await numbers(p,[...initial,no]);assert((await entry(p,no).innerText()).includes('在籍'));
    return '在籍一覧21名。復元した番号は1行';
  });
  await other(44,async()=>{
    await login(q,no,retired.password);at(q,'/index');await has(q,'検証 花音','社員情報登録');
    await lacks(q,'全社員一覧','退職者管理');await logout(q);return '復元した社員でログイン成功、一般メニューのみ';
  });
  await t(72,async()=>{
    await confirm();await click(p,'退職処理を実行');await click(p,'トップに戻る');at(p,'/index');
    await open();await numbers(p,[no]);return stored(1);
  });
  await t(45,async()=>{
    await stored(1);assert(no>10020);
    const row=entry(p,no);assert.equal(await row.locator('a').innerText(),'検証 花音');
    await click(p,row.getByText('完全削除',{exact:true}));at(p,'/retireeList');await has(p,nobody);
    const ids=(await query('SELECT emp_no FROM employee ORDER BY emp_no')).map(r=>r.emp_no);
    assert.deepEqual(ids,initial);return 'DBで対象番号は0件、10001～10020の20名のみ';
  });
  await t(73,async()=>{
    await find(no);await emptyResult(p,true);await open();await has(p,nobody);await lacks(p,'復元');
    await list();await numbers(p,initial);return '番号検索0件、退職者0名、全社員一覧20名';
  });
  await secondary.close();
}
