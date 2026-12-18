import test from 'node:test';
import assert from 'node:assert/strict';
import { skills, score, makeTeams } from '../public/scoring.mjs';
import { demoAnswers } from '../public/demo.mjs';

function answer(name, levels = {}) {
  return { name, levels: { java: 3, sql: 3, html: 3, spring: 3, other: 3, git: 3, ...levels } };
}

test('経験①は満点、②は半点、③は0点。氏名や経歴、メインスキルは点数に影響しない', () => {
  const weights = { java: 30, spring: 24, other: 18, html: 14, sql: 10, git: 4 };
  assert.equal(skills.length, 6);
  for (const [key, weight] of Object.entries(weights)) {
    assert.equal(score(answer('甲', { [key]: 1 })), weight);
    assert.equal(score(answer('乙', { [key]: 2 })), weight / 2);
  }
  assert.equal(score({ ...answer('丙'), department: '開発部', career: '11年以上', main: 'Java' }), 0);
  assert.equal(score(answer('甲', Object.fromEntries(skills.map(({ key }) => [key, 1])))), 100);
});

test('未回答や範囲外のレベル、無効なチーム人数は受け付けない', () => {
  for (const java of [0, 4, 1.5, '1', undefined]) {
    assert.throws(() => score(answer('甲', { java })), RangeError);
  }
  for (const size of [1, 11, 3.5]) {
    assert.throws(() => makeTeams([answer('甲')], size), RangeError);
  }
});

test('点数順で同点は配点の高いスキルから比較し、元の回答を変更しない', () => {
  const answers = [
    answer('甲', { html: 1, sql: 1, git: 2 }),
    answer('乙'),
    answer('丙', { spring: 1, git: 2 }),
    answer('丁', { java: 1, spring: 1 }),
  ];
  const original = structuredClone(answers);
  const teams = makeTeams(answers, 2);
  assert.deepEqual(teams.map(team => team.map(a => [a.name, a.score])), [
    [['丁', 54], ['丙', 26]], [['甲', 26], ['乙', 0]],
  ]);
  assert.deepEqual(answers, original);
});

test('4人を目安に端数を均等配分し、全員を一度ずつ割り当てる', () => {
  for (const [n, sizes] of [[0, []], [1, [1]], [5, [5]], [6, [3, 3]], [10, [4, 3, 3]], [17, [5, 4, 4, 4]]]) {
    const answers = Array.from({ length: n }, (_, i) => answer(String(i), { git: 2 }));
    const teams = makeTeams(answers);
    assert.deepEqual(teams.map(team => team.length).sort((a, b) => b - a), sizes);
    assert.deepEqual(teams.flat().map(a => a.name).sort(), answers.map(a => a.name).sort());
  }
});

test('デモは上位4名を固定し、残りは高得点と低得点を組み合わせて平均点を揃える', () => {
  const teams = makeTeams(demoAnswers);
  assert.deepEqual(teams.map(team => team.length), [4, 4, 4, 4, 4, 4]);
  assert.deepEqual(teams.map(team => team.filter(a => a.levels.git <= 2).length), [4, 3, 2, 4, 3, 4]);
  assert.equal(new Set(teams.flat().map(a => a.name)).size, 24);
  const scores = teams.map(team => team.map(a => a.score));
  assert.deepEqual(scores[0], [100, 86, 86, 86]);
  assert.deepEqual(scores.slice(1).map(s => s.slice(0, 2)), [[84, 0], [81, 5], [70, 7], [67, 7], [60, 9]]);
  const averages = scores.slice(1).map(s => s.reduce((sum, x) => sum + x, 0) / s.length);
  assert.ok(Math.max(...averages) - Math.min(...averages) <= 1);
});

test('Git①②の3人が上位に集中しても、最高点の人を残して各チームに1人ずつ分ける', () => {
  const answers = Array.from({ length: 12 }, (_, i) =>
    answer(String(i), { java: i < 4 ? 1 : 3, git: i === 0 ? 1 : i < 3 ? 2 : 3 }));
  const teams = makeTeams(answers);
  assert.deepEqual(teams.map(team => team.filter(a => a.levels.git <= 2).length), [1, 1, 1]);
  assert.equal(teams[0][0].name, '0');
  assert.equal(new Set(teams.flat().map(a => a.name)).size, 12);
});

test('上位全員がGit③で、ほかのチームと姓が重なってもGit①②の人を配置する', () => {
  const answers = ['甲', '乙', '丙', '丁', '甲', '乙', '丙', '丁'].map((name, i) =>
    answer(name + ' ' + i, { java: i < 4 ? 1 : 3, git: i < 4 ? 3 : 2 }));
  const teams = makeTeams(answers);
  assert.equal(teams.length, 2);
  for (const team of teams) {
    assert.ok(team.some(a => a.levels.git === 2));
    assert.equal(new Set(team.map(a => a.surname)).size, 4);
  }
});

test('混成チーム間だけでGit①②を分散できるときは上位チームを変えない', () => {
  const answers = Array.from({ length: 12 }, (_, i) =>
    answer(String(i), { java: i < 4 ? 1 : 3, spring: i < 6 ? 1 : 3, git: i < 5 || i === 11 ? 2 : 3,
      sql: i < 11 ? 1 : 3 }));
  const teams = makeTeams(answers);
  assert.deepEqual(teams[0].map(a => a.name), ['0', '1', '2', '3']);
  assert.deepEqual(teams.map(team => team.filter(a => a.levels.git <= 2).length), [4, 1, 1]);
});

test('17名は4・4・4・5人に固定し、最下位の2人はチーム4に入れる', () => {
  const answers = demoAnswers.slice(0, 17);
  for (const size of [4, 5]) {
    const teams = makeTeams(answers, size);
    assert.deepEqual(teams.map(team => team.length), [4, 4, 4, 5]);
    assert.deepEqual(teams[0].map(a => a.score), [100, 86, 86, 84]);
    assert.deepEqual(teams[3].slice(-2).map(a => a.score), [7, 0]);
    assert.ok(teams.every(team => team.some(a => a.levels.git <= 2)));
    const averages = teams.slice(1).map(team => team.reduce((sum, a) => sum + a.score, 0) / team.length);
    assert.ok(Math.max(...averages) - Math.min(...averages) <= 1);
  }
});

test('17名でGit①②が同姓の4人に限られても、下位2人を含む全チームで両条件を満たす', () => {
  const answers = Array.from({ length: 17 }, (_, i) =>
    answer((i < 4 ? '佐藤' : '姓' + i) + ' ' + i, { java: i < 15 ? 1 : 3, git: i < 4 ? 2 : 3 }));
  const teams = makeTeams(answers);
  assert.deepEqual(teams.map(team => team.length), [4, 4, 4, 5]);
  assert.equal(new Set(teams.flat().map(a => a.name)).size, 17);
  for (const team of teams) {
    assert.equal(team.filter(a => a.levels.git <= 2).length, 1);
    assert.equal(new Set(team.map(a => a.surname)).size, team.length);
  }
  assert.deepEqual(teams[3].slice(-2).map(a => a.score), [0, 0]);
});

test('Git①②が不足する場合や17名の固定条件が両立しない場合は編成を保留する', () => {
  assert.throws(() => makeTeams([answer('甲')]), /あと1人/);
  const answers = demoAnswers.slice(0, 17);
  assert.throws(() => makeTeams(answers.map((a, i) => answer(a.name, { git: i < 3 ? 2 : 3 }))), /あと1人/);
  assert.throws(() => makeTeams(answers.map((a, i) => i < 5 ? { ...a, name: '佐藤 ' + i } : a)), /同じ姓/);
  assert.throws(() => makeTeams(answers.map(a => score(a) <= 7 ? { ...a, name: '佐藤 ' + a.name } : a)), /下位2人/);
});

test('同点の下位候補に同姓がいれば、別の姓の同点者をチーム4に選ぶ', () => {
  const answers = Array.from({ length: 17 }, (_, i) =>
    answer((i >= 15 ? '佐藤' : '姓' + i) + ' ' + i, { java: i < 14 ? 1 : 3, git: 2 }));
  const lowest = makeTeams(answers)[3].slice(-2);
  assert.deepEqual(lowest.map(a => a.score), [2, 2]);
  assert.notEqual(lowest[0].surname, lowest[1].surname);
});

test('人数や目安を変えても上位チームを守り、重複・漏れや2人以上の差が生じない', () => {
  for (let size = 2; size <= 10; size++) {
    for (let n = 1; n <= demoAnswers.length; n++) {
      const answers = demoAnswers.slice(0, n);
      const teams = makeTeams(answers, size);
      const sizes = teams.map(team => team.length);
      assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
      assert.ok(teams.every(team => team.some(a => a.levels.git <= 2)));
      const ranked = [...answers].sort((a, b) => score(b) - score(a));
      if (ranked.slice(sizes[0]).filter(a => a.levels.git <= 2).length >= teams.length - 1) {
        assert.deepEqual(teams[0].map(a => a.score), ranked.slice(0, sizes[0]).map(score));
      }
      assert.deepEqual(teams.flat().map(a => a.name).sort(), answers.map(a => a.name).sort());
    }
  }
});

test('上位チームでは同姓の最高得点者を残し、他の姓から得点順に補う', () => {
  const answers = [
    answer('佐藤 太郎', { java: 1, git: 2 }), answer(' 佐藤　 花子 ', { java: 1, spring: 1, git: 2 }),
    answer('鈴木 仁', { spring: 1 }), answer('伊藤 茜', { other: 1 }),
    answer('田中 圭', { html: 1 }), answer('高橋 翼', { sql: 1 }),
    answer('山本 隆'), answer('山田 葵'),
  ];
  assert.deepEqual(makeTeams(answers)[0].map(a => a.name.trim()), ['佐藤　 花子', '鈴木 仁', '伊藤 茜', '田中 圭']);
});

test('混成チームでは高得点者と低得点者の姓が同じでも別チームにする', () => {
  const answers = [
    '青木 甲', '伊藤 乙', '田中 丙', '山本 丁', '佐藤 太郎', '鈴木 仁',
    '中野 陸', '小林 望', '加藤 夏', '三浦 凛', '鈴木　桜', '佐藤 花子',
  ].map((name, i) => answer(name, { java: i < 4 ? 1 : i < 6 ? 2 : 3, git: i < 10 ? 1 : 3 }));
  const teams = makeTeams(answers);
  assert.equal(teams.length, 3);
  for (const team of teams) assert.equal(new Set(team.map(a => a.name.split(/\s+/)[0])).size, team.length);
  assert.deepEqual(teams.flat().map(a => a.name).sort(), answers.map(a => a.name).sort());
});

test('同姓同名も別回答として扱い、最多の姓の人数を下限にチーム数を決める', () => {
  const answers = ['佐藤 太郎', '佐藤 太郎', ' 佐藤　次郎 ', '伊藤 仁', '伊藤 茜', '田中 圭', '高橋 翼', '山田 葵']
    .map((name, requestId) => ({ ...answer(name, { git: 2 }), requestId }));
  for (const [size, count] of [[4, 3], [2, 4]]) {
    const teams = makeTeams(answers, size);
    assert.equal(teams.length, count);
    for (const team of teams) assert.equal(new Set(team.map(a => a.name.trim().split(/\s+/)[0])).size, team.length);
    const sizes = teams.map(team => team.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    assert.deepEqual(teams.flat().map(a => a.requestId).sort(), answers.map(a => a.requestId));
  }
});
