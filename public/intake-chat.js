/* 来院用の問診票：チャットの形（2026-12-28 から標準。intake.html は ?chat=0 のときだけ読み込まない）

   作り：チャットは「見た目の層」。
   ・答えは、今のフォーム（#intake-form）の欄にそのまま入れる。質問の言葉・選択肢・必須・省く決まりは、フォームから読む。
   ・送信・端末への途中保存・受付の作成（create_self_checkin）・進み具合の記録・ガイドの表示は、intake.html の今の処理を呼ぶ。
   ・チャットだけの答え（どこまで進んだか、「妊娠したかもしれない」の流れ など）は、別のキーで端末に控える。

   今の本番と中身が変わる所は、下の SW で1つずつ入れる・切るを決める。
   localhost では、アドレスに kc_<名前>=1 / 0 を付けると切り替えて試せる（本番のアドレスでは効かない）。 */
(function () {
  "use strict";
  if (window.__kcChatLoaded) return;
  window.__kcChatLoaded = true;
  var P = new URLSearchParams(window.location.search);
  if (P.get("chat") === "0" || P.get("guide") === "1") return;
  var form = document.getElementById("intake-form");
  if (!form) return;

  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
  function sw(name, def) {
    if (!LOCAL) return def;
    var v = P.get("kc_" + name);
    return v === "1" ? true : v === "0" ? false : def;
  }
  var SW = {
    // ── 入れる（2026-12-27 ユーザーが決めた）──
    NATIONALITY_EN_ONLY: sw("nat", true),     // 国籍は、英語で開いた人にだけ聞く
    EN_VISITOR_STAY: sw("stay", true),        // 英語で「旅行・短期滞在」の人は、ホテル名と地域の1欄だけ
    MAYBE_PREGNANT: sw("preg", true),         // 受診理由に「妊娠したかもしれない」と、その先の流れ
    CHECKUP: sw("checkup", true),             // 受診理由に「健康診断・検診で再検査（要精密検査）と言われた」と、その案内（2026-12-28 本番に）
    SPLIT_ADDRESS_BODY: sw("split", true),    // 住所と体のこと（身長・体重・血圧）を別の1枚に
    REFILL_HIDE_SKIPPABLE: sw("refill", true),// 追加処方だけの人には、記入不要の章を出さない
    QUESTION_MARK: sw("qmark", true),         // 質問の文の終わりの「？」（表示だけ。保存する言葉は変えない）
    // ── 切っておく（医師の確認待ち）──
    LIGHT_SKIP: sw("light", false),           // 膀胱炎・内診だけの人の質問を、さらに省く
    EC_NUDGE: sw("nudge", false),             // 妊娠の可能性「はい」の人へ、アフターピルの一言
    // ── 入れる（2026-12-28。サーバーの側の入口＝097_kiosk_intake_prefill を本番に入れた）──
    BOOKING_PREFILL: sw("prefill", true) // 予約した人の名前などを最初から入れる（入口が答えないときは、今までどおり全部聞く）
  };

  var EN = window.PAGE_LANG === "en";
  // 医師のアイコン：元の画像（401×360・138KB）を 200×180 の WebP（約11KB）にして埋め込んだ（2026-12-28）。出せない古い端末は IMG_FALLBACK に切り替える
  var IMG_FALLBACK = "https://www.klcs.jp/wp-content/uploads/2026/11/column-doctor-guide.png";
  var IMG = "data:image/webp;base64,UklGRvYrAABXRUJQVlA4WAoAAAAwAAAAxwAAswAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZBTFBIQw0AAAHwh237Grfx/73kmZE0pqAhzMy4oTIzhnZTTMrMzIyHy8xtaLcpN0mZmZkZ7AEH3MTO3PdLu+/3aAQv6TVv+CsiJkD8P8DOY3fad/dpPVLlWtWInQ4+8ZQj55/8VIZSSrnx63+duU1Xo9zqd/gTf0K6EyUpZeaxA3oY5VPN3ivXSYIESBIeSUrZumSbqvLI2uddSQAsXYolJV/cpaoMmvpoB+Hqg94lX9jGKnMaz/qVKOmNvuXGmwYZZUzlnA8kgqF/gG9tb5Ut45cXJF0B0CPAIAFuOLe+PLHmfy5ZEqCKcG7qX470a9ogqbx8fnJF2TF6iWQU5bMTK8oLY+azkn6hBuULkyvKilnPS5ZGEQJCAODqsUYZMeVJSS9g8N6AIlLe1Ld8GL1EMoolwCt6lAvdL3UY8Xl2eWAetZFKI4hvN0+UA8be31NpAIQvuXhQOdC7iVCKAHwApDyoSn/JIwugmkAQIEmQ/GSyob2ZLyI0IDi4FMuTu+iu9kwJIBwAKCoJVzevaN6iQnO7fo1QADd4IUgGwfPr9FZzmgRdEAxB0lfAQGazCq1t9xHAYgRVrAbpHFGrs/QJsgjFIRCgkm+M0pix9y8AidBUdf6R1lfPqyRYgq4yAKjDh/prK7n/ehQRAONw/ZYVuhr/CEDXmHAWVWvKPIxgpAES8CIfHqip6S9SVQQAuBR7Yft2SS1ZRzjKBB6Ac1JnLU1ayegCRfTHD0bryDyEUEX6QwmSALxA7mVpaOg96vgE6N0Liq5t1E/F/LZCJOCLHkgCP080tFN9PDsiwoABFMl9be2MW/Htm4yjW3rqpmJey8efkoRywaPkn5MNzVQd+9mKDsQMi+T8tGaG3vPoSbKoWBUpAwMJkAQKGzbd1Usz2356/zEeoIhHwI9HFL748acJhlYSf/+16fzoMARkHs3uZmrFOuTdRTcRJF2gWojYdNjnx9RqperoFbMeBEC4MqqAH0Buv+rePlqpO/uuKc+iNCMKV2+E3PH690Zppf/VN818AyABMMqgC0oAcseDvtssoZPhN1y4zWdgbJZA0bCPd7d0Mub643f6sQRioCQAZ3v7xXmVOhlx8cK986UQGyTbN694fL9qnQw8cf/9UIKEUiCJEJonG8sOrtVJ/YKFB0ugFFQKF/h4lFiyf41OKnc+9jBPjEkAjw4Uy2dX6iS54wVHyQLgFpuAvKGHeHoPWydiynHHFNoLQOwcXVv3xpZJrVRvt7zltzhaULlg1Uih12mrP3ghjq5s+NflDZppOOf5eySAQICIAMBrF/+8u6mZutPuOdFxQ1yQwPoNi/sKzdYefeM2HwH0Lt2UBQB/+HJKQjfphbd0PtOhdymlUnD1t3NK6NY84A5jy7cIH1QbAP0C2amGdoy97+ia3Pc3hojwGMiLQ4V+hx+/nTAPzAGBqegPkMd20pC94HIhGi+XKI5IgHhjtKEhY6eL06LL2Wxbx/hwdjeFjmvmnyjs4/jsovvXypjAF+OFnkcfOTF1JD+elxh9v4yFAk/poiljs4v/dkDb2itE4phYAD+caGhKiEEn3P5mYcUgsfPHQNQArhpbIfSdGNDEtZeL2vNk9NjUW+h99DL8fm796ZEDnx4uNG9MW4X2779ExIDsDkndCVF34MMvf432dkQH4Lf7VIqysM8NHXdcWEBUAF7bxxDl4Zilay/ocuS3MioknptplgfbvvX1wULs8I5qcCuW667qa5QDs396eqIQydOd6BD8aLOU/oxFbTeZQogJK6RKG35Z54lgy6Ja7SWOLVwthBDGomao45zRd2mHJ5LOVY26M0/MnFYk7LM2QRHw5SniljY/lMuGGHrrdO6rW7uI7tc4yhxkiavyvsC3Jye0NuSue7u7iT63OYp8u60QF2V8Efxqs5TOpq++TpTuce1GNR4ZI8Rl2QAKm37bwdTYTh9c60FUnpiRKjw0XIgb1/kBWWhvz+5l62v2d1d5EWL392VowPJRQtzRBj8guOr33C6Wtub/cKk3MfKhTQjtiXEisaSDfgHgrcM/+X3zpK5mf3mhD1F9/G8yHOLlqaL/c3RHKZKQR+3/3ZeTEpra+S1fQmz+fFifbSkO+LqETzTPOr159UBDT9Ofusqf6Hb2nzI4AH/uYly/FsHwyYH3rr+oq576NDUFIMT0VQgD/7AXd7gAPgh5wqCXN+5sail1/P3dgxC1R30bFEln4bZvggRd4Q25qbO+/GS4oSMx+5HdAhFi2N1tMij52ovZIgQiL+t+RetJtVqqv+iqgERi82cREKUkPfhF25bdXv1tfIWOjNmLtwtIiJMzQbkXIQBeV7//72d21pFI7n91z4BG3pEPhwD8ACRap6RW/zza0JGo2O2ikUH0uiYvGTZAvwAhj6hZ1HxolZaE6DZlXK3hZ9yjAELzCReAK/um31rVS1NBTl9N5YsIAO0zE9e0TElELDHmhTcOSMTB6IcZIXlI9S6/zU1HrPvNEn89MjR6Y1cwmnDlgz27fXxl14j1fhkgflwYtUEPMKou+Hm48czKXmpVzbns0oXjk17qbpUgue6O+kgNfoAKSx8EQHDz5IpP+6tj9Nt17xXScRx81zQtUcLcGUUsfLZLhMaukFEBSIKQ+9iLvxmsTHLBBinpLgsfHtvoIurvlEVk84WdozJ9lWSwQDDeAbgdXv3ot4OUsZ8qFFCiuPWfe9YKIYwhr0gXbvpg1yhUbXFvVjLCRYC8tMfr7/VVJrF9HvSJ36+fZQljwHKJIrLt0b8p1nmrq76kZNQB8PY5P9xXr4ywl9C/LHx95Xb1NQt/lC5k673jlKkcvXDxr45koFAJRNF9q9oWpBVaGgBJR/71/g0H3tzhRv58tAo1U09b+TsdyTiE6/r2n4cb6hiN/3SCIAlKFEqxtckKJzXsuJXNUjJGiwrygEqhcmr2dzIQ32vvqAyhfuFr7ZJgvAJYf0KtUNvo/R0U4NrbUkHVzP9ISsYw5MmdhOoNLYHBE1suCWjQbQXG9U6mcqm9s0H5/XyXQIbfLxnXeGCWpZqoGPKCVGHT050D6NMkGd+S7x9Yo5gQVWdsUIDNF/rrdLrDyEIBks7b01OKidTWv8rwCk9X+amYnWHsr5ltKyYqhjzjhIYv5/gZfKeMP27c11ZMiE7nrw9t7U0+kgd2AIg95iYmVBOJUY87IbUv9zH4TgKMf/lAN+WEsHb+UIZBvNDDU2JBB/Uo9zDVE0bd5RtlCPxoW0/dznE0wWfrIiBEauZ7EsH9dqqnrT6mLuUWySgIo+6CvAys7U4v5iIZjJQx5FxQEwkhEoNuzjkBFR41PfS7IaB4/rAxIkIYDSd+IWUQ8v2ZpYy9ciQJqAKQlJGRmyWjIoSo3uuVgkP44R9nlrIPk2pF3DkkHSEhzPHX/ykBH3/dXarv9S7UAxd3jZQQRuPJ30kfhUfNEtt+Q43ip94RE8Loduyf8MS3p7iZB8nwECeckoiaEObuHfCUu7W/S915CsQp5L5W9MTAR70R3x5aNO116OWUqhioXuR4o/x8XyFSCwpaIe/vHAOJbTf54MZ7hOh+jtTM6m4xIEa84YevjDa2/x4MH7HyRl0c1F/m+Gm5oOpISc1+Uh8HlQt8dTww+UXo5rvGOEjtKv3wnSZq58dYGPqUL2xcR+3+EAd97pQsA79uiF7XMyUVRZwBH9dHLrldG1SJ+bfqIjf4WZYHK7tFreoAibJALu0SMWP8VygPnBs7Raz2aIdepc7OrIrY8PdYFgDOQXa00nMlPOkaAORuZrT6LgcQBjRBEs6sZKQSm28IBzpZP8yIVOX+EgxTK183ikh3PTekWAaAQLiye8TO8QDNyes7Rcve16F2A4I8sjJaYvi70BADdfY0I1Z7tNRO0P+enoyYMen38OCGmMsOMCImup7jhFYyFuAF8PN6vYh6Ysu/CKgBIHJhyvu7RE40XKUIAFBVRME5rTp6yW3blaGqCA3BzLWiJ3rdLqkoVAk/GDkrGQOpnREa4BKDQFGw+UFGDIgBj4RWjFggENjrDSIOrT0IBWJe3tg5FsTQ5+IBIAkgFJSAFxQ5R1TGQ3qeEwuuABBG8M5OZjyIEa/HBxmNjWMqYqLmCCdGSkKtT3uKmDSm/hA7UGxx97gQXU91FAAQHkqA7lDFOb46Nipm/RkvxQDVdXY1Y0N0P8fxBgSEEABf8IKwADk1ER/Jrf9Ytyafb83lWlvz2Uw2k8llc7nWtfl8Lp/P57PZfD6fb83n8rn8mjX5TEuuNZ/PZ3P51tbW1nw+l81lWpr/bM5ksvl8LpfJZFpaMtlcLpfNtGSy2Vwun8tmM9lcfk0+k2luzra25nK5bC6fy2RasrnsN/1EjBqpyrRtpy3TTqdt0zRNyzQtu9KyTCtt26aVtm3btkzLtCsr05ZppdO2ZVp22rZty7ZMy0wlkynTNC3bTlumZZqmZVlmKpVKmaZlp23TMk3LTlumZZp2ZdqyLNO0rVQqmTJTKSNOXA3DEEIY7sKrYQjPRrEoNgxDCEMIwxBCGF6Fu2EYwt0QQgijtFAaAFZQOCC8HAAA8GcAnQEqyAC0AD4xFolDIiEhFBo2ACADBLK3bq941Wgj3mcd/uPPg5R7yOp9qPOP5889vot/sXqAf2zoU+YD9sPVx/3nqz/tXqAfzD/L9Zf6AH8l/2Xp2+yT/av/B6OPUAf//iTP5l+KX60/KvwN+/fjt+7fr75BfZv7j+1Pr9fI/kj628VX3a/Lf2b92/Zb/f+GfyR/wPUI/If6H/ofy/4Qe2P7AewF7PfWP9l/ivGd/wfQz7GewB/Pf6P/uvXv/i+FP5j/xfcD/nv9m/6v9992v+g/8n+d/MX2v/o/+O/7n+X/JD7B/5l/V/95/f/87/7/8r///qr/9vuG/cf2P/1w/6x7G7Q/lw1m/Gd05WqK+spKi7C3IsOLFmKHigAniGTqsmk/D/PV4kUgL9PiSdHNn2FspuBvfc2ZmLWCF/ozrLT+5V6xlRY/UnAdWvF5A2X+PPj3stVXUfPkB738KBSIDg28b8dnn5rc//uLMqwi5Mr6WShSAy9QU/EWjffWl0YMmUO0bbuBh52mUF7oSMgBY97NG27c4DlSGLG0FNusFlKYVJL+6rAbEMa5cFdiBxT9dzQv46JUFPvj7Wqq8DWjdkCnkpLNolr/GIwl9fNcgzIkEM2xB3Ony7+THymmYH7mzRMNKuD/U8aTzO/3eunuJIxxKPCh3d8tmk31uy79mBfMN+1Jvvtn810Diia3m9AuWIZU6epwxJ+05TohpPdugx8sCUDcqk/L2TgErbs/tOLk4jiuffQU8+R23vLSbKFPLQYGgab/dgruLyqLYA4sv9u50AvHKX0k7tkgYz6SUg0V70v1PC6Uhbky2FhMfSGDXygTUqlPSXqCTVkazvtzlPhf85n5e2UB9G4rQYt4NPx3BUAZaC1lqzXQVIVJ12+msraveeAy9uYqP7QaE4vRf+Mrvxzp5VgB5FPoGP3k/sS4qcBjsm7CNrvUKRuBfKTV/LEdZAEcDa7XJK8DrX78A3Doz6FF2B7AcGXRg2Hbx7CDqETIujktryNYYVHu7bsrCm4JHQgCUqYiD8Fjr8Ssq8OccXat4pcqTSLWED9aRvPkKmmhzO+Tu/fjxG5Lbisa4+0cPVlOWYJzhXyHicWxFhRb0IAAAP7+7qo4OOOtd3fSyvI73J2QQ2AJ1yh+ncy9a1cr+j9fp3MgZlq1IW4LHgwfII4U5eklhCMDHP/3XFcIUAitii/EFaFcfBde1fLDWsnxzZHl3ebuygWugFCBENBRGu8D3/jLOi3rfSd+X3+CVHBhQugPKKw4cgLchQ1bfhYvqaCPmRGy0huv2hSTMw8GwzORBRNefPO4yjGolYyNU4NMawgGH/gkla7s5b9f5w9++U+a+0rEspq837JMQ1T1XH9k8pIaJTLa2tQqbF8xcxexkjXzgedUFDBxupXt7fPMLl2UTvN4H7o7Xt29GV6E4D+ARmgHS9itx92YnH4dOGcAbKmxtvDTRoywIkXc95ozmGyz75lfSEYFUadrcP3NE0fy9ncK0A34bq0XezJLtEL41XXBOAnBi+5vI8uo+HO1agKgHKUwjTOVz5hlOYeNM6y2saxcL8vTywv5SEpehwLWdHhUWGMtdLdhmRJ/gBpVEU/5wXdm9zNsckhwG2ex7qwp9qMxP2jx0YOschQfMumth+appQXvf+pSbaMJjcHCS4cjFf+kUpi9i1cRZ38Qe2Xo5604ddOA9MVk9Disn1N7m5zsULvHkqt7MnhPAvHRPC93zmGo0aCslz8PxTq3sOGDdJOC0jtNIv9AZsKKllV0SLSf8miGOoGlaeCwI9PeuzjClRzB4Lg2h+4SEUBYidx7YuORm6IYqAThNL+lmue320Qeg8xJwT22GY0i8khQut0vN9utQqDxGo+5LyI61PfzqEJAXCqJnp+vH5FT8V9E5i3oRcSeYwIwxfmEN2dqWOdUTVYaHpdbOjz6DglC01Y5p6soc4mkbYxfMDJiuiXa5xTpYSF3pTItui4rozFIlqDcZfYMyaE0THjAXIbI70C50i2fqy4btAHynA5R7YP7vK8A4xlQJIRwJ0928k6k2DYJgBfc8JTeSuiQP9XUFVEtmeXCjer1BvRK282i46YyxZAEWUtjheHxwbyXN6n2MQ76NkbtSvLlcunEqJ0GsklI00AL3JROMtaB59le7qk0GFJpoHW8B13ZYxSTwlPGPqpW3NJ83oGiSi1LlxlcKu4ctWVnBxrBYRT/FVwfR4DT8GN/98BpYJq/F65j+dK/DKM3i0KwjyTy7XGvZipc52/ibbMEs5ucnONJobCJ9/eYMZtJtnD2SN5WZqxdZ6MAUdj0RSmWn9iMeu1CubeaXy1nrOWpQLwOJSiqY0YzbrCA7ePMj6crJQbJ6k8NbirtqOfmV2B0rmRo8HSNVt4OQ7lt1jflT4J2JGKjlC+Yvm45JW4LzcHEj1arR/ONyOkweATHeWbP7F6cFbdlu5dRXGNxSa89s7f44juW091O+JA1trfBAUGA6YkaA+75XNKzTF1Q6hOQEBneY12q/aOXm6kGAlHNPCA64DV4zSu+9eBgCppihadoXJ2kE4XSBfAc/fUAoX085skqh8nkG04pjwmQjVvuzYvE8KNzq19B5tXNaNHxuUHkRB4wH06sKWlyBuXO3Yb2a56nk9PGqXtsZW/JBw7bmYRnJJcEBhBQWZKLj7V6Nbm+hYf9n9sS1cVAiVRgfGhJLdjEACTsTTCOBW+UbU/0j0cwrxyMLRBQv8MUMWIaLmnJTDtzQ78TzNJRYUPp3cfzCLBEWPbTiYWjO/zPFcNBPR1M352WqEL006MeUz+isNmKwSg9vThFrY2xBt6YGPEK0FQLuQa57t9VXy+36FwPvoXp8T/6r3oVMqW0wj9I82Tq88Pzg/duDZpOW/UPOStp4zglvtCj+G6a+e2c+67cOUoogAuoT1a2xKy7ItTp9dRy3lh8YSGOUNEf+bv6mQuwD/6YCEdTw7vX/8RlgoaD/k1iAgYYZveC1PDV+17o+SAsuCedEwclA3zoYMVl9kLBZYduRfR/wagi2SozPRbeDs1y5OjfrOGvhrGyz+mConhvaZ9nYMT9y+tQn4/h1IIxehBSAhbYQpk9G6326UXGQibgP2H5HCZ96K+CE41KBfyYb1xkx9UYHXpTFhJK0WUae9XnFMrMDt0q7SYTjOKrm2gvu8/dRf2xh0vX47nsS/7Meszra+q6A+4kRkqgor7L+m+wT7g3XnwPqHosfI31imL0W9Nb/jg4BXMiyDVMcze9iCl25cVliuLei/W2NXKEgGf8Ta/upRdRGefb1mokJujf0qxKf9Pr9iGwTG+sR8a2akOEAzqnVUVltGIHWP02xe1GnrBQa7wg2YH5OiAHTk0+BWDe9YHFVy3aG4oW3TQYICLnJhCb+Jp8OkF5Mgca+xWYwEtInLhXChH2/vNv6NFYFiALQe6BKQTO7DvyC60nr+4dLqXnj41gotXICiIrdnDSEv92E4PJa0xndP4MeXd69WHaS/TXmPA6cyMUYaxHQ/gZSsJyspT8K7coPghlvcGzX95gxPHZjWdkFAqcxdsWXlbJWlGYl10wy5/0a757Y9SP1GmjBfhjbUmLpiCvUWakmjWLM097ssTZ9yv/1ho+D6iDsl0pAO3o9d0Xe/lP7dF1wiHqHy6+/01RAFFIVKNcz1yBQPAdBKR4V6y5Ae0/E0H3tPQMlzelcDNZQJDM96K5S9QiqT6PlGeoFG8aDrE0DMZX4b1bhK/rfrd30GyohDV/tx6k8ECO5/3GK8KnYiuca1by87IedISVUlkOUtc7vS7rbpDYGSPq90m219a3lDGokqYprUkPaJVqvMjU07JGLl1XmgOs0M5+4IxzasW/oFaJf+4QzeMz9UjOl8eX7yfHLwIR6dRydsO9WILrDuKWjrG4nsXIBF1Z7BezDXHwodQH/zl9YSJDieMHDZ0oMfiOqooVdzrIw3l1dGAdbQHk8maiKzFxSKHgD6G43nAgTojFE5Twz1twGY/+9D5ZQulH3vnJgbgSXrpfUZsX2P19ze8hCAPVHenKpKsviF8P9tG7rxiamtD8L36+EnIgsMtHwWjmgInazznhsiDG35Q5yWgL1HJiqycPGO3ICvtJYAXtD+jQvZw8UMp2nzCwsIS/IBVXAkTOks2gZLRIlWCF1kjRTE0WXO3/XK3N7FZSo4kdws0eh2iz7KFDh1IQxUF0TxC0z6Tu6AiZ7bw9Br/jSNWyh+3ojd9zUkdd92xK/3MkAADwifKd8J0/ppkoyKs0fKaT+D073nn2nga+jKbma0Kub963bFMk/nkI7zeCfda2phphj/okO7V71vutiZK6L7py0IOAHM37DL8Xw77lDgyek9KrxeOnyobezZgGL32PZEpZo39gF/431bYEv41f8GYtaAemz/5BWK0vVMpdQ72T3yX0kS7Y87kz1QKp0LssinUJbPN0sQH0pC2GQKnBLcEgZKn8B1srzkAXwW+h5gptSdUDbyQjimHeVc1e+y7nnPLOT/B+CpjgHCr0JKDsFB8tHwpYsTNov6W0qOYs7ZJ2xEUhfJ7HuzB4B1+C6pKCE4oa97bRK3qBDikmfWpog5yEK/Z8fqV0cI4h7aYJ5A9fxUn9mds8d8qS9tOpOBO22bjsXCGskx1ew36IXdvra963ofBgzia2Gen16hc0o7RBrWKG4+hN8qOGM/8SnwJK9pUBWdpRWVkQiZ16FJgQN7vqhYhp8OW3L3SiL91OHbk4Pi9Z4z4q2Dt99V/60Tvp74Tw3wtw9ZXrWrCRQxJeHqJPdUm6C9QjbzFxOW5/a2HGeQNmHfoeSi7N1D8F19qoV2iP/wMJvjuKUeu5FSDPttem2Nqv2MeHLleDZs8Sn+IcCHOVilGfxyp50ImPygerYavjI2Ln4B5smPvq5OKS5XmZSQjOMr7xg9whUjJ86JMeqYZWqrRBBBrltD6Wb3QiGhjdnp/5MzUGeRq6P5Azrebd96pz2N86uh4Cgq9fVjp8usodeUiqH0C8gfUaZn7Es+mJSTjHzEuNVhoH+VcvVMbXKV0Zkadmodi7YBhpWlvdOerPQr71nN51imBRrGojUtXZoyTR/dU5FZ4xTYfPlraq7J4JMVV3y73f0lbe1i12no3UKgrm1adh3WQtvVGJVcrxUSfPI55VNtNdrtz1rP+ZSXp1zlgIuCJ1J/Nkq0BHtE27NW63iuPlidz+hJ83vcDZRLQKjktAqvq1V3vPAOrrA80ou4jgnrzbIP47aSIrBvwd8+4ieAa2SgnmeJFDN05bT2eM1U/3jZlsk3VkilcC3Mdm/bj2IVzAvaBTw7OP4NPLBxuIK/8xlg1ZndNDIgElBhRZUvw7VA2tY28YQ2rRBxzBrT6L3sGBWk+hv8FMTXnd585m6sJMjaNMyjzqMhIe1JXAJ7KdOVq3i4iRWf8Gsf74gOJmZrFTwtx0uKeeVAoccq3Igog2/KbPjO4gLWDy/VpmEWMt9hGehC33xO1Dgq1Ac8F8HdmGaOi69zlQZTemlfhBKgAzSfnzu42WGqkbonrdpIUjPWigfp2OPrGxUK73pyk5nenRYIPEzkdb6XfKBmSPatQYC8fjBhlOvl6CmcmdsF5iVovxHJqBhZFuPEilp7kaBCC8YClT0epzE/i4lUGJ2u79iZkCIl6fwKUVfp27lFCpiV8hSyhmfsPqT/EnboVG/1tDRs+4KQ8AQLYScyb9tqDuZueaZ7u345+9fzfEm7P6RtcabVnaEdb/WYlPOPh468a/0gNcvPnyIHJH1Lvd/QSyMJHWD6BqMoeQuHF3Fz4BIOx9TtSOhbna/5KxDPLDcvNf6SGLsq1vIE2QrY5r0fqHYGzBrmrMYCoLwaSuYJIEPBkphiz+1y2wey7scSETV3fnwACY/GKyoQz94zhcBIHsvH1QlmdGwxJeeIGN3Qy5jAqEAIfGbuYZLaBU9+gz+G6dF4g7+CAzbp3cnod1h72vzj5Jj9lmcAw70bss+7X+RlyCil9V9AojlCO8tiHK0T+BXqetgmoTVNq8d8izBf4WMGTdeU1IEU4Me60bSV24aGZlKx2gmEgW7NoDGC6lAIbTM5TKhTTF3dW3251Qw4Ud68Id50CnrsafsDmJNLqEq69CqisfTrjar2XYBcqZMC6fKTVdkXEHW6bAS56uq3IB5F4ZVSQPMiuVthNGCF3mJvHVkGreMotKk2mutS+ibcTrFaaS0hoJYXGuxTbY4zmnhnRDEcKwCaOMkYL2KTDxDJ1KDW20iFG45Bfo0Om6T/NBaL38GUrJoNeXCBWtSNrzDMWR3w84+qA6mwANSMv+XJ8PsjUeKROkkvoYsNju44GUjaRsRrHfu9fPvqb7Xwv0bJlgOH4bOFy+XNX8F7p0e0dW7OtGvCMtWgSWn5tU7X7CtxhtwBhPQZ56Zl3XOWQj3w9nPMIDqG1eKm/bKcg40MHl73D/Bd9txFQYt5aym3gAuuFxhXVnGz+84gG5+vJ/7KcWUpSxaxNvvLOi2KfgUiMIpZeEwKJe2+oFG6sJFyOiTtE2k7F4LynaBiukxMljcuEejMg6NBzIW8Kv4XZFgM5n9EbzEGWVLAlYUU4Y2aHbM2cJ2u0tE8GL4PPUt5Y5a/qN1VVbdzMEiQxxgcXgmIOZ6uBbnv6U3j8IyNxF4njH5tZ8tEryhlmvqIDWGN4nPPt7SPyd8BGGNiWTHcK792rqOs7ZHMBI5eo06rmbj5xkAY8Q6tplpjchlZucbsW8DEvyOzS4hzy/J/EetgYLFfK/ybOtU8AcQaTX7hqFsK6JAWd2SondAMWGeoeiu0BJZQwiLP3sp9nE2IHtSwm2VUG/EWNKXZF0kbSTqU53ftNjupFNkAgmJim1lZX7LWxCRtOLEdah5hu0hOyJn3FG2AkFTCJeLK+wQpSEsQiNbVuTyKiruvH6g2DTsNc8sUXyFyzjkZ94PWR9m++1TdPD+bxePW8ClqHiJdCy1/MkmLZ3bc9Z+OSNiAp11ocSw2Gpti2x1BnlVAojtmY4kGp8TikaBVsisfSVtw9W4xsRNJiliU3CUt0E3t1O1wA5LIOu93oT3fMPTbPTpRCwmBOPT/ofz4wAjLIJpHa+//Gb0BpXefWxuWs/YnxHCcgdZdjj7m8Us/ld7SB5U4cl99d2by5IFnhdFkfZDNhLsBjR+3Znd+kvVCRXNNHZRpK04wNAV/Ov9aW85y86rnjU7JyElRdNZ6xSleuK+3MHah9UC4EGDK2ej+PaSAu0FcCVN2Aa34whKW9xoFkp8194JZFUzTt5KWDayu/8NeF6aDq2nf9Vz1dE6VF9Bw8Py0aCSk7G51QRAqgrdYNokaaVBELyhCGiF1ZdzgF63dxI11Rt/r9UPQ/aMv3Ccx6WsM1OdpiHv7/u1gxHHmaV1ZTrVrlvXKgDYvOguDo7oxr1U4cqz/nK6vzrIz8+HvVxlbjIKCbVaScY/kvZXwrH4/hivWXGHbt7/9mSSlDxqWeSMFZ0dj0KJzdYX4igCntLYyHMAJWE44cH+lRb9a84KL65NdAsZTVomWaOHZ91MjCVhC8DgeNCk+rKKQTzkD0r2poD10sD2jZQHvgq1ORR9JI0l8zdDkmmDdVip5uY4PxKk7dEkpPvwSdnhNfztlQV6qyK50crilge35s7pUzGZq7rdKlXDHWoJkHI4gqdH4g9aWWXOQ6Zs2ER4e9a8e3k8hjmMW7mBkLpGobxJMGUuJt13vW0JqevzP5Uw17xb91kQIo4xPjvNdmszww/Zt/Owsuysy7pAJsTivsJvh/sN/93Klxe2iB15Jmuv9lyfH9DIfVMPdQnvJIpO9LkhVANZYo2n7gYYHPq9NCddyeYN5Rk1Vq+i6UNh5VC3Q3bz5p9GZiD0Ny2nBAVRCyxsRGBwyOViMiZnG5fcjGJJClEgg9mbqAkXYIpWjU6TKyR6z9/Ujyj1IdGsFCJ74xFgeOsEQIZyqSAL0RRb8ZQNGvxvHotnIlSNh3pP+1APeyKAAaCgsliJXR4q+IR+9sFAruWO0/bL4yI+6wIyDwO8DBtW/DtICrhap3GP39uOjAJZl/9ZC7Ml+QLYilGtiDnja/C+jvN6BuL/enwG7JxCK9hoffm6O7seCKVGTA2i6iHGoPq97SVvWYXQ6kSKSdKx48ob1PX/mLannVYgcHl0l4kY+V/Db1NHIwo/llV8ZQFXORKKuk6/RQWGzF4fwxPESHP9uVDc7wvQAxVPqgOAIiGm1Kva6v06/Vv8oCvOzeg1bjIJWKreVIHsFhbRFUUKkps/KVwFuBDIi+ERONsZwFBhPLugLAH/jU9lAmCXljf7erDNZXgwutLa6vZPAHYWNvAMCEIj2JYxm0B3bS5j0+J7nQRAPG18cmVY8JRuK3tH98bLoB+Qk3q+q/Ja3pMOrAZaWVljLXPlgi8rNu7jwdaYLdn7NBy6gAUYkCUGe5JrR+7rmnk1peI4nlBfYRKj4nYAhzTyZdSyYqa9whryVkZE30d/E1gsZfXRhTrnuJ1zJSR56dn1R3Ko/s0vqozwgUhZQ6xFyuoxvwf0xI/rBzxruLtBFqJgMEJcdRmBZVKvQNg7qIhV+7+o4EkAZ8KlJ8aaioDz/lGkVdc/nwL28ce6U30RFEGFzbTWuq1zL/p/papAy+5MUr3aA/HOFmQx0xmZK4HsWyDZB4r4goQnsgu5idfldURrVlSY4lP8rDJVa2lzL3FwcUoczgA/ZUTYB8qXxydg5zrOS0ODw+AG9SWBNLMGnHUaUyzVaUUWfMwarLFvB4TdUwrkXIwLAFq1Cu4Z3czF981sG1xkpagW5isTAx3ycp2VZHg7ulRci16yJl3xH2RryoXd5iXZOghkslkusaUq4SlDJi6EuhSAL0z3K/ZI8p1xZtY9IntlwMcroOlqOge/ikHjCRXgrs1zqLLsMukiS7P8TXM/M4rb8GNi8+FnMnpkxsO+AY5MugnoORhgcLJ/A32iHDxIl4Wp1wW/5Huu27Fnjerk1N7dHY5Y40FNgRmJ1bR+adTT8sSRCPTiMUPLoLCNg124hb0VFzQsmdh4NwX993h4E2DiFM3or3OvT+c7ntk4s2ldHPZXkctLSdEdoV7xqA+FRwN0SesDTH+9WHJGQmE89lSKuYMOgBEC2v06AfMde5HxfdtuplZbdAwpwkWylb3bOwKYdHniSu5Lbu8U7l7RIymP5ZiGqQ78TW62jpdK2+vH2ciElf2EbQ0kIMpeRTsH17NK3Nujlfn+X4ldG8PuPMkM0W1zmY1qIcjIRg7cZDn7LAUEAAZrlEAxOUDtcKA5E4mmI1/3QBUqsrHb43rGW0wgSko4Z348jL8gtDLeZDJrkQ9eoV9h6/Q3BC8msVbIRXdTfBu9FxqhsPb//u0FlgPFwauKxBTz8o44V2f3brFjdQOUWw8kHe7VyJjhM7gSykFtQAfsO9MDWAALRRC/FlsVXhpUAuDPi5qBaoVR7oTofsYQZHVekPqKHFIKdUVpWaROeWJnw3clKAiZH7M/eq8Js5WV82wTY/N0NM42agCLCas6zhPKX3s0Onbc53J+MTKURZofhbW+9XenK5bsNjDI75XOnVhVehjTB/5VOGOpavIsogQK0uEMZsVSLJXZFEetMwsy8+mRghryV30h8ngfjv+eSX+AQxIaSGbGbVl4tA/7iSwpnyzST3UZWe+Sry2HxWSpEu4AuhQxCOfWl5hKaKhlrTmy2laTXuUksU1Iycjh4r79QmeQEPmh0UfyJVhmjOdnft/mZoyfSNK2bdo1AyCZos1muuiXLpm6gf/RbJNxnL+Jlg8P6+fYEYZ7sACeSBinHAAAAAA";
  var MY_BOOKINGS_URL = "https://booking.klcs.jp/my";
  var EC = "Morning-after pill / Plan B";
  var MP = "Possibly pregnant";
  var CK = "Told to have further tests after a health check-up";
  var CK_JA = "健康診断・検診で再検査（要精密検査）と言われた";
  var REFILL = "Refill of a medication prescribed here before";
  var AS_BOOKED = "As booked ／ ご予約のときの内容";
  var KC = (window.KC_CHAT = { active: true, dobFromBooking: false, sw: SW });

  function L(ja, en) { return EN ? en : ja; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fire(el, type) { el.dispatchEvent(new Event(type, { bubbles: true })); }
  function setVal(el, v) { if (el && el.value !== v) { el.value = v; fire(el, "input"); } }
  function qm(s) { return SW.QUESTION_MARK && !EN && /か$/.test(s) ? s + "？" : s; }
  // 「英語<span class=ja>日本語</span>」の組から、いま表示している言葉のほうを取り出す（言語の入れ替えは intake.html が済ませている）
  function ptext(el) {
    if (!el) return "";
    var s = "";
    [].forEach.call(el.childNodes, function (n) {
      if (n.nodeType === 3) s += n.textContent;
      else if (n.nodeType === 1 && !/^(INPUT|SELECT|TEXTAREA|SVG)$/i.test(n.tagName) &&
               !n.classList.contains("ja") && !n.classList.contains("skip-tag")) s += n.textContent;
    });
    return s.replace(/\s+/g, " ").trim();
  }

  /* ---------- チャットだけの答え（端末に控える） ---------- */
  var STORE = "klcs_visit_intake_chat";
  var CTX = (window.BOOKING_ID || "") + "|" + (window.SELF_CHECKIN ? "self" : P.get("checkin") || "");
  var DRAFT = "klcs_visit_intake_draft";
  // touched：この入口で、前に何か入力したか（「前回の続きから」の帯を出すかどうかに使う）
  var a = {}, touched = false, storeOk = false, hadDraft = false;
  try {
    var saved = JSON.parse(localStorage.getItem(STORE) || "null");
    if (saved && saved.ctx === CTX && Date.now() - (saved.ts || 0) < 3 * 24 * 3600 * 1000 && saved.a) { a = saved.a; touched = !!saved.touched; storeOk = true; }
    hadDraft = !!localStorage.getItem(DRAFT);
  } catch (e) { /* no-op */ }
  function save() { try { localStorage.setItem(STORE, JSON.stringify({ ctx: CTX, ts: Date.now(), a: a, touched: touched })); } catch (e) { /* no-op */ } }
  // フォームの途中保存（intake.html）は、誰の答えかを区別しない。チャットの控えがこの入口（この予約・この受付）のものでないときは、
  // 前の人の答えなので使わない。フォームにはもう入れてあるので、控えを消して開き直す（続けて2回はしない）
  if (hadDraft && !storeOk) {
    var lastReset = 0;
    try { lastReset = +sessionStorage.getItem("kc_draft_reset") || 0; sessionStorage.setItem("kc_draft_reset", String(Date.now())); } catch (e) { /* no-op */ }
    try { localStorage.removeItem(DRAFT); localStorage.removeItem(STORE); } catch (e) { /* no-op */ }
    if (Date.now() - lastReset > 10000) { window.location.reload(); return; }
  }
  // この入口の控えを、開いた時点で作っておく（最初の1枚を書いている途中で読み込み直しても、自分の答えだと分かるように）
  save();
  function touch() { if (!touched) { touched = true; save(); } }
  function clearStore() { try { localStorage.removeItem(STORE); } catch (e) { /* no-op */ } }

  /* ---------- 受診理由に「妊娠したかもしれない」を足す ---------- */
  var reasonBox = function (v) { return form.querySelector('input[name="reason"][value="' + v + '"]'); };
  if (SW.MAYBE_PREGNANT && reasonBox(EC) && !reasonBox(MP)) {
    var mpLabel = document.createElement("label");
    mpLabel.className = "choice";
    mpLabel.innerHTML = '<input type="checkbox" name="reason" value="' + MP + '" /> ' +
      (EN ? 'Possibly pregnant<span class="ja">妊娠したかもしれない</span>' : '妊娠したかもしれない<span class="ja">Possibly pregnant</span>');
    var ecCell = reasonBox(EC).closest(".reason-cell") || reasonBox(EC).closest("label");
    ecCell.parentNode.insertBefore(mpLabel, ecCell.nextSibling);
    if (window.JA_ANSWERS) window.JA_ANSWERS[MP] = "妊娠したかもしれない";
  }
  /* ---------- 受診理由に「健康診断・検診で再検査（要精密検査）と言われた」を足す（「その他」の前） ---------- */
  if (SW.CHECKUP && reasonBox("Other") && !reasonBox(CK)) {
    var ckLabel = document.createElement("label");
    ckLabel.className = "choice";
    ckLabel.innerHTML = '<input type="checkbox" name="reason" value="' + CK + '" /> ' +
      (EN ? CK + '<span class="ja">' + CK_JA + "</span>" : CK_JA + '<span class="ja">' + CK + "</span>");
    var otherCell = reasonBox("Other").closest(".reason-cell") || reasonBox("Other").closest("label");
    otherCell.parentNode.insertBefore(ckLabel, otherCell);
    if (window.JA_ANSWERS) window.JA_ANSWERS[CK] = CK_JA;
  }
  function reasonBoxes() { return [].slice.call(form.querySelectorAll('input[name="reason"]')); }
  function allReasons() { return (a.reason || []).concat(a.reason_more || []); }
  function has(v) { return allReasons().indexOf(v) !== -1; }
  function wantsEc() { return has(EC) || a.ec_want === "yes" || a.ec_add === "yes"; }

  /* ---------- 予約のときの内容（get_booking_intake_prefill。伏せた値だけが来る） ---------- */
  var PRE = null;
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function preMask(k) {
    if (!PRE) return "";
    if (k === "dob") return PRE.dob_month ? L("＊＊＊＊年" + PRE.dob_month + "月" + PRE.dob_day + "日", PRE.dob_day + " " + MONTHS[PRE.dob_month - 1] + " ****") : "";
    if (k === "phone") return PRE.phone_tail ? (PRE.phone_head || "") + L("-＊＊＊＊-", "-****-") + PRE.phone_tail : "";
    if (k === "email") return PRE.email_domain ? (PRE.email_head || "") + L("＊＊＊＊@", "****@") + PRE.email_domain : "";
    return "";
  }
  // 予約の内容をそのまま使う欄（画面には伏せた値しか来ないので、送信のときにサーバーの側で入れる）
  function kept(k) {
    if (!PRE || !a.pre_ok) return false;
    if (k === "dob") return !!PRE.dob_month && !$("if-dob").value && !$("if-dob-y").value && !$("if-dob-m").value && !$("if-dob-d").value;
    if (k === "phone") return !!PRE.phone_tail && !$("if-phone").value.trim();
    if (k === "email") return !!PRE.email_domain && !$("if-email").value.trim();
    return false;
  }
  function loadPre(cb) {
    if (!SW.BOOKING_PREFILL || !window.BOOKING_ID) return cb();
    var over = false;
    var timer = setTimeout(function () { if (!over) { over = true; cb(); } }, 3000);
    fetch(window.SUPABASE_URL + "/rest/v1/rpc/get_booking_intake_prefill", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: window.SUPABASE_ANON_KEY, Authorization: "Bearer " + window.SUPABASE_ANON_KEY },
      body: JSON.stringify({ p_booking_id: window.BOOKING_ID })
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (over) return;
      over = true; clearTimeout(timer);
      if (d && d.ok && d.name) PRE = d;
      cb();
    }).catch(function () { if (!over) { over = true; clearTimeout(timer); cb(); } });
  }

  /* ---------- フォームの欄を「質問」として読む ---------- */
  function sectionLabel(el) {
    var n = el;
    while (n && n.parentNode !== form) n = n.parentNode;
    while (n && !(n.classList && n.classList.contains("section-label"))) n = n.previousElementSibling;
    return n || null;
  }
  function tItem(id, opt) {
    var el = $(id);
    if (!el || !form.contains(el)) return null;
    var lab = form.querySelector('label[for="' + id + '"]');
    var box = el.closest(".addr-cell") || el.closest(".field") || el.parentNode;
    var hint = box.querySelector(":scope > .hint");
    var it = { ref: "#" + id, kind: "text", el: el, label: lab ? ptext(lab) : el.getAttribute("aria-label") || "", hint: hint ? ptext(hint) : "" };
    var row = el.closest(".unit-row");
    if (row) {
      it.kind = "units";
      it.units = [].map.call(row.querySelectorAll(".unit-cell"), function (c) { return { el: c.querySelector("input"), unit: ptext(c.querySelector(".unit")) }; });
      if (!EN) it.units = it.units.slice(0, 1);
      it.hint = EN ? it.hint : "";
    }
    if (id === "if-postal") it.hint = L("7桁入れると、住所が自動で入ります。", "Enter the 7 digits and we will fill in the address.");
    for (var k in opt || {}) it[k] = opt[k];
    return it;
  }
  var SUBS = {
    cycle: { ids: ["if-cycle-detail"] },
    bleeding: { ids: ["if-bleeding-since"], when: ["Yes"] },
    ever_pregnant: { ids: ["if-preg-times", "if-birth-times"], when: ["Yes"] },
    smoke: { ids: ["if-smoke-count", "if-smoke-years"], when: ["Yes"] },
    in_treatment: { ids: ["if-treatment-detail"], when: ["Yes"] },
    hospitalized: { ids: ["if-hosp-detail"], when: ["Yes"] },
    meds: { ids: ["if-meds-detail"], when: ["Yes"] },
    oc_history: { ids: ["if-oc-detail"], when: ["Yes"] },
    allergy: { ids: ["if-allergy-detail"], when: ["Yes"] }
  };
  var OPT_SUBS = {
    found_us: { "Internet search": "if-found-search", "AI assistant": "if-found-ai", "Other social media": "if-found-sns", "Referred by another clinic": "if-found-clinic", "Other": "if-found-other" }
  };
  function gItem(name) {
    var ins = [].slice.call(form.querySelectorAll('input[name="' + name + '"]'));
    if (!ins.length) return null;
    var box = ins[0].closest(".field");
    var lab = box && box.querySelector(":scope > label");
    var hint = box && box.querySelector(":scope > .hint");
    var it = { ref: "@" + name, kind: ins[0].type === "radio" ? "radio" : "multi", name: name, inputs: ins,
               label: lab ? ptext(lab) : (name === "found_us" ? ptext(sectionLabel(ins[0])) : ""), hint: hint ? ptext(hint) : "",
               options: ins.map(function (i) { return { input: i, val: i.value, text: ptext(i.closest("label")) }; }) };
    var s = SUBS[name];
    it.subs = s ? s.ids.map(function (id) { var x = tItem(id); if (x) x.when = s.when || null; return x; }).filter(Boolean) : [];
    it.optSubs = {};
    for (var v in OPT_SUBS[name] || {}) { var y = tItem(OPT_SUBS[name][v]); if (y) it.optSubs[v] = y; }
    return it;
  }
  function dobItem() {
    var y = $("if-dob-y"), m = $("if-dob-m"), d = $("if-dob-d");
    if (!y || !m || !d) return null;
    var box = y.closest(".field");
    return { ref: "dob", kind: "dob", els: [y, m, d], label: ptext(box.querySelector(":scope > label")),
             units: [L("年", "Year"), L("月", "Month"), L("日", "Day")] };
  }
  function checkItem(id) {
    var el = $(id);
    if (!el || !form.contains(el)) return null;
    return { ref: "#" + id, kind: "check", el: el, label: ptext(el.closest("label")) };
  }
  function stayItem() {
    return { ref: "stay", kind: "vradio", id: "stay", label: "Do you live in Japan?",
             options: [{ val: "resident", text: "Yes, I live in Japan" }, { val: "visitor", text: "No, I'm visiting / staying short-term" }] };
  }

  var LIGHT_EXAM = ["#if-height", "#if-weight", "#if-bp", "@oc_history"];
  var LIGHT = {
    "Bladder infection (cystitis)": ["#if-height", "#if-weight", "#if-bp", "#if-lmp-days", "@cycle", "@oc_history"],
    "Pap smear (cervical cancer screening)": LIGHT_EXAM, "Discharge / itching": LIGHT_EXAM, "STD testing": LIGHT_EXAM
  };
  function lightSkips() {
    if (!SW.LIGHT_SKIP) return [];
    var rs = allReasons().filter(function (v) { return v !== MP && v !== CK; });
    if (!rs.length || wantsEc() || !rs.every(function (v) { return LIGHT[v]; })) return [];
    return LIGHT[rs[0]].filter(function (ref) { return rs.every(function (v) { return LIGHT[v].indexOf(ref) !== -1; }); });
  }
  function ctl(it) { return it.el || (it.inputs && it.inputs[0]) || (it.els && it.els[0]) || null; }
  function hiddenByForm(it) {
    var el = ctl(it);
    if (!el) return false;
    if (el.closest(".oc-hide")) return true; // ピル系の受診理由がない人（intake.html の決まりのまま）
    var lab = sectionLabel(el);
    if (lab && lab.classList.contains("oc-hide")) return true;
    // 追加処方だけの人：intake.html は「記入不要（任意）」にする。チャットでは出さない
    if (SW.REFILL_HIDE_SKIPPABLE && lab && lab.classList.contains("skippable") && allReasons().length === 1) return true;
    return false;
  }
  var GROUPS = {
    about1: { title: ["お名前・ご連絡先", "Your name & contact details"], intro: ["まず、お名前とご連絡先を教えてください。", "First, your name and contact details."] },
    about2: { title: ["ご住所", "Your address"], intro: ["次は、ご住所です。", "Next, your address."] },
    body: { title: ["お体のこと", "Your body"], intro: ["ここからは、お体のことをうかがいます。まず、身長と体重です。", "From here, a few questions about your health. First, your height and weight."], num: true },
    menstruation: { title: ["月経について", "Your period"], intro: ["次は、月経についてです。", "Next, your period."], num: true },
    pregnancy: { title: ["妊娠・性交渉について", "Pregnancy & sexual health"], intro: ["次は、妊娠・性交渉についてです。", "Next, pregnancy and sexual health."], num: true },
    lifestyle: { title: ["生活習慣・症状", "Lifestyle & symptoms"], intro: ["次は、安全にお薬をお出しするための確認です。", "Next, a few checks so we can prescribe safely."], num: true },
    history: { title: ["これまでの病気", "Your medical history"], intro: ["次は、これまでの病気についてです。", "Next, your medical history."], num: true },
    meds: { title: ["お薬・アレルギー", "Medicines & allergies"], intro: ["次は、お薬とアレルギーについてです。", "Next, your medicines and allergies."], num: true },
    found: { title: ["そのほか", "Anything else"], intro: ["最後に、少しだけ教えてください。", "Finally, just a few more questions."], num: true }
  };
  var ORDER = ["about1", "about2", "body", "menstruation", "pregnancy", "lifestyle", "history", "meds", "found"];
  function rawItems(gid) {
    var natHere = EN || !SW.NATIONALITY_EN_ONLY;
    var body = [tItem("if-height"), tItem("if-weight"), tItem("if-bp")];
    switch (gid) {
      case "about1":
        return [tItem("if-name"), tItem("if-kana"), dobItem(), tItem("if-email"), tItem("if-phone"),
                natHere && !EN ? tItem("if-nationality") : null, gItem("checkin_insurance"), checkItem("if-english")];
      case "about2":
        var visitor = EN && SW.EN_VISITOR_STAY && a.stay === "visitor";
        var addr = visitor
          ? [tItem("if-town", { label: "Where are you staying? (hotel name and area)", placeholder: "e.g. ABC Hotel, Shinjuku" })]
          : [tItem("if-postal", { label: L("郵便番号", "Postal code") }), tItem("if-pref"), tItem("if-city"), tItem("if-town"), tItem("if-building")];
        return [natHere && EN ? tItem("if-nationality") : null, EN && SW.EN_VISITOR_STAY ? stayItem() : null]
          .concat(EN && SW.EN_VISITOR_STAY && !a.stay ? [] : addr).concat(SW.SPLIT_ADDRESS_BODY ? [] : body);
      case "body": return SW.SPLIT_ADDRESS_BODY ? body : [];
      case "menstruation": return [tItem("if-lmp"), tItem("if-lmp-days"), gItem("cycle"), gItem("bleeding")];
      case "pregnancy": return [gItem("pregnant"), gItem("breastfeeding"), gItem("ever_pregnant"), gItem("intercourse")];
      case "lifestyle": return [gItem("smoke"), gItem("migraine"), gItem("aches")];
      case "history": return [gItem("in_treatment"), gItem("hospitalized"), gItem("cond"), gItem("miscarriage"), gItem("preeclampsia")];
      case "meds": return [gItem("meds"), gItem("oc_history"), gItem("allergy"), gItem("surgery"), gItem("family_clots"), gItem("family_breast_cancer")];
      case "found": return [gItem("found_us"), tItem("if-notes")];
    }
    return [];
  }
  var PRE_KEY = { "#if-name": "name", "#if-kana": "kana", dob: "dob", "#if-email": "email", "#if-phone": "phone" };
  function items(gid) {
    var skip = lightSkips();
    return rawItems(gid).filter(function (it) {
      if (!it) return false;
      if (hiddenByForm(it) || skip.indexOf(it.ref) !== -1) return false;
      // 予約した人：「合っている」なら、予約のときに聞いてある欄は出さない。「直す」なら、伏せた欄は直すときだけ書く
      var pk = gid === "about1" && PRE && PRE_KEY[it.ref];
      if (pk) {
        var have = pk === "name" ? true : pk === "kana" ? !!PRE.kana : !!preMask(pk);
        if (a.pre_ok === "yes" && have) return false;
        if (a.pre_ok === "no" && have && pk !== "name" && pk !== "kana") { it.keep = true; it.placeholder = preMask(pk); }
      }
      return true;
    });
  }

  /* ---------- 1枚の中の決まり（必須かどうかは、フォームの欄から読む） ---------- */
  function radioVal(it) { var c = it.inputs.filter(function (i) { return i.checked; })[0]; return c ? c.value : ""; }
  function subOn(it, s) { return !s.when || s.when.indexOf(radioVal(it)) !== -1; }
  function itemOk(it) {
    if (it.kind === "text" || it.kind === "units") {
      // 電話番号：数字が足りないときは通さない（日本語は10けた以上。英語は海外の番号もあるので7けた以上）。前は何を書いても通った
      if (it.el.id === "if-phone" && it.el.value.trim() && it.el.value.replace(/[^0-9０-９]/g, "").length < (EN ? 7 : 10)) return false;
      if (it.keep) return !it.el.value.trim() || it.el.checkValidity();
      if (it.el.required && !it.el.value.trim()) return false;
      return !it.el.value || it.el.checkValidity();
    }
    if (it.kind === "dob") {
      var any = it.els.some(function (e) { return e.value; });
      if (it.keep && !any) return true;
      return !!$("if-dob").value;
    }
    if (it.kind === "vradio") return !!a[it.id];
    if (it.kind === "check") return true;
    if (it.kind === "radio") {
      if (it.inputs.some(function (i) { return i.required; }) && !radioVal(it)) return false;
      return it.subs.every(function (s) { return !subOn(it, s) || !s.el.required || !!s.el.value.trim(); });
    }
    if (it.kind === "multi") {
      if (it.name === "found_us") return it.inputs.some(function (i) { return i.checked; });
      return true;
    }
    return true;
  }
  function cardOk(its) { return its.every(itemOk); }
  function secDone(gid, its) {
    var s = a["sec_" + gid];
    return !!s && its.every(function (it) { return s.indexOf(it.ref) !== -1; }) && cardOk(its);
  }
  function itemRows(it) {
    var dash = it.keep ? L("ご予約のときのまま", "As booked") : "—";
    if (it.kind === "text") return [[it.label, it.el.value.trim() || dash]];
    if (it.kind === "units") return [[it.label, it.el.value.trim() ? it.el.value.trim() + " " + it.units[0].unit : "—"]];
    if (it.kind === "dob") { var v = $("if-dob").value; return [[it.label, v ? v.replace(/-/g, "/") : dash]]; }
    if (it.kind === "vradio") { var o = it.options.filter(function (x) { return x.val === a[it.id]; })[0]; return [[it.label, o ? o.text : "—"]]; }
    if (it.kind === "check") return [[it.label, it.el.checked ? L("はい", "Yes") : L("いいえ", "No")]];
    if (it.kind === "radio") {
      var c = it.options.filter(function (x) { return x.input.checked; })[0];
      var rows = [[it.label, c ? c.text : "—"]];
      it.subs.forEach(function (s) { if (subOn(it, s) && s.el.value.trim()) rows.push([s.label, s.el.value.trim()]); });
      return rows;
    }
    var on = it.options.filter(function (x) { return x.input.checked; });
    return [[it.label, on.length ? on.map(function (x) {
      var s = it.optSubs[x.val];
      return x.text + (s && s.el.value.trim() ? "（" + s.el.value.trim() + "）" : "");
    }).join(L("、", ", ")) : "—"]];
  }
  function itemControls(it) {
    if (it.keep) return [];
    if (it.kind === "text" || it.kind === "check") return [it.el];
    if (it.kind === "units") return it.units.map(function (u) { return u.el; });
    if (it.kind === "dob") return it.els;
    if (it.kind === "radio" || it.kind === "multi") {
      var out = it.inputs.slice();
      it.subs.forEach(function (s) { out.push(s.el); });
      for (var k in it.optSubs) out.push(it.optSubs[k].el);
      return out;
    }
    return [];
  }

  /* ---------- チャットの答えを、フォームの欄に入れる ---------- */
  var removedReq = [];
  function existingOptional(el) {
    if (el.closest(".oc-hide")) return true;
    var lab = sectionLabel(el);
    return !!lab && (lab.classList.contains("skippable") || lab.classList.contains("oc-hide"));
  }
  // チャットで聞かない欄は、必須にしない（国籍・旅行の人の住所・予約の内容を使う欄 など）。聞くことになったら元に戻す
  function syncRequired(asked) {
    removedReq = removedReq.filter(function (el) {
      if (asked.indexOf(el) === -1) return true;
      if (!existingOptional(el)) el.setAttribute("required", "");
      return false;
    });
    [].forEach.call(form.querySelectorAll("[required]"), function (el) {
      if (asked.indexOf(el) === -1) { el.removeAttribute("required"); removedReq.push(el); }
    });
  }
  function applyToForm() {
    if (a.reason) {
      var want = allReasons();
      if (wantsEc() && want.indexOf(EC) === -1) want = want.concat([EC]);
      reasonBoxes().forEach(function (b) {
        var w = want.indexOf(b.value) !== -1;
        if (b.checked !== w) { b.checked = w; fire(b, "change"); }
      });
    }
    if (PRE && a.pre_ok) {
      if (a.pre_ok === "yes" || !$("if-name").value.trim()) setVal($("if-name"), PRE.name || "");
      if (PRE.kana && (a.pre_ok === "yes" || !$("if-kana").value.trim())) setVal($("if-kana"), PRE.kana);
    }
    if (EN && SW.EN_VISITOR_STAY && a.stay === "visitor") ["if-postal", "if-pref", "if-city", "if-building"].forEach(function (id) { setVal($(id), ""); });
    KC.dobFromBooking = kept("dob");
  }
  // 「妊娠したかもしれない」の流れの答えと、予約の内容を使う欄の印を、送る行に足す（今の行の形・順番は変えない）
  var WHEN = [["within72", "3日（72時間）以内", "Within the last 3 days (72 hours)"], ["over72", "それより前", "More than 3 days ago"], ["unknown", "わからない・覚えていない", "Not sure"]];
  var origRows = window.buildVisitRows;
  window.buildVisitRows = function (data) {
    var rows = origRows(data);
    [["dob", /^Date of birth/], ["email", /^Email/], ["phone", /^Phone/]].forEach(function (p) {
      if (!kept(p[0])) return;
      rows.forEach(function (r) { if (p[1].test(r.label)) r.value = AS_BOOKED; });
    });
    if (has(MP) && a.preg_when) {
      var extra = [];
      var w = WHEN.filter(function (x) { return x[0] === a.preg_when; })[0];
      extra.push({ label: "When was the intercourse you are worried about? ／ 妊娠が心配な性行為の時期", value: w[2] + " ／ " + w[1] });
      if (a.ec_want) extra.push({ label: "Would you like the morning-after pill? ／ アフターピルの希望", value: a.ec_want === "yes" ? "Yes ／ はい" : "No ／ いいえ" });
      var at = -1;
      rows.forEach(function (r, i) { if (/^Reason for visit/.test(r.label)) at = i; });
      rows.splice.apply(rows, [at + 1, 0].concat(extra));
    }
    return rows;
  };

  /* ---------- 会話の流れ ---------- */
  function lab3(list) { return function (v) { var o = list.filter(function (x) { return x[0] === v; })[0]; return o ? o[EN ? 2 : 1] : ""; }; }
  function reasonText(vals) {
    return vals.map(function (v) { var b = reasonBox(v); return b ? ptext(b.closest("label")) : v; }).join(L("、", ", "));
  }
  var BOOKED = !!window.BOOKING_ID;
  var checkinHtml = "";
  var sent = false, sending = false, sendErr = "";
  // 開いたときに、もう答えが入っていたか（前回の続き）。最初の表示のときに決める
  var resumed = null, resumedAt = 0, askOver = false;
  function plan() {
    var n = [], stop = false, ended = false, steps = 0, stepsDone = 0, asked = [], idx = 0;
    function say(ja, en, kind, html) { if (!stop) n.push({ t: "say", text: L(ja, en), kind: kind || "", html: html || "" }); }
    function ask(id, ja, en, input) {
      steps++;
      // 前の所を「直す」で開いているとき：もう答えてある質問は、済んだ数に入れる（残りが大きく戻って見えないように）
      if (stop) { if (a[id] !== undefined) stepsDone++; return; }
      n.push({ t: "say", text: L(ja, en), kind: "q" });
      if (a[id] === undefined) { n.push({ t: "input", id: id, input: input }); stop = true; return; }
      stepsDone++;
      n.push({ t: "me", id: id, text: input.show(a[id]) });
    }
    function askText(id, elId, ja, en, skipJa, skipEn, long) {
      var el = $(elId);
      asked.push(el);
      ask(id, ja, en, { type: "text", el: el, long: !!long, skip: L(skipJa, skipEn), show: function () { return el.value.trim() || L(skipJa, skipEn); } });
    }
    var groupItems = {};
    ORDER.forEach(function (g) { groupItems[g] = items(g); });
    var total = ORDER.filter(function (g) { return GROUPS[g].num && groupItems[g].length; }).length;
    function card(gid) {
      var its = groupItems[gid], g = GROUPS[gid];
      if (!its.length) return;
      its.forEach(function (it) { asked = asked.concat(itemControls(it)); });
      if (g.num) idx++;
      // 予約した人が「合っていますか？」に答える前は、名前の1枚を数に入れない（「合っている」なら出ないので、最初の数が1つ多く見えていた）
      if (!(gid === "about1" && PRE && a.pre_ok === undefined)) steps++;
      if (stop) { if (secDone(gid, its)) stepsDone++; return; }
      var title = g.title, intro = g.intro;
      if (gid === "about1" && PRE && a.pre_ok === "no") intro = ["直す所だけ、書き直してください。空のままの所は、ご予約のときの内容を使います。", "Please correct only what needs changing. Anything left blank will stay as booked."];
      if (gid === "about1" && PRE && a.pre_ok === "yes") intro = ["ご予約のときに無かった所だけ、教えてください。", "Please fill in what we did not get when you booked."];
      if (gid === "about2" && EN && its[0].ref === "#if-nationality") { title = ["国籍・ご住所", "Nationality & address"]; intro = ["", "Next, your nationality and address."]; }
      if (gid === "about2" && !SW.SPLIT_ADDRESS_BODY) { title = ["ご住所・お体のこと", "Your address & body"]; intro = ["次は、ご住所と、身長・体重です。", "Next, your address, height and weight."]; }
      if (gid === "meds" && its.some(function (it) { return /surgery|family/.test(it.ref); })) {
        title = ["お薬・アレルギー・手術の予定・ご家族のこと", "Medicines, allergies, surgery & family history"];
        intro = ["次は、お薬・アレルギーと、手術の予定、ご家族のことです。", "Next, your medicines, allergies, any planned surgery, and your family history."];
      }
      if (gid === "pregnancy" && (has(MP) || wantsEc())) intro = ["次は、妊娠・性交渉についてです。先ほどのお答えと重なる所もありますが、確認のためお答えください。", "Next, pregnancy and sexual health. Some of this overlaps with what you have told us, but please answer so we can confirm."];
      var node = { gid: gid, title: L(title[0], title[1]), its: its, num: g.num ? idx + " / " + total : "" };
      if (secDone(gid, its)) { stepsDone++; node.t = "done"; n.push(node); return; }
      say(intro[0], intro[1]);
      node.t = "card"; n.push(node); stop = true;
    }

    say(BOOKED ? "こんにちは。ご来院の前に、いくつか教えてください。" : "こんにちは。診察の前に、いくつか教えてください。",
        BOOKED ? "Hello. Please answer a few questions before your visit." : "Hello. Please answer a few questions before your consultation.");
    if (PRE) {
      say("ご予約のときにうかがった内容を、入れてあります。", "We have filled in the details you gave us when you booked.");
      var rows = [[L("氏名", "Name"), PRE.name + L(" さま", "")]];
      if (PRE.kana) rows.push([L("カタカナ", "Katakana"), PRE.kana]);
      if (preMask("dob")) rows.push([L("生年月日", "Date of birth"), preMask("dob")]);
      if (preMask("phone")) rows.push([L("電話番号", "Phone"), preMask("phone")]);
      if (preMask("email")) rows.push([L("メール", "Email"), preMask("email")]);
      say("", "", "wide", rows.map(function (r) { return '<div class="kc-pre-row"><span>' + esc(r[0]) + "</span><b>" + esc(r[1]) + "</b></div>"; }).join(""));
      var PREOK = [["yes", "合っている", "Yes, that is correct"], ["no", "ちがう所がある（直す）", "No, I need to change something"]];
      ask("pre_ok", "この内容で、合っていますか？", "Is this correct?", { type: "single", options: PREOK, show: lab3(PREOK) });
    }
    card("about1");
    if (checkinHtml && a.sec_about1) say("", "", "ok", checkinHtml);
    card("about2");

    var rb = reasonBoxes();
    rb.forEach(function (b) { asked.push(b); });
    ask("reason", (BOOKED ? "今回は" : "本日は") + "、どのようなご相談ですか？ 当てはまるものを、全部えらんでください。", "What would you like to see us about" + (BOOKED ? "" : " today") + "? Select all that apply.",
        { type: "multi", options: rb.map(function (b) { return [b.value, ptext(b.closest("label"))]; }), full: [REFILL, CK], show: reasonText });
    var mpNoHelp = false;
    if (SW.MAYBE_PREGNANT && has(MP)) {
      ask("preg_when", "妊娠が心配な性行為（避妊しなかった・避妊に失敗した）は、いつでしたか？", "When was the intercourse you are worried about?",
          { type: "single", options: WHEN, one: true, show: lab3(WHEN) });
      var mayEc = (a.preg_when === "within72" || a.preg_when === "unknown") && (a.reason || []).indexOf(EC) === -1;
      if (mayEc) {
        say(a.preg_when === "unknown" ? "性行為から72時間（3日）以内かもしれない場合は、アフターピル（緊急避妊ピル）が使えます。早く飲むほど効果が高いお薬です。" : "性行為から72時間（3日）以内なら、アフターピル（緊急避妊ピル）が使えます。早く飲むほど効果が高いお薬です。",
            a.preg_when === "unknown" ? "If it may have been within 72 hours (3 days), you can use the morning-after pill. The sooner you take it, the better it works." : "Within 72 hours (3 days) of intercourse, you can use the morning-after pill. The sooner you take it, the better it works.");
        var WANT = [["yes", "希望する", "Yes, I would"], ["no", "希望しない", "No, thank you"]];
        ask("ec_want", "アフターピルを、ご希望ですか？", "Would you like the morning-after pill?", { type: "single", options: WANT, show: lab3(WANT) });
      }
      if (a.preg_when === "over72" || (mayEc && a.ec_want === "no")) {
        var early = a.preg_when === "within72";
        say("当院では妊娠検診には対応しておりません。一度市販の妊娠検査薬をお試しいただき、陽性の場合は産婦人科を受診してください。" + (early ? "妊娠検査薬は、性行為から3週間たってからお使いください。" : ""),
            "We do not provide pregnancy check-ups. Please try an over-the-counter pregnancy test first. If it is positive, please see an obstetrics clinic." + (early ? " A pregnancy test can be used from 3 weeks after the intercourse." : ""), "warn");
        mpNoHelp = true;
      }
    }
    // 健康診断・検診の精密検査（再検査）：当院ではできないので、案内を出す（2026-12-28 ユーザー決定：どの検査かは聞かず、案内に両方書く）
    var ckOn = SW.CHECKUP && (a.reason || []).indexOf(CK) !== -1;
    if (ckOn) say("当院では、健康診断・検診の精密検査（再検査）には対応しておりません。子宮頸がん検診の精密検査は、JR東京総合病院で受けられます（ご予約は、病院へ直接お問い合わせください）。そのほかの検査は、精密検査のできる医療機関を受診してください。受診のときは、結果の用紙をお持ちください。",
        "We do not provide further tests (follow-up examinations) after a health check-up or screening. For further tests after cervical cancer screening, you can visit JR Tokyo General Hospital (please contact the hospital directly to make an appointment). For other tests, please see a medical institution that can perform them. Please bring your result sheet with you.", "warn");
    // ご相談が、当院でお受けできないものだけの人は、来院しても診察でできることがないので、どうするかを選んでもらう
    var helpable = (a.reason || []).filter(function (v) { return v !== CK && !(v === MP && mpNoHelp); });
    if ((mpNoHelp || ckOn) && !helpable.length) {
      var onlyJa = mpNoHelp && ckOn ? "これらのご相談" : ckOn ? "精密検査のご相談" : "妊娠のご相談";
      var onlyEn = mpNoHelp && ckOn ? "these are your only concerns" : "this is your only concern";
      var NEXT = BOOKED
        ? [["cancel", "今回の予約を取り消す", "Cancel this appointment"], ["more", "ほかにも相談したいことがある", "I have other concerns too"]]
        : [["leave", "今回は受診しない", "I will not see the doctor today"], ["more", "ほかにも相談したいことがある", "I have other concerns too"]];
      say(BOOKED ? "申し訳ありませんが、" + onlyJa + "だけの場合、ご来院いただいても、お役に立てません。" : "申し訳ありませんが、" + onlyJa + "だけの場合、当院の診察ではお役に立てません。",
          BOOKED ? "We are sorry, but if " + onlyEn + ", a visit to our clinic cannot help." : "We are sorry, but if " + onlyEn + ", our clinic cannot help.");
      ask("preg_next", BOOKED ? "ご予約は、どうなさいますか？" : "本日は、どうなさいますか？", BOOKED ? "What would you like to do with your appointment?" : "What would you like to do today?",
          { type: "single", options: NEXT, one: true, show: lab3(NEXT) });
      if (a.preg_next === "cancel" && !stop) {
        // 問診票からは取り消せないので、今ある「予約の確認・取り消し」のページへ案内する（2026-12-27 ユーザー「案内する形でいい」）
        say("", "", "", L("ご予約の取り消しは、下の「予約の確認・取り消し」のページからお願いします。LINE でご予約の方は、そのままご予約が表示されます。それ以外の方は、予約番号（ご予約のときのメールに書いてあります）と生年月日を入れてください。",
                           "Please cancel from the booking page below. If you booked through LINE, your booking will be shown. Otherwise, enter your booking number (in your confirmation email) and date of birth.") +
            '<a class="kc-go" href="' + MY_BOOKINGS_URL + (EN ? "?lang=en" : "") + '" target="_blank" rel="noopener">' + L("予約の確認・取り消しのページを開く", "Open the booking page") + "</a>");
        say("この問診票は、送信されていません。ご相談があれば、またいつでもご予約ください。", "This questionnaire has not been sent. You are welcome to book again any time.");
        stop = true; ended = true;
      } else if (a.preg_next === "leave" && !stop) {
        say("承知しました。お手数ですが、受付のスタッフに、ひとことお声がけください。", "Understood. Please let our reception staff know before you leave.");
        stop = true; ended = true;
      } else if (a.preg_next === "more") {
        ask("reason_more", "ほかのご相談を、全部えらんでください。", "Please select your other concerns.",
            { type: "multi", options: rb.filter(function (b) { return b.value !== MP && b.value !== CK && !(mpNoHelp && b.value === EC); }).map(function (b) { return [b.value, ptext(b.closest("label"))]; }), full: [REFILL], show: reasonText });
      }
    }
    function askEc() {
      if (has(MP) && a.preg_when) askText("ec_timing", "if-ec-timing", "その性行為の日時を、覚えている範囲で教えてください。", "Please tell us the date and time, as closely as you remember.", "覚えていない", "I don't remember");
      else askText("ec_timing", "if-ec-timing", "性交渉の日時を、教えてください。", "When did the intercourse happen?", "覚えていない", "I don't remember");
    }
    if (wantsEc() && a.ec_add !== "yes") askEc();
    if (has("Period shifting")) askText("shift_date", "if-period-shift-date", "月経と重ねたくないご予定（旅行・行事など）は、いつですか？", "When is the trip or event you want to keep your period away from?", "まだ決まっていない", "Not decided yet");
    if (has(REFILL)) askText("refill_name", "if-refill-name", "追加をご希望のお薬の名前を、教えてください。", "Which medication would you like more of?", "名前がわからない（診察で相談）", "Not sure of the name (I will ask the doctor)");
    if (has("Other")) askText("other_detail", "if-other-detail", "ご相談の内容を、教えてください。", "Please describe your concern.", "診察で伝える", "I will explain at the visit", true);
    if (a.reason && !groupItems.menstruation.length && allReasons().length === 1 && has(REFILL)) {
      say("当院で処方したお薬の追加だけの方は、月経やこれまでの病気についての質問は省きます。前回の受診から変わったことがあれば、最後の欄にご記入ください。",
          "If you are only topping up something we have prescribed before, we will skip the questions about your period and medical history. Please tell us at the end about anything that has changed since your last visit.");
    }
    card("body");
    card("menstruation");
    card("pregnancy");
    if (SW.EC_NUDGE && a.sec_pregnancy && !stop) {
      var preg = form.querySelector('input[name="pregnant"]:checked');
      if (preg && preg.value === "Yes" && (a.reason || []).indexOf(EC) === -1 && !has(MP)) {
        say("避妊しなかった、または避妊に失敗した性交渉が3日（72時間）以内にあった方は、アフターピル（緊急避妊ピル）が使えます。早く飲むほど効果が高いお薬です。",
            "If you had sex without contraception, or it failed, within the last 3 days (72 hours), you can use the morning-after pill. The sooner you take it, the better it works.");
        var ADD = [["yes", "受診理由にアフターピルも入れる", "Add the morning-after pill to my reasons"], ["no", "入れない", "No, thank you"]];
        ask("ec_add", "受診理由に、アフターピルも入れますか？", "Would you like to add the morning-after pill to your reasons for visit?", { type: "single", options: ADD, one: true, show: lab3(ADD) });
        if (a.ec_add === "yes") askEc();
      }
    }
    card("lifestyle");
    card("history");
    card("meds");
    card("found");
    steps++;
    if (!stop) {
      n.push({ t: "say", text: L("質問は、これで全部です。直したい所がなければ、送信してください。", "That is everything. If nothing needs to be changed, please send."), kind: "q" });
      n.push({ t: "submit" });
    }
    return { nodes: n, steps: steps, stepsDone: stepsDone, ended: ended, asked: asked };
  }

  /* ---------- 画面 ---------- */
  var root = document.createElement("div");
  root.className = "kc-root";
  root.innerHTML =
    '<div class="kc-head"><div class="kc-head-row"><b>' + L("問診票", "Questionnaire") + '</b><span class="kc-count" id="kc-count"></span></div>' +
    '<div class="kc-bar"><span id="kc-bar"></span></div><div class="kc-resume" id="kc-resume" hidden></div></div>' +
    '<div class="kc-log" id="kc-log"></div><div class="kc-panel" id="kc-panel" hidden></div>';
  var doneEl = $("if-done"), statusEl = $("if-status");
  var cardEl = form.closest(".card") || form;
  doneEl.parentNode.insertBefore(root, doneEl);
  root.addEventListener("input", touch, true);
  cardEl.classList.add("kc-hide-form");
  document.documentElement.classList.add("kc-on");
  // ページの上の帯（ロゴ）が画面に残る作りのときは、その下に「あと N ステップ」を出す
  var siteHead = document.querySelector("header");
  if (siteHead && /sticky|fixed/.test(window.getComputedStyle(siteHead).position)) root.style.setProperty("--kc-top", siteHead.offsetHeight + "px");
  var log = root.querySelector("#kc-log"), panel = root.querySelector("#kc-panel");
  var cur = null, lastKey = null, sel = [], selFor = null, fixSel = null, pullTimer = null, first = true;

  function sayRow(x, sameSpeaker, anchor) {
    var cls = "kc-bub" + (x.kind === "q" ? " kc-q" : "") + (x.kind === "warn" ? " kc-warn" : "") + (x.kind === "wide" ? " kc-wide" : "");
    var style = x.kind === "ok" ? ' style="background:#EAF7EF;border-color:#BFE3CD;color:#1F5B37;font-size:14px"' : "";
    return '<div class="kc-row"' + (anchor ? ' id="kc-anchor"' : "") + '><div class="kc-ava' + (sameSpeaker ? " kc-none" : "") + '"><img src="' + IMG + '" onerror="this.onerror=null;this.src=\'' + IMG_FALLBACK + '\'" alt="' + L("女性医師のイラスト", "Illustration of a doctor") + '"></div>' +
      '<div class="kc-col">' + (sameSpeaker ? "" : '<div class="kc-who">' + L("ケイ・レディースクリニック新宿", "K Ladies Clinic Shinjuku") + "</div>") +
      '<div class="' + cls + '"' + style + ">" + (x.html || esc(x.text)) + "</div></div></div>";
  }
  function chipsHtml(inp) {
    var opts = inp.options, two = !inp.one && opts.length === 2 && inp.type === "single";
    var h = '<div class="kc-chips' + (two ? " kc-two" : inp.one ? " kc-one" : "") + '">';
    opts.forEach(function (o) {
      var text = inp.type === "multi" ? o[1] : o[EN ? 2 : 1];
      h += '<button type="button" class="kc-chip' + ((inp.full || []).indexOf(o[0]) !== -1 ? " kc-full" : "") + (sel.indexOf(o[0]) !== -1 ? " kc-sel" : "") + '" data-opt="' + esc(o[0]) + '">' + esc(text) + "</button>";
    });
    h += "</div>";
    if (inp.type === "multi") h += '<button type="button" class="kc-go" id="kc-multi-ok"' + (sel.length ? "" : " disabled") + ">" + L("これで決定", "Done") + "</button>";
    return h;
  }
  function inputAttrs(el, it) {
    var out = "";
    ["inputmode", "maxlength", "autocomplete"].forEach(function (k) { if (el.getAttribute(k)) out += " " + k + '="' + esc(el.getAttribute(k)) + '"'; });
    var ph = it && it.placeholder != null ? it.placeholder : el.getAttribute("placeholder") || "";
    if (ph) out += ' placeholder="' + esc(ph) + '"';
    return out;
  }
  function fieldHtml(el, it) {
    var id = el.id;
    if (el.tagName === "TEXTAREA" || (it && it.long)) return '<textarea class="kc-in" rows="2" data-el="' + id + '"' + inputAttrs(el, it) + ">" + esc(el.value) + "</textarea>";
    var type = /^(email|tel|date)$/.test(el.type) ? el.type : "text";
    return '<input class="kc-in" type="' + type + '" data-el="' + id + '" value="' + esc(el.value) + '"' + inputAttrs(el, it) + ">";
  }
  function cardHtml(node) {
    var h = '<div class="kc-row kc-block"><div class="kc-card" id="kc-card"><div class="kc-card-ttl"><span>' + esc(node.title) + "</span><em>" + node.num + "</em></div>";
    node.its.forEach(function (it) {
      var choose = it.kind === "radio" || it.kind === "multi";
      h += '<div class="kc-cq">' + (it.kind === "check" ? "" : '<div class="kc-cq-t">' + esc(qm(it.label)) + "</div>");
      if (choose && it.hint) h += '<div class="kc-cq-hint" style="margin:-4px 0 8px">' + esc(it.hint) + "</div>";
      if (it.kind === "text") h += fieldHtml(it.el, it);
      else if (it.kind === "units") {
        h += '<div class="kc-inrow">' + it.units.map(function (u, i) { return (i === 1 ? '<span class="kc-unit">' + L("または", "or") + "</span>" : "") + fieldHtml(u.el) + '<span class="kc-unit">' + esc(u.unit) + "</span>"; }).join("") + "</div>";
      } else if (it.kind === "dob") {
        var ph = it.keep ? ["****", PRE.dob_month, PRE.dob_day] : null; // 年の欄はせまいので半角（全角4つだと1つ切れて見えた）
        h += '<div class="kc-inrow">' + it.els.map(function (e, i) { return fieldHtml(e, ph ? { placeholder: String(ph[i]) } : null) + '<span class="kc-unit">' + it.units[i] + "</span>"; }).join("") + "</div>";
      } else if (it.kind === "check") {
        h += '<div class="kc-chips kc-one"><button type="button" class="kc-chip" data-check="' + it.el.id + '">' + esc(it.label) + "</button></div>";
      } else if (it.kind === "vradio") {
        h += '<div class="kc-chips kc-one">' + it.options.map(function (o) { return '<button type="button" class="kc-chip" data-v="' + it.id + '" data-val="' + o.val + '">' + esc(o.text) + "</button>"; }).join("") + "</div>";
      } else {
        var longest = Math.max.apply(null, it.options.map(function (o) { return o.text.length; }));
        var lim = EN ? 22 : 12;
        var two = it.options.length === 2 && longest <= lim;
        h += '<div class="kc-chips' + (two ? " kc-two" : it.kind === "radio" || longest > lim * 2 ? " kc-one" : "") + '">';
        it.options.forEach(function (o) {
          h += '<button type="button" class="kc-chip' + (o.val === "None of the above" ? " kc-center" : o.text.length > lim ? " kc-full" : "") + '" data-name="' + it.name + '" data-val="' + esc(o.val) + '">' + esc(o.text) + "</button>";
          var s = it.optSubs[o.val];
          if (s) h += '<div class="kc-sub kc-full" style="flex-basis:100%;margin-top:0" data-optsub="' + esc(o.val) + '" data-of="' + it.name + '"><label>' + esc(s.label) + "</label>" + fieldHtml(s.el, s) + "</div>";
        });
        h += "</div>";
        it.subs.forEach(function (s) { h += '<div class="kc-sub" data-sub="' + s.el.id + '" data-of="' + it.name + '"><label>' + esc(s.label) + "</label>" + fieldHtml(s.el, s) + "</div>"; });
      }
      if (it.ref === "#if-postal") h += '<div class="kc-cq-hint" id="kc-postal-msg">' + esc(it.hint) + "</div>";
      else if (it.keep) h += '<div class="kc-cq-hint">' + L("直すときだけ、書いてください。", "Fill in only if it needs changing.") + "</div>";
      else if (it.hint && !choose) h += '<div class="kc-cq-hint">' + esc(it.hint) + "</div>";
      h += "</div>";
    });
    return h + '<button type="button" class="kc-go" id="kc-next">' + L("次へ", "Next") + '</button><div class="kc-why" id="kc-why" aria-live="polite"></div></div></div>';
  }
  function doneHtml(node) {
    var rows = [];
    node.its.forEach(function (it) { rows = rows.concat(itemRows(it)); });
    return '<div class="kc-row kc-block" data-done="' + node.gid + '"><div class="kc-done"><div class="kc-done-ttl"><span>✓ ' + esc(node.title) + '</span><button type="button" class="kc-fix" data-fixsec="' + node.gid + '">' + L("直す", "Edit") + "</button></div>" +
      rows.map(function (r) { return '<div class="kc-dr"><span>' + esc(r[0]) + "</span><b>" + esc(r[1]) + "</b></div>"; }).join("") + "</div></div>";
  }
  function itemByName(name) { return cur && cur.t === "card" ? cur.its.filter(function (it) { return it.name === name; })[0] : null; }
  // 1枚の表示を、フォームの今の値に合わせる（カタカナの自動入力・郵便番号からの住所・cm と ft の換算は、フォームの側で起きる）
  function pull() {
    var card = $("kc-card");
    if (!card || !cur || cur.t !== "card") return;
    [].forEach.call(card.querySelectorAll(".kc-in[data-el]"), function (i) {
      var el = $(i.getAttribute("data-el"));
      if (el && document.activeElement !== i && i.value !== el.value) i.value = el.value;
    });
    [].forEach.call(card.querySelectorAll(".kc-chip[data-name]"), function (c) {
      var it = itemByName(c.getAttribute("data-name"));
      var o = it && it.options.filter(function (x) { return x.val === c.getAttribute("data-val"); })[0];
      c.classList.toggle("kc-sel", !!o && o.input.checked);
    });
    [].forEach.call(card.querySelectorAll(".kc-chip[data-check]"), function (c) { c.classList.toggle("kc-sel", $(c.getAttribute("data-check")).checked); });
    [].forEach.call(card.querySelectorAll(".kc-chip[data-v]"), function (c) { c.classList.toggle("kc-sel", a[c.getAttribute("data-v")] === c.getAttribute("data-val")); });
    [].forEach.call(card.querySelectorAll(".kc-sub"), function (d) {
      var it = itemByName(d.getAttribute("data-of"));
      if (!it) return;
      var on;
      if (d.hasAttribute("data-optsub")) on = it.options.some(function (o) { return o.val === d.getAttribute("data-optsub") && o.input.checked; });
      else { var s = it.subs.filter(function (x) { return x.el.id === d.getAttribute("data-sub"); })[0]; on = subOn(it, s); if (!on) setVal(s.el, ""); }
      d.hidden = !on;
    });
    var pm = $("kc-postal-msg"), src = $("if-postal-msg");
    if (pm && src && src.textContent.trim()) pm.textContent = src.textContent;
    var nx = $("kc-next");
    if (nx) nx.disabled = !cardOk(cur.its);
    // 「次へ」が押せないとき、どこが原因かを一言出す（前は何も出ず、理由が分からなかった）
    var why = $("kc-why");
    if (why) {
      var bad = cur.its.filter(function (it) { return !itemOk(it); });
      var filled = function (it) {
        if (it.kind === "dob") return it.els.some(function (e) { return e.value; });
        return (it.kind === "text" || it.kind === "units") && !!it.el.value.trim();
      };
      var short = function (it) { var t = String(it.label || "").replace(/[？?]$/, ""); return t.length > 16 ? t.slice(0, 15) + "…" : t; };
      var wrong = bad.filter(filled)[0], msg = "";
      if (wrong) msg = L("「" + short(wrong) + "」を、もう一度お確かめください。", "Please check: " + short(wrong) + ".");
      else if (bad.length) {
        var names = bad.slice(0, 2).map(short).filter(Boolean);
        if (names.length) msg = L("まだの所：" + names.join("、") + (bad.length > 2 ? " ほか" + (bad.length - 2) + "つ" : ""),
                                  "Still to answer: " + names.join(", ") + (bad.length > 2 ? " and " + (bad.length - 2) + " more" : ""));
      }
      why.textContent = msg;
      why.className = "kc-why" + (wrong ? " kc-bad" : "");
    }
  }
  function grow(t) { if (t && t.tagName === "TEXTAREA") { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight + 2, 132) + "px"; } }

  function render(noScroll) {
    applyToForm();
    var p = plan();
    syncRequired(p.asked);
    var h = "", prevSay = false, nodes = p.nodes;
    cur = null;
    if (sent) {
      // すぐ下に「問診票を受け付けました」の表示が出るので、同じ言葉はくり返さない
      nodes = [{ t: "say", text: L("ご記入、ありがとうございました。", "Thank you for filling this in.") }];
      // 受付で書いた人：受付番号・保険証の案内は、送信のあとも見えるままにする（今の画面では送信後も上に残っている）。「このままご記入を」の一文だけ外す
      if (checkinHtml) nodes.push({ t: "say", kind: "ok", html: checkinHtml
        .replace("このまま問診票のご記入をお続けください。", "お掛けになってお待ちください。")
        .replace("Please take a seat and finish the questionnaire. ", "Please take a seat. ") });
      // 受付を済ませてから書いた人（受付番号の知らせが無い入口）：次にどうするかを一言
      else if (window.CHECKIN_ID) nodes.push({ t: "say", text: L("お掛けになってお待ちください。お名前でお呼びします。", "Please take a seat. We will call you by name.") });
    }
    var lastSay = -1;
    nodes.forEach(function (x, i) { if (x.t === "say") lastSay = i; if (x.t === "input" || x.t === "card" || x.t === "submit") cur = x; });
    // 複数えらぶ質問：最初に選んである状態を決める（直すときは前の答え。受診理由は、フォームでもう選んである分）
    if (cur && cur.t === "input" && cur.input.type === "multi" && selFor !== cur.id) {
      sel = fixSel || (cur.id === "reason" ? reasonBoxes().filter(function (b0) { return b0.checked; }).map(function (b0) { return b0.value; }) : []);
      sel = sel.filter(function (v0) { return cur.input.options.some(function (o0) { return o0[0] === v0; }); });
      selFor = cur.id; fixSel = null;
    }
    if (!cur || cur.t !== "input" || cur.input.type !== "multi") selFor = null;
    var anchorAt = -1;
    if (cur) { anchorAt = nodes.indexOf(cur) - 1; if (anchorAt < 0 || nodes[anchorAt].t !== "say") anchorAt = -1; } else anchorAt = lastSay;
    // クリニックの吹き出しが続けて出るとき（案内 → 案内 → 質問）は、いちばん上の吹き出しに画面を合わせる（前は最後の質問に合わせていて、大事な案内が上に流れて見えなかった）
    while (anchorAt > 0 && nodes[anchorAt - 1].t === "say") anchorAt--;
    nodes.forEach(function (x, i) {
      if (x.t === "say") { h += sayRow(x, prevSay, i === anchorAt); prevSay = true; return; }
      prevSay = false;
      if (x.t === "me") h += '<div class="kc-row kc-me"><div class="kc-wrap"><div class="kc-bub">' + esc(x.text) + '</div><button type="button" class="kc-fix" data-fix="' + x.id + '">' + L("直す", "Edit") + "</button></div></div>";
      else if (x.t === "done") h += doneHtml(x);
      else if (x.t === "card") h += cardHtml(x);
      else if (x.t === "input" && x.input.type !== "text") h += '<div class="kc-row kc-block" id="kc-optbox">' + chipsHtml(x.input) + "</div>";
      else if (x.t === "submit") {
        h += '<div class="kc-row kc-block">' + (sending
          ? '<button type="button" class="kc-go" disabled>' + L("送信しています…", "Sending…") + "</button>"
          : '<button type="button" class="kc-go" id="kc-submit">' + L("この内容で送信する", "Send my answers") + "</button>") +
          (sendErr ? '<div class="kc-err">' + esc(sendErr) + "</div>" : "") + "</div>";
      }
    });
    log.innerHTML = h;
    root.classList.toggle("kc-ended", p.ended);
    root.classList.toggle("kc-sent", sent);
    // 前回の続きから開いたとき：上に一言と「最初から」を出す（同じスマホを別の人が使うと、前の人の答えが済みの形で出るため）
    // 続きを1つ進めたら、帯は消す（画面をせまくしないため）
    if (resumed === null) { resumed = p.stepsDone > 0 || touched; resumedAt = p.stepsDone; }
    var rs = $("kc-resume");
    rs.hidden = !(resumed && !sent && !p.ended && p.stepsDone <= resumedAt);
    rs.innerHTML = askOver
      ? "<span>" + L("入力した内容を消して、最初からやり直しますか？", "Clear your answers and start over?") + '</span><span class="kc-resume-btns"><button type="button" data-over="yes">' + L("やり直す", "Start over") + '</button><button type="button" data-over="no">' + L("戻る", "Cancel") + "</button></span>"
      : "<span>" + L("前回の続きから表示しています。", "Resumed from your last entry.") + '</span><button type="button" data-over="ask">' + L("最初から", "Start over") + "</button>";
    // 帯のぶん、上の帯が高くなる。今の質問へ画面を動かすとき、その下に隠れないようにする
    root.style.setProperty("--kc-rs", rs.hidden ? "0px" : (rs.offsetHeight + 8) + "px");
    // 下の入力欄（書く質問のとき）
    if (cur && cur.t === "input" && cur.input.type === "text") {
      var inp = cur.input;
      panel.hidden = false;
      panel.innerHTML = '<div class="kc-line">' + fieldHtml(inp.el, { long: inp.long }).replace('class="kc-in"', 'class="kc-in" id="kc-text"') +
        '<button type="button" class="kc-go" id="kc-text-ok">' + L("決定", "OK") + "</button></div>" +
        '<button type="button" class="kc-go kc-ghost" id="kc-text-skip">' + esc(inp.skip) + "</button>";
      grow($("kc-text"));
    } else { panel.hidden = true; panel.innerHTML = ""; }
    root.classList.toggle("kc-typing", !panel.hidden);
    // 上の帯
    var left = p.steps - p.stepsDone;
    $("kc-count").textContent = sent ? L("送信しました", "Sent") : p.ended ? (BOOKED ? L("送信していません", "Not sent") : L("今回は受診しません", "No consultation today")) : L("あと " + left + " ステップ", left + (left === 1 ? " step left" : " steps left"));
    $("kc-bar").style.width = (sent ? 100 : Math.round((p.stepsDone / Math.max(p.steps, 1)) * 100)) + "%";
    clearInterval(pullTimer);
    if (cur && cur.t === "card") { pull(); [].forEach.call(log.querySelectorAll("textarea.kc-in"), grow); pullTimer = setInterval(pull, 400); }
    if (!sent && !p.ended && typeof window.reportProgress === "function") { try { window.reportProgress(p.stepsDone, p.steps, left <= 1); } catch (e) { /* no-op */ } }
    // 今の質問が見える所へ
    var key = cur ? (cur.t === "card" ? "card:" + cur.gid : cur.t === "submit" ? "submit" : "in:" + cur.id) : p.ended ? "ended" : "none";
    if (!noScroll && key !== lastKey && !(first && p.stepsDone === 0)) {
      var an = $("kc-anchor") || log.lastElementChild;
      if (an) an.scrollIntoView({ behavior: first ? "auto" : "smooth", block: "start" });
    }
    lastKey = key; first = false;
  }
  function commit() { touched = true; save(); render(); afterStep(); }
  function afterStep() {
    if (typeof window.ensureSelfCheckin !== "function") return;
    window.ensureSelfCheckin().then(function (made) { if (made) noteCheckin(); });
  }
  // 受付ができたら、その知らせを会話の中に出す（intake.html の知らせの文をそのまま使う）
  function noteCheckin() {
    var b = $("if-checkin-banner");
    if (!b || checkinHtml) return;
    checkinHtml = b.innerHTML;
    var after = log.querySelector('[data-done="about1"]');
    if (!after || $("kc-checkin-row")) return;
    var tmp = document.createElement("div");
    tmp.innerHTML = sayRow({ kind: "ok", html: checkinHtml }, false, false);
    tmp.firstChild.id = "kc-checkin-row";
    after.parentNode.insertBefore(tmp.firstChild, after.nextSibling);
    // すぐ下の吹き出しは「続けて話す」形に（アイコンと名前を2つ並べない）
    var nx = $("kc-checkin-row").nextElementSibling;
    if (nx && nx.classList.contains("kc-row")) {
      var av = nx.querySelector(".kc-ava"), who = nx.querySelector(".kc-who");
      if (av) av.classList.add("kc-none");
      if (who) who.parentNode.removeChild(who);
    }
  }

  var HEAD = ["reason", "preg_when", "ec_want", "preg_next", "reason_more"];
  $("kc-resume").addEventListener("click", function (e) {
    var b = e.target.closest("[data-over]");
    if (!b) return;
    var v = b.getAttribute("data-over");
    if (v !== "yes") { askOver = v === "ask"; return render(true); }
    // 控えを全部消して、開き直す。フォームも空にしておく（消したあとに、途中保存がもう一度走っても空で済むように）
    try { form.reset(); } catch (er) { /* no-op */ }
    clearStore();
    if (window.__clearVisitDraft) window.__clearVisitDraft();
    // 受付で書く人：この端末に控えた今日の受付も外す。別の人が書き始めたとき、前の人の受付に問診票が付かないようにするため。
    // 同じ人が同じ名前・生年月日で書き直したときは、サーバーが同じ受付（同じ番号）を返す
    if (window.SELF_CHECKIN) { try { localStorage.removeItem(window.CHECKIN_STORE || "keicuri-intake-checkin"); } catch (er) { /* no-op */ } }
    window.location.reload();
  });
  log.addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t || sent) return;
    if (t.hasAttribute("data-fix")) {
      var id = t.getAttribute("data-fix"), i = HEAD.indexOf(id);
      fixSel = id === "reason" ? (a.reason || []).slice() : id === "reason_more" ? (a.reason_more || []).slice() : null;
      selFor = null;
      if (id === "pre_ok") { delete a.pre_ok; delete a.sec_about1; }
      else if (i !== -1) HEAD.slice(i).forEach(function (k) { delete a[k]; });
      else delete a[id];
      sendErr = "";
      return commit();
    }
    if (t.hasAttribute("data-fixsec")) { delete a["sec_" + t.getAttribute("data-fixsec")]; sendErr = ""; return commit(); }
    if (t.id === "kc-next") {
      if (!cur || cur.t !== "card" || !cardOk(cur.its)) return;
      a["sec_" + cur.gid] = cur.its.map(function (it) { return it.ref; });
      return commit();
    }
    if (t.id === "kc-submit") return doSubmit();
    if (!cur) return;
    if (t.hasAttribute("data-opt") && cur.t === "input") {
      var v = t.getAttribute("data-opt");
      if (cur.input.type === "single") { a[cur.id] = v; return commit(); }
      var at = sel.indexOf(v);
      if (at === -1) sel.push(v); else sel.splice(at, 1);
      t.classList.toggle("kc-sel", at === -1);
      $("kc-multi-ok").disabled = !sel.length;
      return;
    }
    if (t.id === "kc-multi-ok" && cur.t === "input" && sel.length) {
      // 選んだ順ではなく、画面の並びの順で控える
      a[cur.id] = cur.input.options.map(function (o) { return o[0]; }).filter(function (v2) { return sel.indexOf(v2) !== -1; });
      return commit();
    }
    if (cur.t !== "card") return;
    if (t.hasAttribute("data-name")) {
      var it = itemByName(t.getAttribute("data-name")), val = t.getAttribute("data-val");
      var o = it.options.filter(function (x) { return x.val === val; })[0];
      if (it.kind === "radio") { if (!o.input.checked) { o.input.checked = true; fire(o.input, "change"); } }
      else {
        o.input.checked = !o.input.checked; fire(o.input, "change");
        // 「該当なし」と、ほかの項目は、いっしょには選ばない
        if (o.input.checked && it.options.some(function (x) { return x.val === "None of the above"; })) {
          it.options.forEach(function (x) { if (x !== o && x.input.checked && (val === "None of the above" || x.val === "None of the above")) { x.input.checked = false; fire(x.input, "change"); } });
        }
      }
      return pull();
    }
    if (t.hasAttribute("data-check")) { var c = $(t.getAttribute("data-check")); c.checked = !c.checked; fire(c, "change"); return pull(); }
    if (t.hasAttribute("data-v")) { a[t.getAttribute("data-v")] = t.getAttribute("data-val"); save(); return render(true); }
  });
  function onType(e) {
    var i = e.target;
    if (!i.classList || !i.classList.contains("kc-in")) return;
    var el = $(i.getAttribute("data-el"));
    if (!el) return;
    el.value = i.value;
    fire(el, e.type === "change" ? "change" : "input");
    if (el.id === "if-dob-y" || el.id === "if-dob-m" || el.id === "if-dob-d") { if (i.value !== el.value) i.value = el.value; }
    grow(i);
    pull();
  }
  root.addEventListener("input", onType);
  root.addEventListener("change", onType);
  // 1枚の中では、Enter で次の欄へ（最後の欄ではキーボードを閉じる）。日本語の変換を決める Enter では動かさない
  root.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
    var i = e.target;
    if (!i.classList || !i.classList.contains("kc-in") || i.tagName === "TEXTAREA") return;
    e.preventDefault();
    if (i.id === "kc-text") return $("kc-text-ok").click();
    var all = [].filter.call(root.querySelectorAll("#kc-card .kc-in"), function (x) { return x.offsetParent !== null; });
    var nx = all[all.indexOf(i) + 1];
    if (nx) nx.focus(); else i.blur();
  });
  panel.addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t || !cur || cur.t !== "input") return;
    if (t.id === "kc-text-skip") setVal(cur.input.el, "");
    else if (t.id !== "kc-text-ok") return;
    else if (!cur.input.el.value.trim()) return $("kc-text").focus();
    fire(cur.input.el, "change");
    a[cur.id] = 1;
    commit();
  });

  /* ---------- 送信（intake.html の今の送信を、そのまま呼ぶ） ---------- */
  function doSubmit() {
    if (sending || sent) return;
    var p = plan();
    syncRequired(p.asked);
    applyToForm();
    if (window.syncDobField) window.syncDobField();
    if (!form.checkValidity()) {
      var bad = form.querySelector(":invalid");
      var lab = bad && (form.querySelector('label[for="' + bad.id + '"]') || (bad.closest(".field") || form).querySelector("label"));
      sendErr = L("確認が必要な所があります", "Please check this item") + (lab ? "：" + ptext(lab) : "") + L("。上の「直す」から直してください。", ". Use “Edit” above to fix it.");
      return render(true);
    }
    sendErr = ""; sending = true;
    render(true);
    form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
  }
  new MutationObserver(function () {
    if (!doneEl.classList.contains("show") || sent) return;
    sent = true; sending = false;
    clearStore();
    render(true);
    var more = document.createElement("button");
    more.type = "button"; more.className = "kc-reveal";
    more.textContent = L("記入した内容を表示する（印刷・PDF保存）", "Show my answers (print / save as PDF)");
    more.addEventListener("click", function () { cardEl.classList.remove("kc-hide-form"); more.remove(); cardEl.scrollIntoView({ behavior: "smooth", block: "start" }); });
    cardEl.parentNode.insertBefore(more, cardEl);
    setTimeout(function () { root.scrollIntoView({ block: "start" }); }, 60);
  }).observe(doneEl, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(function () {
    if (!sending || !/\berr\b/.test(statusEl.className)) return;
    sending = false;
    sendErr = statusEl.textContent;
    // 今の画面の文は「英語 ／ 日本語」の2つ並び。チャットでは、見ている言葉のほうだけ出す
    var two = sendErr.split(/\s*／\s*/);
    if (two.length === 2) sendErr = EN ? two[0] : two[1];
    render(true);
  }).observe(statusEl, { attributes: true, attributeFilter: ["class"], childList: true, characterData: true, subtree: true });

  /* ---------- はじめる ---------- */
  loadPre(function () {
    if (!PRE) { delete a.pre_ok; }
    var b = $("if-checkin-banner");
    if (b) checkinHtml = b.innerHTML;
    render();
    if (!checkinHtml) setTimeout(function () { var b2 = $("if-checkin-banner"); if (b2 && !checkinHtml) { checkinHtml = b2.innerHTML; render(true); } }, 0);
  });
})();
