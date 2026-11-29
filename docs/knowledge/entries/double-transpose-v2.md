---
title: 上游已轉調的 MusicXML 不可再由前端重複轉調
keywords: [MusicXML, double transpose, fifths, accidental, Rails, music report]
dateModified: 2026-11-29
---

# 上游已轉調的 MusicXML 不可再由前端重複轉調

## 症狀

創作平台回傳的樂譜在報告預覽、備援渲染或「下載 MusicXML」時音高偏高。
例如 Bb 大調的低音 D4 會被前端再移高 10 個半音成 C5，下載檔也因此不正確。

## 真正原因

Rails 的 `/api/v2/music` 與 `/api/v1/dualmusic` 已依 `keyCenter` 轉好音符，
並寫入目標 `<key><fifths>`。兩個報告編輯器仍以相同參數呼叫前端
`transposeMusicXML`，原邏輯只看目標調性並再次移動每個音符。Bb 大調與 G
小調偏移都是 10 個半音，所以重複套用特別明顯。

## 處理

在共用轉調 helper 中先比對所有 `<key>` 的 fifths 與目標調號；一致時不動
音符，只正規化 mode。只有來源調號明確為 C 大調／A 小調參考（fifths 0）時
才做非零偏移，未知調號保持原樣。轉調時重建音符 accidental：依調號和同小節
先前同聲部、同 staff／音高的變化決定是否需要升、降或還原記號；每小節重設，
tie-stop 延音不另加記號。打擊樂聲部不移動。

兩個編輯器必須呼叫同一份 `musicXmlTranspose.ts` 邏輯，避免預覽與下載路徑
各自判斷是否需要轉調。
