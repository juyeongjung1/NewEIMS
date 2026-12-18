import { $, api, careers, levels, dateTime } from './common.js';
import { skills, priority, score, knowsGit, makeTeams } from './scoring.mjs';
import { generate } from './leanqr.mjs';

let key = '';
let survey;
let timer;
const size = $('#size');
const qrDialog = $('#qr-dialog');
const demoSize = new URLSearchParams(location.search).get('demo');
const demo = demoSize !== null;
for (let i = 2; i <= 10; i++) size.add(new Option(i + '人', i));
size.value = '4';
$('#weights').textContent = priority.map(s => s.label + ' ' + s.weight + '点').join('、') + '（計100点）';

function element(tag, value) {
  const el = document.createElement(tag);
  el.textContent = value;
  return el;
}

function renderTeams(answers) {
  const fixed = answers.length === 17;
  $('#size-control').hidden = fixed;
  $('#fixed-size').hidden = !fixed;
  let teams = [];
  $('#pending').textContent = '';
  try {
    teams = makeTeams(answers, Number(size.value));
  } catch (err) {
    if (!(err instanceof RangeError)) throw err;
    $('#pending').textContent = err.message;
  }
  const pending = answers.length > 0 && !teams.length;
  $('#surname-note').hidden = fixed || teams.length <= Math.max(1, Math.round(answers.length / Number(size.value)));
  $('#count').textContent = (demo ? '架空の受講者 ' : '回答 ') + answers.length + '人　／　' +
    (pending ? '編成保留' : teams.length + 'チーム');
  const list = $('#teams');
  list.replaceChildren();
  list.classList.toggle('fixed', fixed);
  if (!answers.length) list.textContent = '回答が届いたら「最新の回答を取得」を押してください。';
  const groups = pending ? [answers.map(a => ({ ...a, score: score(a) }))] : teams;
  groups.forEach((members, index) => {
    const team = document.createElement('section');
    team.className = 'team';
    const title = index === 0 && teams.length > 1 ? 'チーム 1（上位）' : 'チーム ' + (index + 1);
    const heading = element('h3', pending ? '未編成の回答' : title);
    if (!pending) {
      const average = members.reduce((sum, a) => sum + a.score, 0) / members.length;
      heading.append(element('span', members.length + '人　平均 ' + average.toFixed(1) + '点'),
        element('span', 'Git ①・②　' + members.filter(knowsGit).length + '人'));
    }
    team.append(heading);
    for (const member of members) {
      const row = document.createElement('details');
      const label = document.createElement('summary');
      label.append(element('strong', member.name), element('span', member.department),
        element('span', member.main), element('b', member.score + '点'));
      const dl = document.createElement('dl');
      dl.append(element('dt', 'IT経験年数'), element('dd', careers[member.career]));
      for (const skill of skills) {
        dl.append(element('dt', skill.label), element('dd', levels[member.levels[skill.key] - 1]));
      }
      row.append(label, dl);
      team.append(row);
    }
    list.append(team);
  });
}

function hideResults() {
  clearInterval(timer);
  qrDialog.close();
  survey = null;
  $('#teams').replaceChildren();
  $('#pending').textContent = $('#count').textContent = $('#deadline').textContent = $('#invitation').value = '';
  $('#active').hidden = true;
}

function expire() {
  if (survey && Date.now() >= survey.endsAt) {
    hideResults();
    update('dashboard');
  }
}

async function update(action, params = {}) {
  $('#error').textContent = $('#notice').textContent = '';
  const buttons = document.querySelectorAll('button:not(#logout)');
  buttons.forEach(button => button.disabled = true);
  try {
    const result = await api({ action, ...params }, key);
    hideResults();
    survey = result.survey;
    $('#login').hidden = true;
    $('#logout').hidden = false;
    $('#start').hidden = Boolean(survey);
    if (!survey) {
      if (action === 'clear') $('#notice').textContent = '演習を終了し、全データを破棄しました。';
      return;
    }
    $('#active').hidden = false;
    $('#deadline').textContent = '演習終了日時　' + dateTime(survey.endsAt);
    $('#invitation').value = location.origin + '/#' + survey.id;
    renderTeams(survey.answers);
    timer = setInterval(expire, 1000);
  } catch (err) {
    if (err.status === 401) {
      hideResults();
      key = '';
      $('#login').hidden = false;
      $('#logout').hidden = $('#start').hidden = true;
    }
    if (err.status === 410) {
      hideResults();
      $('#start').hidden = false;
    }
    $('#error').textContent = err.message;
    $('#error').scrollIntoView({ block: 'center' });
  } finally {
    buttons.forEach(button => button.disabled = false);
  }
}

$('#login').onsubmit = event => {
  event.preventDefault();
  key = $('#key').value.trim();
  $('#key').value = '';
  update('dashboard');
};
$('#start').onsubmit = event => {
  event.preventDefault();
  update('start', { endsAt: Date.parse($('#ends').value + '+09:00') });
};
$('#clear').onclick = () => {
  if (confirm('全員の回答と編成結果を完全に破棄します。元に戻せません。演習を終了しますか？')) {
    update('clear', { id: survey.id });
  }
};
$('#refresh').onclick = () => update('dashboard');
$('#qr-open').onclick = () => {
  expire();
  if (!survey) return;
  const bitmap = document.createElement('canvas');
  generate($('#invitation').value).toCanvas(bitmap, { pad: 4, off: [255, 255, 255] });
  const canvas = $('#qr-dialog canvas');
  canvas.width = canvas.height = bitmap.width * 16;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  $('#qr-download').href = canvas.toDataURL('image/png');
  qrDialog.showModal();
};
qrDialog.onclose = () => {
  $('#qr-download').removeAttribute('href');
  $('#qr-dialog canvas').width = 0;
};
$('#copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('#invitation').value);
    $('#copy').textContent = 'コピーしました';
    setTimeout(() => $('#copy').textContent = '回答リンクをコピー', 2000);
  } catch {
    $('#invitation').select();
    $('#copy').textContent = '選択中のリンクをコピーしてください';
  }
};
$('#logout').onclick = () => location.reload();
document.addEventListener('visibilitychange', expire);
window.addEventListener('pagehide', () => { key = ''; hideResults(); });
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });

if (demo) {
  document.body.classList.add('demo');
  $('h1').textContent = 'チーム編成デモ';
  document.title = 'チーム編成デモ | Java総合演習 EIMS';
  $('#login').hidden = $('#reception').hidden = $('#results-heading').hidden = $('#end').hidden = true;
  const { demoAnswers } = await import('./demo.mjs');
  const sample = demoSize === '17' ? demoAnswers.slice(0, 17) : demoAnswers;
  const change = $('#demo-switch');
  change.href = demoSize === '17' ? '?demo' : '?demo=17';
  change.textContent = demoSize === '17' ? '24名のデモを見る' : '17名のデモを見る';
  change.hidden = false;
  $('#active').hidden = false;
  size.onchange = () => renderTeams(sample);
  renderTeams(sample);
} else {
  size.onchange = () => renderTeams(survey.answers);
}
