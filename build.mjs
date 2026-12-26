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
put(pub, ['style.css', 'ui.js', 'config.js', 'stories.js', 'reveal.js', 'net.js', 'boot-net.js', 'boot-frame.js', 'qr.js', 'test.js', 'test.css']); fs.writeFileSync(pub + '/index.html', page('boot-net.js')); fs.writeFileSync(pub + '/test-frame.html', page('boot-frame.js'));
// 測試頁：獨立網址 /test，正式頁沒有連過來
fs.writeFileSync(pub + '/test.html', `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8"><title>鬼影實錄 測試頁</title><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><link rel="stylesheet" href="test.css"></head>
<body><header><div class="bar"><strong>測試用</strong><button type="button" id="auto">幫我按一步</button><button type="button" id="menu">跳到</button></div><nav id="tabs" aria-label="看哪個畫面"></nav><p id="note">正在開桌</p></header>
<main id="stage"></main><div id="panel" hidden><div><button type="button" id="back">關閉</button><h2>數位實體版怎麼開</h2><div id="modes"></div><h2>桌上那台是什麼</h2><div id="dev"></div><p>玩到一半也能換，就像把折疊機打開或收起來。</p><h2>看拍到鬼的畫面</h2><div id="ghosts"></div><label class="ck"><input type="checkbox" id="nth"> 看同一場的第二張鬼（比較安靜，在耳邊說話）</label><p>請先把音量打開。這裡只是試看，不會影響牌局。</p><h2>跳到哪裡</h2><div id="jumps"></div><p>每次都會重新開一局。</p><h2>幾個人</h2><div id="sizes"></div><p>想用自己的手機一起試，選「大家用手機」和 9 人以下，回到開桌畫面掃 QR 碼，會自動換掉一位假玩家。</p></div></div><div id="fast" hidden>快轉中</div><div id="msg" role="status"></div><script type="module" src="test.js"></script></body></html>`);
 fs.cpSync('img', pub + '/img', { recursive: true });
put('dist/online', ['config.js', 'engine.js', 'room.js', 'server-core.js', 'worker.js']); fs.copyFileSync('src/node.js', 'dist/online/server.mjs'); fs.writeFileSync('dist/online/package.json', '{"type":"module","private":true}');
