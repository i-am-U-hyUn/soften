# Soften

메모를 비즈니스 문장으로 다듬는 웹앱. 한국어·영어 지원, 서버 없이 브라우저에서 동작합니다.

**라이브**: https://i-am-u-hyun.github.io/soften/

## 쓰는 법

1. 입력창에 아무렇게나 적습니다. (한국어든 영어든)
2. 결과의 출력 언어를 `한국어` / `English`로 고릅니다. 입력 언어에 맞춰 자동으로 따라가고, 한 번 누르면 그 언어로 고정됩니다.
   - 한국어 입력 → 한국어 4톤 / `English` → 영어 4톤
   - 영어 입력 → 영어 4톤(포용·문화 뉘앙스 교정 포함) / `한국어` → 한국어 4톤
3. 강도: `담백` / `표준` / `완충` (`Direct` / `Standard` / `Diplomatic`)
4. 네 가지 톤: `임원 보고` / `동료 협업` / `고객 메일` / `1:1 피드백` (`Executive` / `Peer` / `Client` / `1:1`)
5. 원문에서 다듬은 표현은 결과 위 한 줄로만 표시합니다. 예) `Merry Christmas → Happy Holidays · guys → everyone · ASAP → by EOD if feasible`

## 변환 엔진

| 순서 | 엔진 | 비고 |
| --- | --- | --- |
| 1 | **룰 기반 리프레이밍 엔진** (기본) | `js/engine.js`. 한국어·영어 대상·이슈·영향·긴급도를 읽어 4톤 × 3강도를 만듭니다. 한국어↔영어 교차 변환(`reframeKoToEn`, `reframeEnToKo`)과 포용·문화 뉘앙스 사전을 포함합니다. 전부 브라우저 안에서 처리됩니다. |
| 2 | **내 AI 키 (선택, BYOK)** | `설정`에서 Gemini 또는 OpenAI 키를 넣으면 `AI로 다듬기` 버튼이 생깁니다. 키는 이 브라우저(`localStorage`)에만 저장되고, 버튼을 누를 때만 선택한 제공자에게 입력 문장과 함께 전송됩니다. |

## 파일

- `index.html` — 화면
- `css/style.css` — 흰색 `#FFFFFF` · 선 `#EAEAEA` · 차콜 `#111111` · Pretendard
- `js/engine.js` — 한국어·영어 완충 룰 엔진 + 뉘앙스 감지 + 교차 언어 변환
- `js/app.js` — 입력·출력 언어·강도·복사·설정·AI 호출
- `favicon.svg`

## 배포

GitHub Pages (`main` 브랜치 루트) — 빌드 불필요, 순수 HTML/CSS/JS.
