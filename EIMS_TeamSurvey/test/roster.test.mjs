import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRosters } from '../lib/roster.mjs';
import { demoAnswers } from '../public/demo.mjs';
import { makeTeams, score } from '../public/scoring.mjs';

test('両方の名簿は講師画面と同じ編成で、投影用には氏名だけを名前順で出力する', () => {
  const answers = demoAnswers.slice(0, 17).map((a, i) => ({ ...a, requestId: String(i) }));
  const { instructor, participants } = makeRosters(answers);
  const teams = makeTeams(answers);
  assert.deepEqual(participants, teams.map(team =>
    team.map(a => a.name).sort((a, b) => a.localeCompare(b, 'ja'))));
  assert.deepEqual(instructor.map(team => team.map(a => a.name)), teams.map(team => team.map(a => a.name)));
  for (const member of instructor.flat()) {
    assert.equal(member.score, score(member));
    assert.ok(!('requestId' in member));
  }
});
