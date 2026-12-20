# 🏃 RUN CAL — 전국 러닝·마라톤 대회 캘린더

2026년 12월 말 ~ 2027년 상반기 국내 러닝·마라톤 대회 일정을 한 화면에서 보여 주는 **정적 웹사이트**입니다.
HTML/CSS/JS + JSON 데이터만으로 동작하며, 별도 서버·빌드 도구 없이 GitHub Pages / Cloudflare Pages / Netlify 등에 그대로 배포할 수 있습니다.

- **대회 데이터 기준일**: 2026-12-20 (KST)
- **수록 대회**: 39개 (접수중 18 · 접수예정 10 · 마감 7 · 미정 4)
- **개인정보·회사 정보 없음**: 사이트 어디에도 운영자 개인정보나 특정 기업 정보는 포함하지 않았습니다. (푸터·메타 정보의 사이트명 `RUN CAL` 은 가칭이므로 자유롭게 바꾸세요.)

---

## 1. 폴더 구조

```
marathon-calendar/
├─ index.html                 # 단일 페이지 (SEO 메타, 광고 슬롯, 필터 UI, JSON-LD 자동 주입 영역)
├─ css/styles.css             # 다크/라이트 테마 · 반응형 스타일
├─ js/app.js                  # 필터·검색·캘린더·상세 다이얼로그·D-day 계산 (바닐라 JS)
├─ data/
│  ├─ races.json              # ★ 대회 데이터 원본 (수정은 이 파일만)
│  ├─ races.data.js           # 자동 생성 — index.html 이 바로 읽는 JS 래퍼 (직접 수정 금지)
│  ├─ partners.json           # ★ 쿠팡 파트너스 준비물 링크/문구 설정
│  └─ partners.data.js        # 자동 생성
├─ scripts/
│  ├─ build.py                # 검증 + JS 래퍼/JSON-LD/sitemap/robots 생성
│  └─ qa_screenshot.py        # (개발용) headless 브라우저 렌더링·필터 동작 확인 + 스크린샷
├─ assets/
│  ├─ favicon.svg
│  └─ og-cover.png            # Open Graph 대표 이미지 (1200×630)
├─ sitemap.xml                # 자동 생성
├─ robots.txt                 # 자동 생성
├─ preview.png                # 대표 스크린샷 (데스크톱 다크)
├─ preview/                   # 추가 스크린샷 (캘린더·라이트·모바일·상세)
└─ README.md
```

---

## 2. 바로 미리 보기

```bash
cd web-tools/marathon-calendar
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000 접속
```

> `data/*.data.js` 가 함께 로드되므로 `index.html` 을 더블클릭(`file://`)으로 열어도 동작합니다.
> 다만 `fetch('data/races.json')` 폴백은 HTTP 환경에서만 동작하므로 로컬 확인은 HTTP 서버를 권장합니다.

---

## 3. 대회 데이터 구조 (`data/races.json`)

```jsonc
{
  "meta": {
    "title": "전국 러닝·마라톤 대회 캘린더",
    "period": "2026년 12월 말 ~ 2027년 6월",
    "updated_at": "2026-12-20",          // 기준일. 빌드하면 sitemap lastmod·화면 표시에 반영
    "timezone": "Asia/Seoul",
    "source_note": "…"
  },
  "races": [
    {
      "id": "seoul-marathon-2027",        // 고유 슬러그 (영문 소문자·숫자·하이픈)
      "name": "2027 서울마라톤 겸 제97회 동아마라톤",
      "date": "2027-03-21",               // YYYY-MM-DD, 미발표 대회는 "미정"
      "end_date": "2027-01-25",           // (선택) 여러 날짜 대회
      "date_text": "…",                   // (선택) date가 "미정"일 때 화면에 보여 줄 설명
      "region": "서울",                    // 광역 지역 (서울/경기/인천/강원/충남/전북/경북/…)
      "city": "서울(종로·송파)",            // 도시 표기
      "venue": "광화문광장 (10km는 잠실종합운동장)",
      "distances": ["Full", "10K"],       // Full · Half · 10K · 5K + 확장 거리(32K·31K·30K·3.5K·4K·6K 등), 미정은 ["미정"]
      "registration_status": "마감",        // 접수중 | 접수예정 | 마감 | 미정
      "registration_period": "2026.06.01 ~ 2026.06.04 (국내 접수 조기 매진)",  // 화면 표시용 문자열
      "registration_open": "2026-06-01",  // (선택) 접수 시작일 ISO — "접수 시작 D-n" 계산용
      "registration_close": "2026-06-04", // (선택) 접수 마감일 ISO — "접수 마감 D-n"·'접수 임박' 계산용
      "fee": "풀 150,000원 / 10K 100,000원 (일반 패키지)",
      "official_url": "https://seoul-marathon.com/",
      "note": "풀코스는 4시간 59분 59초 이내 공식 기록 제출자 대상…",
      "source_checked": "2026-12-20"      // 이 대회 정보를 공식 홈페이지와 대조한 날짜
    }
  ]
}
```

### 작성 원칙

1. **확인되지 않은 값은 추측하지 않습니다.** 날짜·접수기간·참가비가 공식 공지에 없으면 `"미정"` 또는 `"공식 홈페이지 확인"`으로 씁니다.
2. `registration_status` 는 아래 4가지 중 하나만 씁니다.

   | 값 | 의미 | 화면 표시 |
   |---|---|---|
   | `접수중` | 지금 신청 가능 | 초록 뱃지 · "접수 마감 D-n" / "선착순 접수 중" |
   | `접수예정` | 접수 시작일만 공지 | 주황 뱃지 · "접수 시작 D-n" |
   | `마감` | 정원 마감·기간 종료 | 빨강 뱃지 · "접수 마감됨" (카드 흐리게) |
   | `미정` | 접수 일정 공지 전 | 회색 뱃지 · "접수 일정 미정" |

3. `distances` 는 `Full`, `Half`, `10K`, `5K` 를 표준으로 하고, 30K·32K·3.5K·4K·6K 같은 거리도 그대로 넣을 수 있습니다. (21K 는 자동으로 `Half` 로 정규화)
4. `official_url` 은 반드시 `http://` 또는 `https://` 로 시작하는 공식 홈페이지·공식 접수처 주소를 넣습니다.
5. 대회가 취소되거나 일정이 바뀌면 **항목을 지우지 말고** 상태·날짜를 갱신하거나 `note` 에 사유를 적어 주세요.
6. 새 대회를 추가할 때는 목록 순서와 상관없이 `races` 배열에 넣으면 되고, 화면은 날짜순으로 자동 정렬합니다.

### 검증 항목 (`scripts/build.py --check`)

- 필수 필드 누락, `id` 중복·형식, 날짜 형식(`YYYY-MM-DD` 또는 `미정`), `end_date ≥ date`
- `registration_status` 허용 값, `distances` 허용 값, `official_url` 형식
- `registration_open/close` 형식 및 순서
- 기준일(`meta.updated_at`)보다 마감일이 지났는데 상태가 아직 `접수중`인 경우 → **경고**로 알려 주어 상태 갱신을 놓치지 않게 함

---

## 4. 매일 자동 업데이트 & 배포 가이드

### 4-1. 수동 갱신 3단계

```bash
# 1) data/races.json 수정 (및 필요 시 data/partners.json 수정)
# 2) 검증만 먼저
python3 scripts/build.py --check

# 3) 빌드 (races.data.js · partners.data.js · index.html JSON-LD/정적 목록 · sitemap.xml · robots.txt 갱신)
python3 scripts/build.py
```

`--site-url` 을 지정하면 sitemap·robots·canonical 에 쓸 도메인을 바꿀 수 있습니다.

```bash
python3 scripts/build.py --site-url https://내-마라톤-캘린더.pages.dev
```

> 도메인을 확정하면 `index.html` 의 `canonical`, `og:url`, `og:image`, `twitter:image` 안의
> `https://minsuk6474-tech.github.io/marathon-calendar` 도 같은 주소로 한 번에 바꿔 주세요.

### 4-2. GitHub Actions 로 매일 자동 갱신 (선택)

GitHub 저장소에 아래 파일을 두면, 매일 오전 6시(KST)에 `data/races.json` 변경 여부를 확인해 자동으로 검증·빌드·커밋합니다.
(데이터 수집 에이전트가 `data/races.json` 을 커밋하면 이 워크플로가 사이트 산출물을 최신으로 맞춰 줍니다.)

```yaml
# .github/workflows/update-calendar.yml
name: update-marathon-calendar
on:
  push:
    paths: ["web-tools/marathon-calendar/data/races.json", "web-tools/marathon-calendar/data/partners.json"]
  schedule:
    - cron: "0 21 * * *"   # 매일 06:00 KST (UTC 21:00)
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest
    permissions: { contents: write }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.x" }
      - name: Validate + build
        working-directory: web-tools/marathon-calendar
        run: |
          python3 scripts/build.py --site-url https://내-도메인.com
      - name: Commit generated files
        run: |
          git config user.name "runcall-bot"
          git config user.email "actions@users.noreply.github.com"
          git add web-tools/marathon-calendar
          git diff --cached --quiet || git commit -m "chore: update marathon calendar data"
          git push
```

### 4-3. 즉시 배포 (GitHub Pages / Cloudflare Pages)

- **GitHub Pages**: 저장소 → Settings → Pages → Source `Deploy from a branch` → 브랜치 선택 후 폴더를 `/web-tools/marathon-calendar` 로 지정(또는 저장소 루트에 이 폴더 내용을 배치).
- **Cloudflare Pages**: Pages → Connect to Git → 저장소 선택 → Build command 비움, Output directory `web-tools/marathon-calendar`.
- **Netlify / Vercel**: 정적 호스팅으로 폴더만 배포하면 됩니다. (서버 런타임 불필요)

---

## 5. 기능 안내

| 기능 | 위치 | 설명 |
|---|---|---|
| 월별·지역별·종목·접수상태 필터 | 상단 필터 패널 | 칩 클릭, 종목은 다중 선택, '접수중만 보기' 스위치 |
| 키워드 검색 | 필터 패널 상단 | 대회명·도시·장소·메모·참가비·종목명 대상 (예: `울산`, `벚꽃`, `4월`) |
| 리스트 / 캘린더 뷰 | 검색창 우측 | 월별 캘린더 그리드(2027.01~06) — 대회명 클릭 시 상세 |
| D-day · 접수 카운트다운 | 카드 좌측/우측 | KST 기준 오늘 날짜로 자동 계산 (정적 사이트이므로 방문자 기기 시계 기준) |
| 상세 다이얼로그 | 카드 클릭 | 장소·접수기간·참가비·메모·공식 접수처·대회별 추천 준비물·정보 복사 |
| 필터 공유 URL | 자동 | 필터 상태가 `#q=…&region=울산&open=1` 형태로 주소에 반영 |
| 다크/라이트 테마 | 우측 상단 테마 버튼 | 기본은 시스템 설정(auto), 클릭 시 수동 전환(로컬 저장) |

---

## 6. 수익화 영역

### 6-1. Google AdSense (광고 슬롯 3곳)

`index.html` 안에 주석으로 표시된 3곳이 광고 자리입니다. 현재는 점선 플레이스홀더가 보입니다.

| 슬롯 | 위치 | 주석 키워드 |
|---|---|---|
| 상단 배너 | 히어로 아래 | `[광고 슬롯 1]` |
| 중단 배너 | 대회 목록과 준비물 사이 | `[광고 슬롯 2]` |
| 하단 배너 | 준비물 섹션 아래 | `[광고 슬롯 3]` |

적용 순서:
1. AdSense 승인 후 `<head>` 안 주석(`[애드센스]`)에 있는 `adsbygoogle.js` 스크립트를 실제 퍼블리셔 ID로 넣습니다.
2. 각 슬롯의 `<div class="ad-slot ad-placeholder" …>…</div>` 를 지우고, 그 안의 주석 처리된 `<ins class="adsbygoogle" …>` + `<script>` 두 줄을 주석 해제해 넣습니다. `data-ad-slot` 값은 AdSense에서 만든 광고 단위 ID로 바꿉니다.
3. (권장) 루트에 `ads.txt` 를 추가: `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`

### 6-2. 쿠팡 파트너스 준비물 링크 (`data/partners.json`)

- 준비물 6종(러닝화·기능성 양말·에너지젤·보호대·러닝 벨트·동계 장갑)이 `data/partners.json` 의 `items` 에 분리되어 있습니다.
- 각 항목의 `"url": ""` 에 쿠팡 파트너스에서 발급받은 링크(`https://link.coupang.com/a/…`)를 넣고 `python3 scripts/build.py` 를 실행하면:
  - 준비물 섹션 버튼이 `쿠팡에서 ○○ 보기 ↗` 링크로 활성화되고 (`rel="nofollow sponsored noopener"`),
  - 대회 상세 다이얼로그의 **"이 대회 추천 준비물"** 에도 해당 종목(Full·Half·10K·5K)에 맞는 항목만 자동으로 노출됩니다.
- `url` 이 비어 있으면 "파트너스 링크 준비 중"으로 표시되어 깨진 링크가 생기지 않습니다.
- 필수 고지 문구(`meta.disclosure`)는 푸터와 준비물 섹션에 모두 표시됩니다.
  - "이 사이트는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다."
- 쿠팡 파트너스 운영 정책상 **대가성 문구를 숨기거나 축소하지 마세요.**

---

## 7. SEO · 검색 등록

이미 포함된 것:
- `<title>`, `meta description`, `meta keywords`, `canonical`, `robots`
- Open Graph / Twitter Card 메타 + `assets/og-cover.png` (1200×630)
- **JSON-LD 구조화 데이터**(`ItemList` + 대회별 `SportsEvent`, `build.py` 가 자동 생성)
- `<noscript>` 정적 대회 목록 (JS 없이도 크롤러가 일정 텍스트를 읽을 수 있음)
- `sitemap.xml`, `robots.txt`
- 시맨틱 HTML(`header/main/section/article/dialog`)·접근성(스킵 링크, aria-label, 키보드 조작)

도메인 확정 후 할 일:
1. `index.html` 의 `https://minsuk6474-tech.github.io/marathon-calendar` 를 실제 도메인으로 일괄 치환합니다.
2. `python3 scripts/build.py --site-url https://실제도메인` 실행 → sitemap·robots 갱신.
3. **Google Search Console** 에서 사이트 등록 후 `sitemap.xml` 제출.
4. **네이버 서치어드바이저** 에서 사이트 등록(소유 확인 메타태그를 `<head>` 에 추가) 후 사이트맵 제출.
5. (선택) 다음/카카오 등 검색엔진에도 동일하게 등록.

---

## 8. 렌더링·동작 자동 점검 (개발용)

```bash
pip install playwright && playwright install chromium   # 최초 1회
python3 scripts/qa_screenshot.py
```

이 스크립트는 로컬 HTTP 서버를 띄우고 headless Chromium 으로:
- 카드 39개 렌더링, '접수중만 보기' = 18개, 지역 '울산' = 3개, 'Full' = 11개, '접수예정' = 10개 확인
- 키워드 검색, 상세 다이얼로그, 캘린더 뷰(7개월 블록) 전환 확인
- 모바일 390px 가로 오버플로 0 확인
- `preview.png` 및 `preview/*.png` 스크린샷 저장

> 이 환경에서 Chromium 이 `libnspr4.so` 를 찾지 못하면, 번들 라이브러리 경로를 지정해 실행합니다.
> `LD_LIBRARY_PATH=<libnspr4.so 가 있는 경로> python3 scripts/qa_screenshot.py`
> (QA 스크립트는 선택 사항이며, 사이트 배포에는 필요 없습니다.)

---

## 9. 데이터 출처와 주의사항

- 2026-12-20 기준으로 각 대회 공식 홈페이지·공식 접수처와 러닝온(runningon.co.kr), 런파인더, 런톡, 각 대회 등록 정보를 대조해 정리했습니다.
- 대회별 `source_checked` 에 대조 날짜를 남겨 두었습니다.
- 접수 상태·마감일은 **매일 바뀔 수 있습니다.** 특히 `registration_close` 가 지난 `접수중` 대회는 `build.py --check` 경고를 보고 상태를 갱신해 주세요.
- 공식 발표 전 대회(예: 경주벚꽃마라톤, 서울하프마라톤, 제주MBC 국제평화마라톤 등)는 `"미정"`으로 표시하며, 개최일이 공식 확정되면 해당 항목의 `date`·`registration_status`·`registration_period`·`fee` 를 채우고 `date_text` 를 지웁니다.
- 이 사이트는 대회 주최 측과 공식 관계가 없으며, 참가 신청은 각 대회 공식 접수처에서 직접 진행합니다.
