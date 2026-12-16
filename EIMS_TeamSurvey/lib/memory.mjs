// ローカル動作確認専用。本番の保存先には接続しない。
export function memoryStore() {
  let survey = null;
  let version = null;
  return {
    read: () => ({ survey: structuredClone(survey), version }),
    write(next, expected) {
      if (version !== expected) return false;
      survey = structuredClone(next);
      version = next ? crypto.randomUUID() : null;
      return true;
    }
  };
}
