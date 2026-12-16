const encoder = new TextEncoder();

export function surveyStore(db, keyHex) {
  if (typeof keyHex !== 'string' || !/^[0-9a-f]{64}$/i.test(keyHex)) throw new Error('保存用の鍵が不正です。');
  const raw = Uint8Array.from(keyHex.match(/../g), pair => parseInt(pair, 16));
  const key = crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

  async function change(sql, ...values) {
    const result = await db.prepare(sql).bind(...values).run();
    return result.meta.changes === 1;
  }

  return {
    async read() {
      const row = await db.prepare('SELECT version, data FROM survey WHERE id = ?').bind(1).first();
      if (!row) return { survey: null, version: null };
      const bytes = Uint8Array.from(atob(row.data), char => char.charCodeAt(0));
      const params = { name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: encoder.encode(row.version) };
      const plain = await crypto.subtle.decrypt(params, await key, bytes.subarray(12));
      return { survey: JSON.parse(new TextDecoder().decode(plain)), version: row.version };
    },

    async write(next, expected) {
      if (next === null) return change('DELETE FROM survey WHERE id = 1 AND version = ?', expected);

      const version = crypto.randomUUID();
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const params = { name: 'AES-GCM', iv, additionalData: encoder.encode(version) };
      const encrypted = await crypto.subtle.encrypt(params, await key, encoder.encode(JSON.stringify(next)));
      // 先頭12バイトにIVを付けて、暗号文とまとめて保存する。
      const bytes = new Uint8Array(iv.length + encrypted.byteLength);
      bytes.set(iv);
      bytes.set(new Uint8Array(encrypted), iv.length);
      const data = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
      if (expected === null) {
        return change('INSERT OR IGNORE INTO survey (id, version, data) VALUES (1, ?, ?)', version, data);
      }
      return change('UPDATE survey SET version = ?, data = ? WHERE id = 1 AND version = ?', version, data, expected);
    },
  };
}
