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
  const base = Math.floor(ranked.length / count);
  const extra = ranked.length % count;
  let start = 0;
  return Array.from({ length: count }, (_, i) => {
    const end = start + base + (i < extra ? 1 : 0);
    const team = ranked.slice(start, end);
    start = end;
    return team;
  });
}
