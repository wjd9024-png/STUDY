# Vue Router

> 2026.12.03 · SPA에서 URL에 따라 화면(컴포넌트) 바꾸기

## 1. Routing & SPA

- **Routing**: URL에 따라 보여줄 화면을 정하는 것
- SSR은 URL마다 서버가 새 HTML을 보내 줌 → 페이지 전체가 새로고침
- SPA는 HTML이 하나뿐 → **클라이언트(브라우저)에서 URL에 맞는 컴포넌트를 갈아끼움** (CSR)
- 라우팅이 없으면 URL이 바뀌지 않아서 뒤로가기, 즐겨찾기, 링크 공유가 안 된다

```bash
npm create vue@latest   # Router 옵션 Yes 선택
```

## 2. 기본 구조

```
src/
├─ router/index.js   ← 경로(path)와 컴포넌트 매핑
├─ views/            ← RouterView에 들어가는 "페이지" 컴포넌트 (XxxView.vue)
└─ components/       ← 페이지 안에서 쓰는 일반 컴포넌트
```

### RouterLink & RouterView

```vue
<template>
  <nav>
    <RouterLink to="/">Home</RouterLink>
    <RouterLink to="/about">About</RouterLink>
  </nav>
  <RouterView />   <!-- URL에 맞는 컴포넌트가 여기에 렌더링 -->
</template>

<script setup>
import { RouterLink, RouterView } from 'vue-router'
</script>
```

| | 역할 |
|---|---|
| `RouterLink` | `<a>` 태그처럼 보이지만 **페이지를 새로 요청하지 않고** URL만 변경 |
| `RouterView` | 현재 URL에 매칭된 컴포넌트를 보여주는 자리 |

- 그냥 `<a href="/about">`를 쓰면 클릭할 때마다 **문서 전체를 다시 요청** (Network 탭에서 확인 가능)

### router/index.js

```js
import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),  // # 없는 주소
  routes: [
    { path: '/', name: 'home', component: HomeView },
    {
      path: '/about',
      name: 'about',
      component: () => import('../views/AboutView.vue'),  // Lazy Loading
    },
  ],
})

export default router
```

- **Lazy Loading**: `() => import(...)` → 처음 방문할 때 파일을 내려받음 (첫 로딩이 가벼워짐)

### 새 페이지 추가 순서

1. `views/MyVue.vue` 만들기
2. `index.js`의 `routes`에 `{ path: '/myvue', name: 'myvue', component: MyVue }` 추가
3. `App.vue`에 `<RouterLink to="/myvue">` 추가

## 3. Named Routes

경로에 이름을 붙여서 문자열 대신 **이름으로 이동**.

```vue
<RouterLink :to="{ name: 'home' }">Home</RouterLink>
<RouterLink :to="{ name: 'about' }">About</RouterLink>
```

- 객체를 넘기므로 `:to` (v-bind) 필수!
- 장점: path가 바뀌어도 링크를 일일이 고칠 필요가 없음

## 4. Dynamic Route Matching

URL 일부를 변수로 받기 → `:` 로 매개변수(params) 표시.

```js
{ path: '/user/:id', component: UserView }
```

```vue
<!-- App.vue -->
<RouterLink :to="{ name: 'user', params: { id: userId } }">User</RouterLink>

<script setup>
const userId = ref(1)
</script>
```

### params 꺼내기

```vue
<template>
  <h2>{{ $route.params.id }}번 User 페이지</h2>   <!-- 템플릿: $route -->
</template>

<script setup>
import { useRoute } from 'vue-router'
const route = useRoute()                           // script: useRoute()
const userId = ref(route.params.id)
</script>
```

- `$route.params` → `{ "id": "1" }` (값은 **문자열**)

## 5. Nested Routes

컴포넌트 안에 또 `RouterView`를 두고 하위 경로를 연결.

```js
{
  path: '/user/:id',
  component: UserView,
  children: [
    { path: '', name: 'user', component: UserProfile },            // /user/1
    { path: 'profile', name: 'userProfile', component: UserProfile }, // /user/1/profile
    { path: 'post', name: 'userPost', component: UserPost },        // /user/1/post
  ],
},
```

```vue
<!-- UserView.vue -->
<RouterLink :to="{ name: 'userProfile' }">Profile</RouterLink>
<RouterLink :to="{ name: 'userPost' }">Post</RouterLink>
<hr>
<RouterView />   <!-- 자식 컴포넌트가 여기 렌더링 -->
```

- children의 path는 **앞에 `/`를 붙이지 않음** (붙이면 루트 기준 절대경로가 됨)
- `params`를 생략하면 **현재 route의 params(:id)를 그대로 사용**
- `name`은 부모가 아니라 **빈 경로(`''`) 자식에게** 둠 → 부모에 두면 그 이름으로 이동할 때 빈 경로 자식이 렌더링되지 않음

## 6. Programmatic Navigation

`RouterLink` 대신 **JS 코드로 이동** → `useRouter()`

```js
import { useRouter } from 'vue-router'
const router = useRouter()

const goHome = function () {
  router.push({ name: 'home' })
  // router.replace({ name: 'home' })
}
```

| 메서드 | 동작 | 뒤로가기 |
|---|---|---|
| `router.push()` | history에 새 기록 **추가** (= `RouterLink`) | 이전 페이지로 돌아감 |
| `router.replace()` | 현재 기록을 **교체** | 이전 페이지로 못 돌아감 |

> `useRoute()` = 현재 경로 **정보 읽기** / `useRouter()` = 페이지 **이동하기**

## 7. Navigation Guard

이동을 **허용하거나 막거나 다른 곳으로 보내는** 기능.

- 반환값: 없음/`undefined` → 통과, `false` → 취소, `{ name: '...' }` → 그 경로로 리다이렉트
- `to`: 이동할 경로 / `from`: 현재 경로

### 7-1. Globally Guard — `router.beforeEach`

모든 이동 직전에 실행 (index.js).

```js
router.beforeEach((to, from) => {
  const isAuthenticated = false

  if (!isAuthenticated && to.name !== 'login') {
    console.log('로그인이 필요합니다')
    return { name: 'login' }
  }
})
```

- `to.name !== 'login'` 조건이 없으면 login으로 가는 이동도 다시 막혀서 **무한 리다이렉트**

### 7-2. Per-route Guard — `beforeEnter`

특정 경로에 **들어갈 때만** 실행. (params/query만 바뀔 때는 실행 X)

```js
{
  path: '/login',
  name: 'login',
  component: LoginView,
  beforeEnter: (to, from) => {
    const isAuthenticated = false
    if (isAuthenticated) {
      console.log('이미 로그인 되어있습니다.')
      return { name: 'home' }
    }
  },
},
```

### 7-3. In-component Guard

컴포넌트 안에서 사용.

```js
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'

// 현재 페이지를 떠나기 전
onBeforeRouteLeave((to, from) => {
  const answer = window.confirm('정말 떠나실 건가요?')
  if (answer === false) {
    return false
  }
})

// 같은 라우트에서 params만 바뀔 때 (/user/1 → /user/100)
onBeforeRouteUpdate((to, from) => {
  userId.value = to.params.id
})
```

#### ⚠️ 왜 onBeforeRouteUpdate가 필요할까?

- `/user/1` → `/user/100` 이동 시 같은 `UserView` 컴포넌트가 **재사용**됨 → `setup`이 다시 실행되지 않음
- `ref(route.params.id)`는 **처음 값만 복사**한 것 → URL이 바뀌어도 그대로 `1`
- 해결: `onBeforeRouteUpdate`에서 `to.params.id`로 갱신
  (또는 `const userId = computed(() => route.params.id)` / 템플릿에서 `$route.params.id` 직접 사용)

### 가드 정리

| 종류 | 위치 | 실행 시점 |
|---|---|---|
| `router.beforeEach` | router/index.js | 모든 이동 |
| `beforeEnter` | 각 route 객체 | 해당 경로 진입 시 |
| `onBeforeRouteLeave` | 컴포넌트 | 현재 경로를 떠날 때 |
| `onBeforeRouteUpdate` | 컴포넌트 | 같은 컴포넌트에서 params 변경 시 |
