# 鬼影實錄 線上試玩版

5～10 人各用自己的手機加入同一個房間。身分與照片只存在伺服器，玩家只會收到自己該看到的資料。

- 改規則、人數、角色：`src/config.js`
- 規則引擎：`src/engine.js`；畫面：`src/ui.js`
- `npm test`：用程式模擬每個人的操作（`autoplay.js`，不會放進遊戲）跑完整局，並檢查秘密不外洩（不能當平衡證據）
- 測試頁 `/test`（`src/test.js`）：一個人試平板版，假玩家只在這一頁出現，正式頁沒有入口
- `npm start`：在自己的電腦上跑，開 http://localhost:8787
- 推上 `main` 後，Cloudflare 會自動部署（`npx wrangler deploy`）
- 身分牌萬用碼：伺服器的機密設定 `MASTER_PIN`（4～12 位數字），不要寫進程式碼。沒設定就沒有萬用碼
