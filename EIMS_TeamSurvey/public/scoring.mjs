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

// 混成チーム内で同姓が重なったら、点数の近い人と入れ替える。
function separateSurnames(teams) {
  for (const team of teams) {
    const names = new Set(team.map(a => a.surname));
    while (names.size < team.length) {
      const index = team.findIndex((a, i) => team.findIndex(b => b.surname === a.surname) < i);
      const duplicate = team[index];
      let best;
      for (const other of teams) {
        if (other.some(a => a.surname === duplicate.surname)) continue;
        for (const [j, candidate] of other.entries()) {
          // こちらに既にいる姓でも、相手側でも重複していれば全体の重複数は減る。
          const repeats = names.has(candidate.surname);
          if (repeats && !other.some((a, k) => k !== j && a.surname === candidate.surname)) continue;
          const gap = Math.abs(candidate.score - duplicate.score);
          if (!best || (best.repeats && !repeats) || (best.repeats === repeats && gap < best.gap)) {
            best = { other, j, gap, repeats };
          }
        }
      }
      const { other, j } = best;
      team[index] = other[j];
      other[j] = duplicate;
      names.add(team[index].surname);
    }
  }
}

export function makeTeams(answers, size = 4) {
  if (!Number.isInteger(size) || size < 2 || size > 10) {
    throw new RangeError('チーム人数は2〜10の整数で指定してください。');
  }
  if (!answers.length) return [];

  const ordered = answers.map(answer => ({
    ...answer, score: score(answer),
    surname: answer.name.trim().split(/\s+/)[0].normalize('NFKC').toLowerCase(),
  }));
  ordered.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    for (const { key } of priority) {
      if (a.levels[key] !== b.levels[key]) return a.levels[key] - b.levels[key];
    }
    return 0;
  });

  const frequencies = new Map();
  for (const { surname } of ordered) frequencies.set(surname, (frequencies.get(surname) ?? 0) + 1);
  const count = Math.max(Math.round(ordered.length / size), ...frequencies.values());
  if (count === 1) return [ordered];
  const perTeam = ordered.length / count;
  const topSize = Math.max(Math.floor(perTeam), Math.min(size, Math.ceil(perTeam)));
  // チーム数と同じ人数がいる姓は、上位チームにも必ず1人必要。
  const selected = new Set();
  for (const [name, n] of frequencies) if (n === count) selected.add(name);
  for (const name of frequencies.keys()) {
    if (selected.size === topSize) break;
    selected.add(name);
  }
  const top = [], ranked = [];
  for (const member of ordered) {
    if (selected.delete(member.surname)) top.push(member);
    else ranked.push(member);
  }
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
  separateSurnames(mixed);
  return [top, ...mixed];
}
