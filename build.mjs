// node build.mjs → dist/online（可部署：Cloudflare 或自己的電腦）
import fs from 'node:fs';
const page = boot => `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8"><title>鬼影實錄</title>
<meta name="claude:search" content="桌遊《鬼影實錄》線上試玩版。5 到 10 人的隱藏身分推理遊戲，深色靈異照片風格。">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#140d09"><meta name="robots" content="noindex">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@700&family=Noto+Sans+TC:wght@400;700;900&family=Noto+Serif+TC:wght@900&display=swap"><link rel="stylesheet" href="style.css"></head>
<body><div id="app"><main><p>載入中</p></main></div><div id="ov"></div><div id="toast" role="status"></div><script type="module" src="${boot}"></script></body></html>`;
fs.rmSync('dist', { recursive: true, force: true });
const put = (dir, files) => { fs.mkdirSync(dir, { recursive: true }); files.forEach(f => fs.copyFileSync('src/' + f, `${dir}/${f}`)); };
const pub = 'dist/online/public';
put(pub, ['style.css', 'ui.js', 'config.js', 'stories.js', 'boot-net.js', 'qr.js']); fs.writeFileSync(pub + '/index.html', page('boot-net.js')); fs.cpSync('img', pub + '/img', { recursive: true });
put('dist/online', ['config.js', 'engine.js', 'room.js', 'server-core.js', 'worker.js']); fs.copyFileSync('src/node.js', 'dist/online/server.mjs'); fs.writeFileSync('dist/online/package.json', '{"type":"module","private":true}');
