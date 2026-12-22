| 終端機 | 指令 | 作用 |
| --- | --- | --- |
| 視窗 1 | `cd /Users/benjamin/.gemini/antigravity/scratch/cpp-collab-ide && npm start` | 啟動 IDE 本機伺服器（`localhost:3001`） |
| 視窗 2 | `cloudflared tunnel --url http://localhost:3001` | 建立免費加密通道，印出 `https://xxxx.trycloudflare.com` 公開網址 |
| 瀏覽器 | 開啟該 `https://xxxx.trycloudflare.com` 網址 | 教師進入後，點選「功能選單 ▾ → 複製學生邀請連結」傳給任何網路的學生即可共編 |
cloudflared tunnel --protocol http2 --url http://localhost:3001 學校網路用這個
