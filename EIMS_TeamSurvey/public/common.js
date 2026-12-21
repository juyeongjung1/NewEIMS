export const $ = selector => document.querySelector(selector);
export const careers = ['0〜1年', '2〜3年', '4〜7年', '8〜10年', '11年以上'];
export const levels = ['① 自力で書ける', '② 調べながら書ける', '③ 理解に時間がかかる'];
export const dateTime = time => new Date(time).toLocaleString('ja-JP', {
  timeZone: 'Asia/Tokyo', dateStyle: 'long', timeStyle: 'short'
}) + '（日本時間）';

export async function api(body, key, signal) {
  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = 'Bearer ' + key;
  const response = await fetch('/api/survey', {
    method: 'POST', headers, body: JSON.stringify(body), cache: 'no-store', signal
  }).catch(() => null);
  const data = await response?.json().catch(() => null);
  if (!data || !response.ok) {
    const error = new Error(data?.message || '通信に失敗しました。接続を確認して再度お試しください。');
    error.status = response?.status;
    throw error;
  }
  return data;
}
