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
    assert.deepEqual(teams.map(team => team.length), sizes);
    assert.deepEqual(teams.flat().map(a => a.name), answers.map(a => a.name));
  }
});

test('デモの24名を点数順に4人ずつ6チームに編成する', () => {
  const teams = makeTeams(demoAnswers);
  assert.deepEqual(teams.map(team => team.length), [4, 4, 4, 4, 4, 4]);
  assert.equal(new Set(teams.flat().map(a => a.name)).size, 24);
  const scores = teams.flat().map(a => a.score);
  assert.deepEqual(scores, demoAnswers.map(score).sort((a, b) => b - a));
});
