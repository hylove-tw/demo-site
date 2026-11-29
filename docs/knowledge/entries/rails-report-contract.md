---
title: Rails 分析報告使用實際 stage1 與 sentiment 回應格式
keywords: [Rails, sentiment, treasure, perfume, report, stage1, fixture]
dateModified: 2026-11-29
---

# Rails 分析報告使用實際 stage1 與 sentiment 回應格式

## API 回應

`POST /api/v1/analysis/sentiment` 回傳 `sentimentBefore` 與
`sentimentAfter`。兩者各包含 `name`、`sentimentAvg`，以及由 `{name, score}`
項目組成的 `data` 陣列。易 Motion 五個評比測試都使用這個端點；
`/api/v1/analysis/ore` 在 Rails 回傳 404。頂層的 `/api/v1/ore` 是礦物結晶評語，而且不看 `type`，不適用於易 Motion（見 demo-site#30）。

`POST /api/v1/treasure/stage1` 回傳 `te_score`、`ea0`、`ea1`、`me_score`、
`te_comment`、`ea_before_timing_diagram` 與 `ea_after_timing_diagram`。
`te_comment.te1..te4` 是結晶體文字，`te_comment.ea` 是生活建議。

`POST /api/v1/perfume/stage1` 回傳相同的外層欄位；
`te_comment.te1..te4` 各為含 `fragrances` 與 `brands` 陣列的物件，
`te_comment.ea` 是生活建議文字。

時序圖目前是 `{name, data: [{name, score}]}`；報告同時支援舊的純陣列格式，
並只將 `score` 數值傳給圖表。

## 為何不呼叫 stage2

- Treasure stage2（`treasure/stage2_controller.rb`）要的是
  `{stage1:{beforeBrainData,afterBrainData}, stage2:{beforeBrainData,afterBrainData}}`，
  也就是第一階段之外，另外兩次量測（配戴結晶體、結晶體枕頭），再算 `wear_ea`／`pillow_ea`。
- Perfume stage2（`perfume/stage2_controller.rb`）要的是另一組前後測腦波，回傳那組量測的
  `ea0`／`ea1` 與時序圖。
- 舊前端把 stage1 的時序圖當成 stage2 的輸入送出：treasure 回 500，perfume 回 200 但內容全是 null。
- 現有流程只收前測、後測兩個檔案，所以只呼叫 stage1。要做第二階段，得先改成收 4 份腦波（見 demo-site#31、#32）。

## Fixtures

`src/__fixtures__/rails/` 中的 sentiment、treasure stage1 與 perfume stage1
回應是前端契約與測試依據。Rails 回應格式變更時，必須重新擷取並更新這些
fixtures，再調整相應測試與報告處理。
