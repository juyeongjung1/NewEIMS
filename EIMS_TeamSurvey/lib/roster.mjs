import { makeTeams } from '../public/scoring.mjs';

export function makeRosters(answers) {
  const teams = makeTeams(answers);
  const instructor = teams.map(team => team.map(({ name, department, career, main, levels, score }) =>
    ({ name, department, career, main, levels, score })));
  // 投影用には氏名だけを渡し、チーム内の得点順も残さない。
  const participants = teams.map(team => team.map(member => member.name)
    .sort((a, b) => a.localeCompare(b, 'ja')));
  return { instructor, participants };
}
