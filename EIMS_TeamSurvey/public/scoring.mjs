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

export const knowsGit = member => member.levels.git <= 2;
const total = team => team.reduce((sum, member) => sum + member.score, 0);

// 同姓を分けた後、Git①②が2人以上いるチームから1人ずつ移す。
function distributeGit(top, mixed) {
  for (const team of [top, ...mixed]) {
    if (team.some(knowsGit)) continue;
    let best;
    for (const donor of [...mixed, top]) {
      if (donor === top && best) break; // 混成チーム同士で交換できるなら上位を維持
      const candidates = donor.filter(knowsGit);
      if (candidates.length < 2) continue;
      for (const incoming of candidates) {
        for (const outgoing of team) {
          if (incoming.surname !== outgoing.surname &&
              (team.some(a => a.surname === incoming.surname) || donor.some(a => a.surname === outgoing.surname))) continue;
          const change = incoming.score - outgoing.score;
          const cost = team === top ? -change : donor === top ? change : Math.abs(change);
          if (!best || cost < best.cost) best = { donor, incoming, outgoing, cost };
        }
      }
    }
    const { donor, incoming, outgoing } = best;
    donor[donor.indexOf(incoming)] = outgoing;
    team[team.indexOf(outgoing)] = incoming;
  }
  top.sort((a, b) => b.score - a.score);
}

function* combinations(pool, size, start = 0) {
  if (!size) {
    yield [];
    return;
  }
  for (let i = start; i <= pool.length - size; i++) {
    for (const rest of combinations(pool, size - 1, i + 1)) yield [pool[i], ...rest];
  }
}

// 17人限定。上位4人を優先し、その組み合わせでチーム2〜4の平均点差を最小にする。
function teamsOf17(ordered, gitCount, frequencies) {
  const required = [...frequencies].filter(([, n]) => n === 4).map(([name]) => name);
  const valid = team => {
    const names = new Set(team.map(a => a.surname));
    return names.size === team.length && required.every(name => names.has(name)) && team.some(knowsGit);
  };
  const fives = [...combinations(ordered, 5)].filter(team =>
    team[3].score === ordered[15].score && team[4].score === ordered[16].score &&
    valid(team) && gitCount - team.filter(knowsGit).length >= 3);
  for (const top of combinations(ordered, 4)) {
    if (!valid(top) || gitCount - top.filter(knowsGit).length < 3) continue;
    let best, gap = Infinity;
    for (const five of fives) {
      if (five.some(a => top.includes(a))) continue;
      const eight = ordered.filter(a => !top.includes(a) && !five.includes(a));
      if (eight.filter(knowsGit).length < 2) continue;
      // チーム2と3の入れ替えは同じ編成なので、先頭の1人はチーム2に固定。
      for (const three of combinations(eight.slice(1), 3)) {
        const second = [eight[0], ...three];
        const third = eight.filter(a => !second.includes(a));
        if (!valid(second) || !valid(third)) continue;
        const averages = [second, third, five].map(team => total(team) / team.length);
        const diff = Math.max(...averages) - Math.min(...averages);
        if (diff < gap) {
          best = [top, second, third, five];
          gap = diff;
          if (gap === 0) return best;
        }
      }
    }
    if (best) return best;
  }
  throw new RangeError('下位2人をチーム4に入れると、同姓の分離と各チームへのGit①②の配置を両立できません。');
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
  const most = Math.max(...frequencies.values());
  const fixed = ordered.length === 17;
  if (fixed && most > 4) throw new RangeError('同じ姓の方が' + most + '人いるため、4チームに分けられません。');
  const count = fixed ? 4 : Math.max(Math.round(ordered.length / size), most);
  const gitCount = ordered.filter(knowsGit).length;
  if (gitCount < count) {
    throw new RangeError(count + 'チームに対してGit①②の方は' + gitCount + '人です。あと' + (count - gitCount) + '人必要です。');
  }
  if (fixed) return teamsOf17(ordered, gitCount, frequencies);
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
  distributeGit(top, mixed);
  return [top, ...mixed];
}
