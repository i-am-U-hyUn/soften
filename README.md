# Soften — 비즈니스 완충 에디터

거칠게 던진 말을 **보내도 되는 비즈니스 문장**으로 바꿔 주는 웹앱. 한국어·영어 지원.
운영비 0원 · API 키 없이 브라우저에서 바로 동작합니다.

**라이브**: https://i-am-u-hyun.github.io/soften/

## 쓰는 법

1. `KO / EN` 토글로 화면 언어를 고릅니다. (고른 언어는 브라우저에 기억됩니다)
   - `KO`: 거친 한국어 → 한국어 비즈니스 문장
   - `EN`: 거친 영어 → 글로벌 비즈니스 영어 (한국어를 넣으면 영어로 완충, 한국어 화면에서 영어를 넣으면 자동으로 영어 톤)
2. 열린 편집 칸에 머릿속에 떠오른 대로 아무렇게나 적습니다. 어순이 뒤섞여도, 반말이어도 괜찮아요. 아래 밑줄 링크로 예시 문장을 바로 넣어 볼 수도 있습니다.
3. 원문에서 상대를 방어적으로 만들 수 있는 표현을 편집자의 표시(옅은 형광)로 짚고, 바로 아래 한 줄 메모로 다듬는 방향을 알려 줍니다.
   - 대상 지목 — 사람·팀을 직접 가리키는 표현 (`A가`, `김팀장님`, `John`)
   - 단정·감정 — 단정하거나 감정이 실린 표현 (`망함`, `late`, `ruined`)
   - 명령조 — 지시하는 말투 (`다시 해와`, `redo this`)
   - Nuance — 글로벌 비즈니스에서 다듬으면 좋은 표현 (`Merry Christmas` → `Happy Holidays`, `guys` → `everyone`, `ASAP` → `by EOD if feasible`, `manpower` → `headcount`)
4. **완충 강도**를 고릅니다: `담백` / `표준` / `완충` (`Direct` / `Standard` / `Diplomatic`)
5. 아래로 **네 가지 톤**의 문장이 괘선으로 나뉜 원고처럼 나옵니다. 각 줄 오른쪽 `복사` / `Copy` 링크로 바로 복사합니다.
   - ① Executive / Manager Update — 사실 · 영향 · 다음 단계, 탓하지 않음
   - ② Cross-Team / Peer Collab — 협업 요청 · 명확한 액션
   - ③ Client / External Email — 정중하고 책임감 있는 공식 표현
   - ④ 1:1 Feedback — 사람이 아니라 과정 · 기준 중심

## 변환 엔진

| 순서 | 엔진 | 비고 |
| --- | --- | --- |
| 1 | **룰 기반 리프레이밍 엔진** (기본) | `js/engine.js`. 한국어·영어 각각 대상·이슈(지연/오류/누락/미전달/비용/반대/품질/수정/마감/요청/긍정)·영향·긴급도를 읽어 4톤 × 3강도 문장을 만듭니다. 영어 엔진은 직역투가 아닌 실무 비즈니스 영어로 쓰며, 포용·문화 뉘앙스 사전(18종)으로 `Merry Christmas`, `guys`, `manpower`, `chairman`, `blacklist`, `master/slave`, `sanity check`, `blind spot`, `ASAP`, `you must`, `sorry to bother you`, `no problem` 같은 표현을 순화합니다. 전부 브라우저 안에서 처리되고 아무것도 전송하지 않습니다. |
| 2 | **내 AI 키 (선택, BYOK)** | 헤더 `설정`에서 Gemini 또는 OpenAI 키를 넣으면 `AI로 더 다듬기` 버튼이 생깁니다. 키는 이 브라우저(`localStorage`)에만 저장되고, 버튼을 누를 때만 입력한 문장과 함께 선택한 제공자에게 전송됩니다. 서버 없음. 영어 모드에서는 자연스러운 실무 영어와 포용·문화 뉘앙스 점검을 지시하는 영어 프롬프트를 보냅니다. |

## 파일

- `index.html` — 화면
- `css/style.css` — 따뜻한 종이 `#F6F4EF` · 잉크 `#1A1917` · 괘선 `#DDD8CE` · 딥 포레스트 `#1D4E3D` 한 점, 세리프(Newsreader / Noto Serif KR) + Pretendard
- `js/engine.js` — 한국어·영어 완충 룰 엔진 + 뉘앙스 감지
- `js/app.js` — 입력·언어 전환·강도·복사·설정·AI 호출
- `favicon.svg`

## 배포

GitHub Pages (`main` 브랜치 루트) — 빌드 불필요, 순수 HTML/CSS/JS.
