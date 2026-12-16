export const skills = [
  { key: 'java', label: 'Java', weight: 30 },
  { key: 'sql', label: 'データベース操作（SQL）', weight: 10 },
  { key: 'html', label: 'HTML / CSS', weight: 14 },
  { key: 'spring', label: 'Spring', weight: 24 },
  { key: 'other', label: 'Spring以外のJavaフレームワーク', weight: 18 },
  { key: 'git', label: 'Git', weight: 4 },
];

export const priority = [...skills].sort((a, b) => b.weight - a.weight);

export function score(answer) {
  let total = 0;
  for (const { key, label, weight } of skills) {
    const level = answer.levels?.[key];
    if (![1, 2, 3].includes(level)) throw new RangeError(label + 'の経験を選択してください。');
    total += weight * (3 - level) / 2;
  }
  return total;
}

export function makeTeams(answers, size = 4) {
  if (!Number.isInteger(size) || size < 2 || size > 10) {
    throw new RangeError('チーム人数は2〜10の整数で指定してください。');
  }
  if (!answers.length) return [];

  const ranked = answers.map(answer => ({ ...answer, score: score(answer) }));
  ranked.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    for (const { key } of priority) {
      if (a.levels[key] !== b.levels[key]) return a.levels[key] - b.levels[key];
    }
    return 0;
  });

  const count = Math.max(1, Math.round(ranked.length / size));
  if (count === 1) return [ranked];
  const perTeam = ranked.length / count;
  const topSize = Math.max(Math.floor(perTeam), Math.min(size, Math.ceil(perTeam)));
  const top = ranked.splice(0, topSize);
  const total = team => team.reduce((sum, member) => sum + member.score, 0);
  const target = total(ranked) / ranked.length;

  // 上位チームを除き、最高点と最低点から順にペアを作る。
  const mixed = ranked.splice(0, count - 1).map(member => [member]);
  for (const team of mixed) {
    if (ranked.length) team.push(ranked.pop());
  }

  // 中間層を上下に分け、各チームで目標平均に最も近づく2人を選ぶ。
  while (ranked.length >= 2 * mixed.length) {
    const upper = ranked.splice(0, mixed.length);
    const lower = ranked.splice(-mixed.length);
    for (const team of mixed) {
      const needed = target * (team.length + 2) - total(team);
      let best = Infinity, high, low;
      for (const [i, a] of upper.entries()) {
        for (const [j, b] of lower.entries()) {
          const gap = Math.abs(a.score + b.score - needed);
          if (gap < best) {
            best = gap;
            high = i;
            low = j;
          }
        }
      }
      team.push(upper.splice(high, 1)[0], lower.splice(low, 1)[0]);
    }
  }
  while (ranked.length) {
    const order = [...mixed].sort((a, b) => total(a) - total(b));
    ranked.splice(0, mixed.length).forEach((member, i) => order[i].push(member));
  }
  return [top, ...mixed];
}
