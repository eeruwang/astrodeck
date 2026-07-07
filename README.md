# 🚀 AstroDeck — 연합우주 다중 계정 통합 관제 센터

**AstroDeck**은 우주선처럼 빠르고 안전한 Mastodon, Misskey, Firefish, Pixelfed, Pleroma 등 연합우주(Fediverse)의 다중 계정 통합 관제 및 동시 배포 센터(Multi-Publisher Deck Client)입니다.

이 앱은 사용자의 민감한 액세스 토큰과 데이터가 외부 서버에 절대 전송되거나 저장되지 않도록 철저히 오프라인 우선(Offline-First) 및 브라우저 로컬 저장소(localStorage) 기반으로 설계되었습니다.

---

## ✨ 핵심 기능
- **다중 계정 동시 배포**: 여러 연합우주 계정을 등록하고, 한 번의 클릭으로 모든 채널에 글을 동시에 게시하거나 개별 채널을 실시간 제어할 수 있습니다.
- **다중 열(Multi-Column) 관제 덱**: 트위터덱(TweetDeck) 스타일의 깔끔한 가로 및 세로 배치 그리드를 통해 타임라인, 알림, 로컬/연합 타임라인을 한눈에 모니터링합니다.
- **인스턴스 플랫폼 자동 감지**: URL만 입력하면 Mastodon인지 Misskey 계열인지 인텔리전트하게 자동 감지하여 최적의 API 규격을 매핑합니다.
- **안전한 로컬 영속성**: 계정 정보와 사용자 정의 레이아웃 덱 구조는 전적으로 사용자의 기기 브라우저(`localStorage`)에 안전하게 암호화 보존됩니다.

---

## 🛠️ 아키텍처 및 데이터베이스(DB) 필요 여부

AstroDeck은 **서버 데이터베이스(DB)를 전혀 사용하지 않는 독립형(Zero-Database) 아키텍처**입니다.

### ❓ 데이터베이스(DB)가 필요한가요?
> **아닙니다. 데이터베이스가 전혀 필요하지 않습니다!**
- 모든 계정 정보, API 액세스 토큰, 커스텀 칼럼(덱) 레이아웃, 작성 중인 임시보관 글은 오직 **사용자 브라우저의 로컬 스토리지(`localStorage`)**에만 저장됩니다.
- 서버 측(NodeJS/Express) 백엔드는 사용자가 입력한 인스턴스의 API 사양을 미리 조회하여 플랫폼 종류(Mastodon / Misskey / Pleroma 등)를 파악해 주는 **초경량 프록시 API 하나(`detect-platform`)만 담당**합니다.
- 따라서 서버에 유출되거나 해킹될 위험이 있는 중앙 집중식 데이터베이스가 애초에 존재하지 않아 극도로 안전합니다.

---

## 🌐 Cloudflare Workers / Pages 배포 방법

AstroDeck은 정적 자산(Vite)과 서버리스 함수(Cloudflare Pages Functions 또는 Workers)의 조합으로 Cloudflare 인프라에 **100% 무료**로 배포할 수 있습니다. 

정적 파일 호스팅과 서버리스 API를 동시에 결합하여 관리할 수 있는 **Cloudflare Pages** 배포 방식을 가장 권장합니다.

### 1. 사전 준비 (Prerequisites)
로컬 환경에 Cloudflare 개발 도구인 `wrangler`가 설치되어 있어야 합니다.
```bash
# Wrangler CLI 글로벌 설치
npm install -g wrangler

# Cloudflare 계정 로그인
wrangler login
```

### 2. 빌드 실행
Vite 빌드를 실행하여 배포 가능한 정적 자산을 생성합니다.
```bash
npm run build
```
빌드가 완료되면 프로젝트 루트에 `dist/` 폴더가 생성되며, 여기에 최적화된 프론트엔드 정적 파일들이 포함됩니다.

### 3. Cloudflare Pages로 정적 웹 배포
`dist/` 디렉토리를 Cloudflare Pages로 직접 업로드합니다.
```bash
wrangler pages deploy dist --project-name=astrodeck
```
명령어를 실행하면 고유한 `*.pages.dev` 주소가 즉시 생성되어 전 세계 에지(Edge) 네트워크에서 초고속으로 다운로드됩니다.

### 4. 인스턴스 자동 감지 API 프록시 구성 (선택 사항)
서버리스 함수(Functions)를 활용해 인스턴스 자동 감지 API(`detect-platform`)를 Pages에 결합하려면 프로젝트 루트에 `functions/` 디렉토리를 만들고 다음과 같이 API 라우터를 작성하면 됩니다.

**`functions/api/detect-platform.js` 생성:**
```javascript
export async function onRequest(context) {
  const { searchParams } = new URL(context.request.url);
  const instance = searchParams.get('instance');

  if (!instance) {
    return new Response(JSON.stringify({ error: 'Instance query missing' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // 1. 프로토콜 포함 및 정규화
  let cleanInstance = instance.trim();
  if (!/^https?:\/\//i.test(cleanInstance)) {
    cleanInstance = 'https://' + cleanInstance;
  }
  
  try {
    const parsed = new URL(cleanInstance);
    cleanInstance = `${parsed.protocol}//${parsed.host}`;
  } catch (e) {
    cleanInstance = cleanInstance.replace(/\/+$/, '');
  }

  try {
    // 2. Mastodon API 테스트
    const mastoRes = await fetch(`${cleanInstance}/api/v1/instance`);
    if (mastoRes.ok) {
      return new Response(JSON.stringify({ platform: 'mastodon' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 3. Misskey API 테스트
    const misskeyRes = await fetch(`${cleanInstance}/api/meta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (misskeyRes.ok) {
      return new Response(JSON.stringify({ platform: 'misskey' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    
    return new Response(JSON.stringify({ platform: 'unknown' }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Failed to connect', details: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
```

이렇게 구성하면 별도의 유료 인프라나 Node 서버 없이도 **Vite SPA + Cloudflare Functions 에지 컴퓨팅** 조합으로 완벽하고 빠른 다중 계정 덱을 구동할 수 있습니다!

---

## 💻 로컬 개발 서버 실행 방법

로컬에서 전체 기능을 테스트하려면 기존에 제공되는 Node.js 개발 서버를 사용하세요:

```bash
# 의존성 패키지 설치
npm install

# 로컬 개발 서버 실행 (프록시 API 및 Vite 미들웨어 포함)
npm run dev
```
로컬 브라우저에서 `http://localhost:3000`에 접속하여 자유롭게 연합우주 관제 실습을 하실 수 있습니다.

---

## 🎨 아이콘 및 UI 디자인 에셋

AstroDeck은 세련되고 세밀한 우주선 심볼 테마 디자인을 도입하여 심미적인 완성도를 가집니다:
- **로고 이미지**: `/src/assets/images/` 디렉토리 내에 고유 우주선 엠블럼 에셋(`astrodeck_logo_1783422659695.jpg`)을 탑재하였습니다.
- **코스믹 슬레이트 테마**: 우주 테마를 연상하는 오렌지빛 메인 포인트 컬러와 깊은 네이비, 차콜 그레이의 고대비 텍스트 조합을 사용하여 우수한 가독성과 우주 관제 센터에 어울리는 강렬하고 모던한 감각을 제공합니다.
