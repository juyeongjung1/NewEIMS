import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { get, put, del, BlobPreconditionFailedError } from '@vercel/blob';
import { handle } from '../lib/survey.mjs';

const path = 'survey.bin';
// SDK内で古いETagの書き込みを繰り返さず、再試行時は必ず最新の回答を読み直す。
process.env.VERCEL_BLOB_RETRIES = '0';
const key = () => Buffer.from(process.env.DATA_KEY, 'hex');
const store = {
  async read() {
    const result = await get(path, { access: 'private', useCache: false, abortSignal: AbortSignal.timeout(6000) });
    if (!result) return { survey: null, version: null };
    if (!result.blob.etag) throw new Error('保存先のバージョンを確認できません。');
    const bytes = Buffer.from(await new Response(result.stream).arrayBuffer());
    const decipher = createDecipheriv('aes-256-gcm', key(), bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const data = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
    return { survey: JSON.parse(data.toString()), version: result.blob.etag };
  },
  async write(survey, version) {
    try {
      if (survey === null) {
        await del(path, { ifMatch: version });
      } else {
        const iv = randomBytes(12);
        const cipher = createCipheriv('aes-256-gcm', key(), iv);
        const data = Buffer.concat([cipher.update(JSON.stringify(survey)), cipher.final()]);
        await put(path, Buffer.concat([iv, cipher.getAuthTag(), data]), {
          access: 'private', addRandomSuffix: false, ifMatch: version ?? undefined, abortSignal: AbortSignal.timeout(6000),
          ttlDays: Math.max(1, Math.ceil((survey.endsAt - Date.now()) / 86400000))
        });
      }
      return true;
    } catch (err) {
      if (err instanceof BlobPreconditionFailedError) return false;
      throw err;
    }
  }
};

export default {
  fetch(request) {
    return handle(request, store, process.env.ADMIN_HASH);
  }
};
