import { $, careers, levels, dateTime, api } from './common.js';
import { skills } from './scoring.mjs';

const id = location.hash.slice(1);
const form = $('#survey');
const sections = form.querySelectorAll('section');
const steps = document.querySelectorAll('.steps li');
const privacy = $('#privacy');
const next = $('#next');
const requestId = crypto.randomUUID();
let step = 0;

const copy = privacy.cloneNode(true);
copy.removeAttribute('id');
copy.className = 'privacy';
$('dialog').prepend(copy);
$('#policy').onclick = () => $('dialog').showModal();

function choices(name, labels, offset) {
  return labels.map((label, i) =>
    `<label><input type="radio" name="${name}" value="${i + offset}" required>${label}</label>`
  ).join('');
}

$('#careers').innerHTML = choices('career', careers, 0);
$('#skills').innerHTML = skills.map(({ key, label }) => `
  <fieldset>
    <legend class="label">${label}</legend>
    ${key === 'other' ? '<small>Struts、Seasar、Doma など</small>' : ''}
    <div class="choices">${choices(key, levels, 1)}</div>
  </fieldset>`).join('');

function answer() {
  const fields = new FormData(form);
  return {
    name: fields.get('familyName').trim() + ' ' + fields.get('givenName').trim(),
    department: fields.get('department').trim(),
    main: fields.get('main').trim(), career: Number(fields.get('career')),
    levels: Object.fromEntries(skills.map(({ key }) => [key, Number(fields.get(key))]))
  };
}

function review() {
  const data = answer();
  const fields = [
    ['お名前', data.name], ['所属部署', data.department], ['IT経験年数', careers[data.career]],
    ['メインスキル', data.main], ...skills.map(({ key, label }) => [label, levels[data.levels[key] - 1]])
  ];
  $('#summary').replaceChildren();
  for (const [key, value] of fields) {
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = key;
    description.textContent = value;
    $('#summary').append(term, description);
  }
}

function navigate(to) {
  step = to;
  $('#error').textContent = '';
  steps.forEach((item, i) => {
    sections[i].hidden = i !== step;
    item.classList.toggle('done', i < step);
    item.setAttribute('aria-current', i === step ? 'step' : 'false');
    item.firstChild.textContent = i < step ? '✓' : i + 1;
  });
  $('#back').hidden = !step;
  $('#next span').textContent = ['次へ進む', '回答内容を確認する', id ? '回答を送信する' : 'プレビューを終了'][step];
  privacy.hidden = step === 1;
  if (step === 2) {
    review();
    $('#consent').before(privacy);
  } else {
    $('#error').before(privacy);
    form.elements.consent.checked = false;
  }
  sections[step].querySelector('h2').focus({ preventScroll: true });
  $('.steps').scrollIntoView();
}

function finish(title, message) {
  form.reset();
  $('#summary').replaceChildren();
  form.hidden = $('.steps').hidden = true;
  $('#finish h2').textContent = title;
  $('#finish p').textContent = message;
  $('#finish').hidden = false;
  $('#finish').focus();
  window.scrollTo(0, 0);
}

$('#back').onclick = () => navigate(step - 1);
form.onsubmit = async event => {
  event.preventDefault();
  if (next.disabled) return;
  for (const field of sections[step].querySelectorAll('input')) {
    if (field.type === 'text') field.value = field.value.trim();
    if (field.name === 'givenName') {
      const length = form.elements.familyName.value.length + 1 + field.value.length;
      field.setCustomValidity(length > 80 ? '姓と名を合わせて79文字以内で入力してください。' : '');
    }
    if (!field.reportValidity()) return;
  }
  if (step < 2) return navigate(step + 1);
  if (!id) return finish('プレビューが終了しました', '入力内容は送信・保存されていません。実際の回答には講師からの専用リンクをご利用ください。');
  next.disabled = $('#back').disabled = true;
  $('#error').textContent = '';
  const submission = { action: 'submit', id, requestId, consent: form.elements.consent.checked, answer: answer() };
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      $('#next span').textContent = attempt ? '再送信中…' : '送信中…';
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      try {
        await api(submission, null, controller.signal);
        return finish('ご回答ありがとうございました', '回答を受け付けました。この画面を閉じてください。');
      } catch (err) {
        if (err.status === 410) return finish('受付終了', err.message);
        const retry = !err.status || [408, 409, 429].includes(err.status) || err.status >= 500;
        if (!retry || attempt === 2) {
          $('#error').textContent = retry
            ? '送信完了を確認できません。画面を更新せず、少し待ってからもう一度送信してください。同じ回答は重複しません。'
            : err.message;
          return;
        }
      } finally {
        clearTimeout(timeout);
      }
      await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1) + Math.random() * 1000));
    }
  } finally {
    next.disabled = $('#back').disabled = false;
    $('#next span').textContent = '回答を送信する';
  }
};

async function init() {
  if (!id) {
    $('#preview').hidden = false;
  } else {
    try {
      const { endsAt } = await api({ action: 'status', id });
      $('#deadline').textContent = '演習終了日時　' + dateTime(endsAt);
    } catch (err) {
      return finish(err.status === 410 ? '受付終了' : '受付状況を確認できません', err.message);
    }
  }
  form.hidden = false;
  next.disabled = false;
}

window.addEventListener('hashchange', () => location.reload());
window.addEventListener('pagehide', () => {
  form.reset();
  $('#summary').replaceChildren();
});
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
init();
