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
    answer('甲', { html: 1, sql: 1 }),
    answer('乙'),
    answer('丙', { spring: 1 }),
    answer('丁', { java: 1, spring: 1 }),
  ];
  const original = structuredClone(answers);
  const teams = makeTeams(answers, 2);
  assert.deepEqual(teams.map(team => team.map(a => [a.name, a.score])), [
    [['丁', 54], ['丙', 24]], [['甲', 24], ['乙', 0]],
  ]);
  assert.deepEqual(answers, original);
});

test('4人を目安に端数を均等配分し、全員を一度ずつ割り当てる', () => {
  for (const [n, sizes] of [[0, []], [1, [1]], [5, [5]], [6, [3, 3]], [10, [4, 3, 3]], [17, [5, 4, 4, 4]]]) {
    const answers = Array.from({ length: n }, (_, i) => answer(String(i)));
    const teams = makeTeams(answers);
    assert.deepEqual(teams.map(team => team.length).sort((a, b) => b - a), sizes);
    assert.deepEqual(teams.flat().map(a => a.name).sort(), answers.map(a => a.name).sort());
  }
});

test('デモは上位4名を固定し、残りは高得点と低得点を組み合わせて平均点を揃える', () => {
  const teams = makeTeams(demoAnswers);
  assert.deepEqual(teams.map(team => team.length), [4, 4, 4, 4, 4, 4]);
  assert.equal(new Set(teams.flat().map(a => a.name)).size, 24);
  const scores = teams.map(team => team.map(a => a.score));
  assert.deepEqual(scores[0], [100, 86, 86, 86]);
  assert.deepEqual(scores.slice(1).map(s => s.slice(0, 2)), [[84, 0], [81, 5], [70, 7], [67, 7], [60, 9]]);
  const averages = scores.slice(1).map(s => s.reduce((sum, x) => sum + x, 0) / s.length);
  assert.ok(Math.max(...averages) - Math.min(...averages) <= 1);
});

test('人数や目安を変えても上位チームを守り、重複・漏れや2人以上の差が生じない', () => {
  for (let size = 2; size <= 10; size++) {
    for (let n = 1; n <= demoAnswers.length; n++) {
      const answers = demoAnswers.slice(0, n);
      const teams = makeTeams(answers, size);
      const sizes = teams.map(team => team.length);
      assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
      assert.deepEqual(teams[0].map(a => a.score), answers.map(score).sort((a, b) => b - a).slice(0, sizes[0]));
      assert.deepEqual(teams.flat().map(a => a.name).sort(), answers.map(a => a.name).sort());
    }
  }
});

test('上位チームでは同姓の最高得点者を残し、他の姓から得点順に補う', () => {
  const answers = [
    answer('佐藤 太郎', { java: 1 }), answer(' 佐藤　 花子 ', { java: 1, spring: 1 }),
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
    .map((name, requestId) => ({ ...answer(name), requestId }));
  for (const [size, count] of [[4, 3], [2, 4]]) {
    const teams = makeTeams(answers, size);
    assert.equal(teams.length, count);
    for (const team of teams) assert.equal(new Set(team.map(a => a.name.trim().split(/\s+/)[0])).size, team.length);
    const sizes = teams.map(team => team.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    assert.deepEqual(teams.flat().map(a => a.requestId).sort(), answers.map(a => a.requestId));
  }
});
