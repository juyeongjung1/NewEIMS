# EIMS チーム別の公開デモ

[A・BチームのQRコードを投影する](./eims-teams-ab.png)

| チーム | 公開URL | 配布用QRコード | 最初の画面 |
| --- | --- | --- | --- |
| A | [eims-team-a.trainocate.chatgpt.site](https://eims-team-a.trainocate.chatgpt.site) | [AチームのPNG](./eims-team-a-qr.png) | 社員ログイン |
| B | [eims-team-b.trainocate.chatgpt.site](https://eims-team-b.trainocate.chatgpt.site) | [BチームのPNG](./eims-team-b-qr.png) | メインメニュー |

ChatGPTへのログインは不要です。教材の初期データでは、社員番号 `10001` とパスワード `password` で社員ログインを試せます。Bチームではメニュー右上の「ログイン」を選びます。

同じチームのサイトを開いた人には、社員の登録・変更・削除が共有されます。氏名やパスワードには必ず架空の値を使用してください。

## 公開版の構成

2026年12月25日、Aの `eims_a_1-main.zip` とBの `eims_b_5-main (1).zip` をそれぞれJDK 17でビルドし、一時MySQLに接続した実行用JARから画面を出力しました。Sites上では各チームの画面とスマホ用の表示調整を使い、サーバー処理はWorker、データ保存はチーム別のD1で行います。教材のMySQLには接続しません。

実行コードは各サイトのソース履歴で管理します。受講者のZIP、データベース接続設定、実行用JARはこのフォルダーに含めていません。
