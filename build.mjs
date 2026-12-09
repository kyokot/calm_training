// Wraps src/app.html (the page body, with its own <title>, <style> and <script>)
// in a full HTML document so it can be opened directly or served by any static host.
import { readFileSync, writeFileSync } from 'node:fs';

const body = readFileSync(new URL('./src/app.html', import.meta.url), 'utf8');
const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<style>html{padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}body{margin:0}[hidden]{display:none!important}</style>
</head>
<body>
${body}</body>
</html>
`;
writeFileSync(new URL('./index.html', import.meta.url), html);
console.log('index.html written');
