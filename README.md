# Korea SOS — 외국인 관광객 첫날 도우미

**목표:** 한국 도착 첫날, 말이 안 통해도 막히지 않는다.

## 페이지
| 파일 | 내용 |
|---|---|
| `index.html` | 홈: 언어 선택(10개) + 서비스 한 줄 설명 + 기능 3개 |
| `interpret.html` | 🗣️ AI 요약 통역: 내 언어(음성/텍스트) → 한국어 요약 → 직원에게 전체 화면 → 직원 답(음성/텍스트/빠른 답) → 내 언어로 번역 + 할 일 + 한국어 고유명사 |
| `help.html` | 🆘 막혔어요: 자주 쓰는 질문 카드 17개(5개 분류, 빈칸 카드) + AI 도우미 채팅 → 안 되면 통역 페이지로 |
| `firstday.html` | 🗓️ 첫날 순서: 질문 4개 → 내 언어로 된 타임라인 |
| `about.html` | ℹ️ 서비스 소개 |

언어: 简体中文 · 日本語 · English · 繁體中文 · Tiếng Việt · ไทย · Bahasa Indonesia · Bahasa Melayu · Русский · Español

## 폴더 구조
```
public/            화면 (Vercel이 그대로 서비스)
  common.js        공용: 언어, 상단 바, API 호출, 음성 입력, 직원용 전체 화면 카드
  i18n/*.json      언어별 화면 글자 (en.json이 기준, 키는 모두 같음)
api/               Vercel 서버리스 함수 (Gemini API 호출, API 키는 여기서만 사용)
  chat.js  interpret.js  plan.js
lib/
  ai.js            Gemini 호출 공용 코드 (모델, JSON 출력 형식, 한도 초과 시 두 번째 모델로 재시도)
  knowledge.js     팀이 검증한 여행 정보 — AI는 이 안에서만 답함
```

## 배포 (GitHub → Vercel)
1. GitHub에서 새 저장소 생성 → **uploading an existing file** → 이 폴더의 `api`, `lib`, `public` 폴더와 `package.json`, `README.md`를 끌어다 놓고 Commit
2. https://vercel.com → **Add New → Project** → 저장소 Import (Framework Preset: **Other**, 나머지 기본값)
3. **Environment Variables**에 `GEMINI_API_KEY` 추가 (Google AI Studio → Get API key, 결제 정보 등록 없이 무료 등급) → **Deploy**
4. 배포 주소에서 확인: 통역 1회, 채팅 1회, 첫날 순서 1회
   - 페이지가 404면: Project Settings → Build & Output → Output Directory를 `public`으로 지정 후 Redeploy
   - 답변 오류가 나면: Vercel → Deployments → 최신 배포 → Logs에서 `Gemini ...` 줄 확인
   - 이후 GitHub에서 파일을 고치면 Vercel이 자동으로 다시 배포해요.

모델 (선택): 기본 `gemini-3.8-flash`, 한도 초과(429) 시 `gemini-3.6-flash`로 재시도. 바꾸려면 환경변수 `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`

### 무료 등급 주의
- 분당·하루 요청 수 제한이 있어요 (AI Studio에서 확인). 시연 직전에 테스트를 너무 많이 하지 마세요.
- 무료 등급에서는 입력 내용이 Google 제품 개선에 사용될 수 있어요. 개인정보는 입력하지 않도록 안내하세요.

## 고칠 곳
- 여행 정보: `lib/knowledge.js` — **발표 전 공식 출처로 확인** 후 `LAST_CHECKED` 날짜 수정
- 자주 쓰는 질문 카드 (한국어): `public/help.js`의 `CARDS` / 뜻: `public/i18n/*.json`의 `card.*`
- 직원 빠른 답 버튼: `public/common.js`의 `STAFF_REPLIES` / 뜻: `staff.*`
- 언어 추가: `public/i18n/<코드>.json` 추가 + `common.js`의 `LANGS`에 한 줄

## API가 안 될 때 (발표 대비)
- 채팅의 빠른 질문 4개와 첫날 순서는 저장된 예시 답변을 "sample answer" 표시와 함께 보여줌
- 자주 쓰는 질문 카드와 직원 빠른 답 버튼은 AI 없이 항상 동작

## 음성
- 브라우저 내장 음성 인식 사용 (Chrome, iOS Safari). 지원 안 되면 🎤 버튼이 숨겨지고 텍스트 입력만 보임
- HTTPS에서만 마이크 사용 가능 (Vercel 주소는 HTTPS)
- 대화 내용은 저장하지 않음
