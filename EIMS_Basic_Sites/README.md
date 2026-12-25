# EIMS 共通機能の動作確認用サイト

[共通機能テスト版](https://eims-basic-demo.trainocate.chatgpt.site/)は、[受講者用QRコード](./eims-basic-qr.png)からも開けます。ChatGPTへのログインは不要です。

`EIMS_SpringBoot_Basic` の実行用JARが生成する画面をChatGPT Sitesで使います。社員の検索・登録・変更・削除は `worker.mjs` が担当し、サイト専用のD1に保存します。演習用のMySQLや受講者のプロジェクトには接続しません。

初回アクセス時に社員20人を登録します。操作には架空のデータを使ってください。ログイン機能を含まないため、仮パスワードは入力チェックだけに使い、確認画面のHTMLやD1には残しません。

## 再ビルド

WindowsでJDK 17、MySQL Server 8.0、Node.js 22以降を用意します。リポジトリ直下で次のコマンドを実行します。講師用テストの依存関係を導入済みなら最初の行は省略できます。

```powershell
npm.cmd ci --ignore-scripts --prefix "261216　最新/講師用/04_自動テスト"
Push-Location EIMS_SpringBoot_Basic
.\mvnw.cmd -B -ntp -DskipTests package
Pop-Location
Push-Location EIMS_Basic_Sites
node export.mjs
node build.mjs
Pop-Location
```

`export.mjs` は講師用テストの一時MySQLとJARを起動し、画面・CSS・初期データを `views.json` に出力します。解答のテンプレートを変更した場合は、出力時の置換箇所と既存のブラウザーテストを確認してください。

Sites用の作業フォルダーには `views.json`、`mobile.css`、`worker.mjs`、`build.mjs`、`drizzle/` をコピーします。Sitesの設定でD1のバインド名を `DB` にし、`node build.mjs` で生成した `dist/` をデプロイします。JARやMySQLの接続設定はアップロードしません。
