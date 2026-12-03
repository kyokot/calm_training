# calm_training

子どもが「次にすること」を自分で確かめながら、朝・夜・お迎えの手順を進める練習アプリ「じゅんびマスター」。

- `src/app.html` … アプリ本体（スタイルとスクリプトを含む 1 ファイル）
- `index.html` … `node build.mjs` で生成する、そのまま開ける版
- `tests/` … 全画面を通しで操作する確認スクリプト（`node tests/walkthrough-basic.cjs` など。Playwright が必要）
- `docs/research-calmkidsplan.md` … 元にした調査メモ

外部ライブラリは使っていません。設定とシールは端末のブラウザ（localStorage）にだけ保存されます。
