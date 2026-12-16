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
