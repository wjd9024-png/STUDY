# Single-File Components (SFC)

> 2026.12.01 · NPM + Vite 프로젝트로 컴포넌트 개발

## 1. Component

재사용 가능한 UI 조각. 웹 페이지를 **독립적인 부분으로 나누어** 각각 관리하고, 트리 구조로 조합한다.

```
App.vue
└── MyComponent.vue
    └── MyComponentItem.vue
```

## 2. SFC (Single-File Component)

컴포넌트의 **템플릿 · 로직 · 스타일을 하나의 `.vue` 파일**에 캡슐화한 형식.

```vue
<template>
  <div class="greeting">{{ msg }}</div>
</template>

<script setup>
import { ref } from 'vue'
const msg = ref('Hello World!')
</script>

<style scoped>
.greeting { color: red; }
</style>
```

| 블록 | 개수 | 역할 |
|---|---|---|
| `<template>` | 최대 1개 | HTML 구조 |
| `<script setup>` | 최대 1개 | JavaScript 로직 (setup 함수로 컴파일) |
| `<style scoped>` | 여러 개 가능 | CSS, `scoped`면 현재 컴포넌트에만 적용 |

- `<script setup>`에서는 최상위 변수·함수·import를 **return 없이** 템플릿에서 바로 사용할 수 있다.
- SFC는 브라우저가 직접 이해하지 못하므로 **빌드 도구(Vite)** 로 컴파일한다.

## 3. Vite & 프로젝트 생성

**Vite**: 빠르고 가벼운 프론트엔드 빌드 도구 (개발 서버 + 번들링)

```bash
npm create vue@latest   # 프로젝트 생성
cd vue-project
npm install             # package.json의 의존성 설치 → node_modules
npm run dev             # 개발 서버 실행
```

### NPM / Node.js
- **Node.js**: 브라우저 밖에서 JavaScript를 실행하는 환경
- **NPM**: Node 패키지 관리자
- `node_modules`는 용량이 크므로 **git에 올리지 않는다** (`.gitignore`), `package.json`으로 언제든 재설치 가능
- `package-lock.json`: 설치된 정확한 버전을 기록

### 프로젝트 구조

| 경로 | 역할 |
|---|---|
| `index.html` | 앱의 진입 HTML (`<div id="app">`) |
| `src/main.js` | `createApp(App).mount('#app')` |
| `src/App.vue` | 최상위 루트 컴포넌트 |
| `src/components/` | 하위 컴포넌트 |
| `src/assets/` | 정적 자원 (CSS, 이미지) |
| `public/` | 빌드 시 그대로 복사되는 파일 (favicon) |
| `vite.config.js` | Vite 설정 (`@` → `src` 경로 별칭) |

### Module & Bundler
- 기능별로 나눈 파일을 **모듈**이라 하며, 모듈 간 의존성이 복잡해지면 관리가 어렵다.
- **Bundler**(Vite 내부: Rollup/esbuild)가 의존성을 해석해 하나의 결과물로 묶는다.

## 4. 컴포넌트 사용하기

1. 컴포넌트 파일 생성
2. 부모에서 `import`
3. 템플릿에서 태그로 사용

```vue
<!-- App.vue -->
<template>
  <h1>App.vue</h1>
  <MyComponent />
  <MyComponent />   <!-- 여러 번 재사용 가능 -->
</template>

<script setup>
import MyComponent from './components/MyComponent.vue'
</script>
```

```vue
<!-- MyComponent.vue -->
<template>
  <div>
    <h2>MyComponent</h2>
    <MyComponentItem />
  </div>
</template>

<script setup>
import MyComponentItem from '@/components/MyComponentItem.vue'
</script>
```

- `@`는 `src/`를 가리키는 경로 별칭
- 컴포넌트 이름은 **PascalCase** (`MyComponent.vue`)

## 5. 추가 개념

- **Template Refs**: `ref` 속성으로 DOM 요소에 직접 접근 (`TemplateRefInput` 예제 — 마운트 후 input에 focus)
- **Virtual DOM**: 메모리 상의 가상 DOM을 비교(diff)하여 바뀐 부분만 실제 DOM에 반영 → 직접 DOM 조작은 지양
- **Composition API vs Option API**: 이 과정은 `<script setup>` 기반 Composition API 사용

---

## 핵심 정리

| 개념 | 핵심 내용 |
|---|---|
| Component | 재사용 가능한 UI 조각 |
| SFC | template + script + style을 하나의 `.vue`에 |
| `<script setup>` | return 없이 템플릿에서 사용 |
| `scoped` | 스타일을 현재 컴포넌트로 한정 |
| Vite | 개발 서버 + 빌드 도구 |
| NPM | 패키지 관리, `node_modules`는 git 제외 |
| `@` | `src/` 경로 별칭 |

> **오늘의 핵심:** 화면을 컴포넌트 단위로 쪼개고, 각 컴포넌트는 자기 구조·로직·스타일을 한 파일에 가진다.
