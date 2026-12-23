import assert from 'node:assert/strict';
import {group,visit,at,click,has,lacks,field,labels,cells,entry,initial,numbers,deptOptions,
  search,emptyResult,registered,edited,fill,retained,masked,checkDB,countDB,
  passwordError,blankPasswords,lengthError} from './browser.mjs';

async function openLinkInTab(source,dest,label) {
  const href = await source.getByRole('link',{name:label,exact:true}).getAttribute('href');
  await visit(dest,href);
}
const empty = {lastName:'',firstName:'',lastKana:'',firstKana:'',password:'',gender:'',deptNo:''};
const required = {lastName:'氏',firstName:'名',lastKana:'氏（カナ）',firstKana:'名（カナ）',password:'パスワード',gender:'性別',deptNo:'部署'};

async function validation(p,test,edit,open,query,no) {
  const data=edit?edited:registered;
  const offset=edit?1:0;
  const screen=edit?'社員情報変更':'社員情報登録';
  const button=edit?'変更確定':'登録確定';
  async function confirm(input) {
    await open();
    await fill(p,input);
    await click(p,'確認画面へ');
  }
  async function invalid(input, ...messages) {
    await confirm(input);
    await has(p,screen,...messages);
    if(!input.password.trim() || messages.includes(lengthError)) await passwordError(p,input.password);
    await lacks(p,button);
    assert.equal(await field(p,'password').inputValue(),'');
    await deptOptions(p);
  }
  async function valid(input) {
    await confirm(input); await has(p,button);await masked(p,input.password);
    assert.equal(await p.locator('input:not([type=hidden]):visible').count(),0);
  }
  await test(14-offset,async()=>{
    const missing={...empty};
    if(edit) delete missing.gender;
    await invalid(missing,...Object.keys(missing).map(k=>required[k]+'は必須項目です'));
    if(edit) assert.equal(await p.locator('input[name=gender]:checked').getAttribute('value'),'2');
  });
  const names=[['lastName','山',10],['firstName','花',10],['lastKana','ヤ',20],['firstKana','ハ',20]];
  for(const [i,[k,c,n]] of names.entries()) {
    await test(15+i-offset,()=>invalid({...data,[k]:c.repeat(n+1)},required[k]+'は'+n+'文字以内で入力してください'));
  }
  for(const [i,password] of ['abc','12345678901234567'].entries()) {
    await test(19+i-offset,()=>invalid({...data,password},lengthError));
  }
  if(!edit) await test(21,async()=>{
    await invalid({...data,gender:''},'性別は必須項目です');
    assert.equal(await p.locator('input[name=gender]:checked').count(),0);
  });
  await test(22-offset,async()=>{
    await invalid({...data,deptNo:''},'部署は必須項目です');
    assert.equal(await field(p,'deptNo').inputValue(),'');
    if(edit) await checkDB(query,no,registered);
  });
  await test(23-offset,async()=>{
    const values={...data,firstName:''};
    await invalid(values,'名は必須項目です');await retained(p,values);
  });
  for(const [i,[k,c,n]] of names.entries()) {
    await test(25+i,async()=>{
      const value=c.repeat(n);
      await valid({...data,[k]:value});
      assert((await cells(p)).includes(value));
      return required[k]+'が'+value.length+'文字すべて確認画面に表示';
    });
  }
  for(const [i,password] of ['abcd','1234567890123456'].entries()) {
    await test(29+i,async()=>{await valid({...data,password});return password.length+'文字を受け付け、確認欄は伏せ字';});
  }
  for(const [i,k] of ['lastName','firstName','lastKana','firstKana'].entries()) {
    await test(31+i,()=>invalid({...data,[k]:''},required[k]+'は必須項目です'));
  }
  await test(35,async()=>{
    for(const password of blankPasswords) await invalid({...data,password},'パスワードは必須項目です');
    return '空欄・半角空白1個・全角空白4個とも「パスワードは必須項目です」の1件のみ';
  });
  await test(36,async()=>{
    await confirm(data);await click(p,'修正する');await retained(p,data);await click(p,'確認画面へ');
    await passwordError(p,'');await lacks(p,button);
  });
  await test(37,async()=>{
    await invalid({...data,firstName:''},'名は必須項目です');
    await fill(p,{firstName:data.firstName,password:data.password});await click(p,'確認画面へ');
    await has(p,button,data.firstName,edit?'開発部':'企画部');await lacks(p,'必須項目です');await masked(p,data.password);
  });
  await test(38,async()=>{
    await confirm(data);await click(p,'修正する');await fill(p,{firstName:'泉',firstKana:'イズミ',password:data.password});
    await click(p,'確認画面へ');
    await has(p,button,data.lastName,data.lastKana,'泉','イズミ',edit?'開発部':'企画部',edit?'男性':'女性');
    await masked(p,data.password);await lacks(p,data.firstName,data.firstKana);
  });
}

export async function maintenance(p,query,record,dir) {
  const t=group(3,p,record,dir);
  const other=await p.context().newPage();
  const register=async()=>visit(p,'/input');
  const newForm=async page=>{
    at(page,'/input');await has(page,'社員情報登録');
    for(const key of ['lastName','firstName','lastKana','firstKana','password','deptNo']) assert.equal(await field(page,key).inputValue(),'');
    assert.equal(await page.locator('input[name=gender]:checked').count(),0);
    assert.equal(await page.locator('.text-danger:visible').count(),0);
  };
  const choose=async no=>{await visit(p,'/detail/'+no);await click(p,'情報を変更する');at(p,'/changeInput/'+no);};
  let number;
  await t(1,async()=>{await visit(p,'/');await click(p,'新規登録');await newForm(p);});
  await t(2,async()=>{
    const fields=await p.locator('form input:visible, form select:visible').evaluateAll(items=>items.map(i=>i.name));
    assert.deepEqual([...new Set(fields)].sort(),Object.keys(registered).sort());
    await field(p,'password').fill('test1234');assert.equal(await field(p,'password').getAttribute('type'),'password');
    assert.equal(await p.locator('[name=empNo]:visible').count(),0);
  });
  await t(3,async()=>{await deptOptions(p);assert.equal(await field(p,'deptNo').inputValue(),'');});
  await t(4,async()=>{
    const selected=p.locator('input[name=gender]:checked');
    assert.equal(await selected.count(),0);
    for(const v of ['1','2']){await fill(p,{gender:v});assert.equal(await selected.count(),1);assert.equal(await selected.getAttribute('value'),v);}
  });
  await t(5,async()=>{
    assert.equal(await countDB(query),20);
    await fill(p,registered);await click(p,'確認画面へ');
    await has(p,'以下の内容で登録します。よろしいですか？');
    await search(other,'keyword','星野');await emptyResult(other);assert.equal(await countDB(query),20);
  });
  await t(6,async()=>{
    const values=await cells(p);
    assert.deepEqual([...values.slice(0,4),...values.slice(5)],['星野','初音','ホシノ','ハツネ','女性','企画部']);
    assert.equal(await p.locator('input:visible,select:visible').count(),0);
    return values.join(' / ');
  });
  await t(7,()=>masked(p,registered.password));
  await t(8,async()=>{
    await click(p,'登録確定');await has(p,'登録が完了しました','新しい社員情報が正常にデータベースに保存されました。');
  });
  const registerTab=group(3,other,record,dir);
  await registerTab(9,async()=>{
    await search(other,'keyword','星野');
    const ids=await other.locator('tbody tr td:first-child').allInnerTexts();
    assert.equal(ids.length,1); number=Number(ids[0]);assert(number>10020);
    await click(other,entry(other,number).locator('a'));at(other,'/detail/'+number);
    assert.deepEqual(await cells(other),[String(number),'星野','初音','ホシノ','ハツネ','女性','企画部']);
    const row=await checkDB(query,number,registered);assert.equal(await countDB(query),21);
    assert.deepEqual((await query('SELECT emp_no FROM employee WHERE emp_no<=10020 ORDER BY emp_no')).map(r=>r.emp_no),initial);
    return '採番 '+number+'、DB 21件、gender='+row.gender+'、dept_no='+row.dept_no;
  });
  const done=p.url();
  // 完了画面は残したまま、別タブで中止と修正を検証する。
  await registerTab(10,async()=>{
    await visit(other,'/input');await fill(other,{...registered,lastName:'中止用'});
    await click(other,'メニューに戻る');await has(other,'メインメニュー');
    await search(other,'keyword','中止用');await emptyResult(other);assert.equal(await countDB(query),21);
    return '中止用で0件、社員総数21件のまま';
  });
  await registerTab(11,async()=>{
    const second=await other.context().newPage();
    try {
      await visit(other,'/input');await fill(other,registered);await click(other,'確認画面へ');
      await visit(second,'/input');await fill(second,edited);await click(second,'確認画面へ');
      await click(other,'修正する');at(other,'/input');await retained(other,registered);
      await click(second,'修正する');at(second,'/input');await retained(second,edited);
      return '各タブで6項目を保持し、パスワード欄は空';
    } finally {await second.close();}
  });
  await registerTab(12,async()=>{assert.equal(p.url(),done);await openLinkInTab(p,other,'続けて登録する');await newForm(other);return '次の登録は初期状態';});
  await t(13,async()=>{await click(p,'メニューに戻る');await has(p,'メインメニュー');await search(p,'keyword','星野');await numbers(p,[number]);});
  await validation(p,t,false,register);

  const u=group(4,p,record,dir);
  const edit=()=>choose(number);
  const before=async page=>assert.deepEqual(await cells(page),[String(number),'星野','初音','ホシノ','ハツネ','女性','企画部']);
  await u(1,async()=>{
    await search(p,'keyword','星野');await click(p,entry(p,number).locator('a'));await click(p,'情報を変更する');
    at(p,'/changeInput/'+number);await has(p,'社員情報変更',String(number));
  });
  await u(2,async()=>{await retained(p,registered);return '星野 初音、女性、企画部、パスワード空欄';});
  await u(3,async()=>{await has(p,String(number));assert.equal(await p.locator('input[name=empNo]:visible').count(),0);});
  await u(4,async()=>{await deptOptions(p);assert.equal(await field(p,'deptNo').inputValue(),'600');await fill(p,{deptNo:'500'});assert.equal(await field(p,'deptNo').inputValue(),'500');});
  await u(5,async()=>{
    await fill(p,edited);await click(p,'確認画面へ');await has(p,'以下の内容に変更します。よろしいですか？');
    const v=await cells(p);assert.deepEqual([...v.slice(0,5),...v.slice(6)],[String(number),'青木','直人','アオキ','ナオト','男性','開発部']);
    await search(other,'empNo',number);await before(other);await checkDB(query,number,registered);
  });
  await u(6,()=>masked(p,registered.password,edited.password));
  await u(9,async()=>{
    await edit();await fill(p,edited);await click(p,'詳細に戻る');at(p,'/detail/'+number);
    await before(p);await search(p,'empNo',number);await before(p);await checkDB(query,number,registered);
  });
  await u(10,async()=>{
    await edit();await fill(p,edited);await click(p,'確認画面へ');
    await visit(other,'/changeInput/'+number);await fill(other,registered);await click(other,'確認画面へ');
    await click(p,'修正する');at(p,'/changeInput/'+number);
    await click(other,'修正する');at(other,'/changeInput/'+number);
    await has(other,String(number));await retained(other,registered);
    await has(p,String(number));await retained(p,edited);
    return '同じ社員番号で、一方は青木 直人・開発部、もう一方は星野 初音・企画部を保持。どちらもパスワード欄は空';
  });
  await validation(p,u,true,edit,query,number);
  await u(7,async()=>{
    await checkDB(query,number,registered);
    await edit();await fill(p,edited);await click(p,'確認画面へ');await click(p,'変更確定');
    await has(p,'変更が完了しました','社員情報が正常に変更されました。');
  });
  const target=[String(number),'青木','直人','アオキ','ナオト','男性','開発部'];
  const changeTab=group(4,other,record,dir);
  await changeTab(8,async()=>{
    await search(other,'empNo',number);assert.deepEqual(await cells(other),target);
    const row=await checkDB(query,number,edited);assert.equal(await countDB(query),21);
    assert.equal((await query('SELECT emp_no FROM employee WHERE last_name=?',['星野'])).length,0);
    return '同一番号 '+number+'、21件、gender='+row.gender+'、dept_no='+row.dept_no+'、旧姓0件';
  });
  await changeTab(11,async()=>{await openLinkInTab(p,other,'メニューに戻る');await has(other,'メインメニュー','社員一覧','社員検索','新規登録');return '別タブでメインメニューを表示';});
  await u(12,async()=>{await click(p,'検索画面に戻る');await search(p,'keyword','青木',false);await numbers(p,[number]);await has(p,'青木 直人');});

  const d=group(5,p,record,dir);
  const third=await p.context().newPage();
  const noTarget='指定された社員情報は存在しないため、削除できません。';
  const unchanged=async()=>{
    assert.equal(await countDB(query),20);
    assert.deepEqual((await query('SELECT emp_no FROM employee ORDER BY emp_no')).map(r=>r.emp_no),initial);
  };
  await d(1,async()=>{
    assert(number>10020);await checkDB(query,number,edited);
    for(const page of [p,other,third]) await visit(page,'/detail/'+number);
    await click(p,'削除する');at(p,'/deleteConfirm/'+number);
    await has(p,'社員情報の削除確認',String(number));await checkDB(query,number,edited);
  });
  await d(2,async()=>{
    assert.deepEqual(await cells(p),target);await lacks(p,'パスワード',edited.password);
    assert.equal(await p.locator('input:visible,select:visible').count(),0);return target.join(' / ');
  });
  await d(3,()=>has(p,'この社員情報を削除します。この操作は取り消せません。よろしいですか？','削除確定','詳細に戻る'));
  await d(4,async()=>{
    await click(p,'詳細に戻る');assert.deepEqual(await cells(p),target);
    await search(p,'empNo',number);assert.deepEqual(await cells(p),target);await checkDB(query,number,edited);
  });
  await d(5,async()=>{
    await click(third,'削除する');await click(p,'削除する');
    assert.deepEqual(await cells(p),target);assert(number>10020);
    await click(p,'削除確定');await has(p,'削除が完了しました','社員情報がシステムから正常に削除されました。');
  });
  await d(6,async()=>{
    const tab=await p.context().newPage();await visit(tab,'/employeeList');await numbers(tab,initial);
    await unchanged();await tab.close();return 'DB・一覧とも初期20名のみ。削除した番号 '+number+' は0件';
  });
  await d(7,async()=>{
    const tab=await p.context().newPage();await openLinkInTab(p,tab,'メニューに戻る');
    await has(tab,'メインメニュー','社員一覧','社員検索','新規登録');await tab.close();return '別タブでメインメニューを表示';
  });
  await d(8,async()=>{await click(p,'検索画面に戻る');await search(p,'empNo',number,false);await emptyResult(p);});
  await group(5,other,record,dir)(9,async()=>{
    await click(other,'削除する');await has(other,'検索結果一覧',noTarget);await lacks(other,'削除確定');
  });
  await group(5,third,record,dir)(10,async()=>{
    await click(third,'削除確定');await has(third,'検索結果一覧',noTarget);await unchanged();
  });
}
