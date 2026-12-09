# Vue with DRF — 인증(Authentication)

> 2026.12.09 · dj-rest-auth 토큰 인증으로 회원가입·로그인·로그아웃 만들고, Vue에서 토큰 실어 보내기 + 라우터 가드

## 1. 전체 흐름

```
[Vue]  회원가입/로그인 폼 ──POST──▶ [DRF] /accounts/signup/ , /accounts/login/
                         ◀── { "key": "<토큰>" } ──
       Pinia store에 token 저장 (persist → localStorage)

[Vue]  게시글 요청 + 헤더 Authorization: Token <토큰> ──▶ [DRF] TokenAuthentication
                                                           → request.user 확인
                                                           → IsAuthenticated 통과/401
```

- 세션·쿠키 대신 **토큰**을 쓰는 이유: 서버(8000)와 클라이언트(5173)가 분리돼 있어서, 요청마다 "나 누구야"를 헤더로 직접 보내는 방식이 편하다
- 로그인 성공 응답의 `res.data.key`가 토큰

## 2. 서버 설정 (DRF + dj-rest-auth)

```bash
pip install dj-rest-auth "dj-rest-auth[with_social]"   # allauth 함께 설치
```

```python
# settings.py
INSTALLED_APPS = [
    'articles',
    'accounts',
    'rest_framework',
    'rest_framework.authtoken',     # 토큰 테이블
    'dj_rest_auth',                 # 로그인/로그아웃 API
    'corsheaders',
    'django.contrib.sites',
    'allauth',
    'allauth.account',
    'allauth.socialaccount',
    'dj_rest_auth.registration',    # 회원가입 API
    ...
]

SITE_ID = 1

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework.authentication.TokenAuthentication',   # "Token xxx" 헤더 해석
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.AllowAny',                 # 기본은 다 허용, view별로 제한
    ],
}

MIDDLEWARE = [
    ...
    'allauth.account.middleware.AccountMiddleware',
]
```

```python
# my_api/urls.py
urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/v1/', include('articles.urls')),
    path('accounts/', include('dj_rest_auth.urls')),                       # login/ logout/ user/ ...
    path('accounts/signup/', include('dj_rest_auth.registration.urls')),   # 회원가입
]
```

| URL | 요청 | 보내는 데이터 |
|---|---|---|
| `/accounts/signup/` | POST | `username`, `password1`, `password2` (+ 커스텀 필드) |
| `/accounts/login/` | POST | `username`, `password` → 응답 `{ key }` |
| `/accounts/logout/` | POST | 헤더에 토큰 |

- `accounts/`는 **URL 앞부분일 뿐**, Django 앱 폴더 `accounts/`가 꼭 있어야 하는 건 아니다 (과제 9-2: 백엔드에 accounts 앱 없이도 동작)
- 설정 후 **반드시 `python manage.py migrate`** — 안 하면 `authtoken`, `sites`, `account` 테이블이 없어서 회원가입 시 **500** (`no such table`)

## 3. 게시글에 작성자(user) 연결

```python
# articles/models.py
class Article(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    title = models.CharField(max_length=100)
    ...
```

```python
# articles/serializers.py
class ArticleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Article
        fields = '__all__'
        read_only_fields = ('user',)     # 클라이언트가 안 보내도 검증 통과
```

```python
# articles/views.py
from rest_framework.decorators import permission_classes
from rest_framework.permissions import IsAuthenticated

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])   # 토큰 없으면 401
def article_list(request):
    ...
    elif request.method == 'POST':
        serializer = ArticleSerializer(data=request.data)
        if serializer.is_valid(raise_exception=True):
            serializer.save(user=request.user)    # 작성자는 토큰으로 알아낸 유저
            return Response(serializer.data, status=status.HTTP_201_CREATED)
```

### 오늘 겪은 문제: Postman에서 토큰 넣어도 생성이 안 됨

| 증상 | 원인 | 해결 |
|---|---|---|
| 500 | 모델에 `user` 필드가 주석인데 `save(user=...)` 호출 → `TypeError` | 모델 `user` 주석 해제 + `makemigrations`/`migrate` |
| 400 `"user": ["This field is required."]` | serializer가 `user`도 입력으로 기대 | `read_only_fields = ('user',)` |
| 401 | 헤더 형식 오류 | `Authorization: Token <키>` (`Bearer` 아님, `Token` 뒤 공백 1칸) |

- 기존 게시글이 있는 상태에서 `user` 컬럼(Not Null)을 추가하면 `makemigrations`가 **기존 행에 넣을 기본값**을 묻는다 → `1` 선택 후 기존 유저의 pk(`1`) 입력
- 500이 뜨면 브라우저가 아니라 **`runserver` 터미널**을 먼저 볼 것 — 실제 에러가 거기 찍힌다

## 4. 회원가입 커스텀 필드 (age)

```python
# accounts/models.py
class User(AbstractUser):
    age = models.PositiveIntegerField(null=True, blank=True)
```

```python
# accounts/serializers.py
from dj_rest_auth.registration.serializers import RegisterSerializer

class CustomRegisterSerializer(RegisterSerializer):
    age = serializers.IntegerField(min_value=0)

    def save(self, request):
        user = super().save(request)            # 기본 가입 처리
        user.age = self.validated_data.get('age')
        user.save()
        return user
```

```python
# settings.py
REST_AUTH = {
    'REGISTER_SERIALIZER': 'accounts.serializers.CustomRegisterSerializer',
}
```

- 기본 `RegisterSerializer`는 username/password만 처리 → **상속해서 필드 추가 + `save` 오버라이드**
- 프론트에서는 `v-model.number="age"`로 숫자로 보낸다

## 5. Vue — account store

```js
// stores/accounts.js
import router from '@/router'     // ⚠️ useRouter() 대신 인스턴스 직접 import

export const useAccountStore = defineStore('account', () => {
  const API_URL = 'http://127.0.0.1:8000'
  const token = ref(null)
  const isLogin = computed(() => token.value ? true : false)

  const signup = function ({ username, password1, password2, age }) {
    axios({ method: 'post', url: `${API_URL}/accounts/signup/`,
            data: { username, password1, password2, age } })
      .then(() => login({ username, password: password1 }))   // 가입 후 바로 로그인
      .catch(err => console.log(err))
  }

  const login = function ({ username, password }) {
    axios({ method: 'post', url: `${API_URL}/accounts/login/`,
            data: { username, password } })
      .then(res => {
        token.value = res.data.key
        router.push({ name: 'ArticleView' })
      })
      .catch(err => console.log(err))
  }

  const logout = function () {
    axios({ method: 'post', url: `${API_URL}/accounts/logout/`,
            headers: { Authorization: `Token ${token.value}` } })
      .finally(() => {                 // 실패해도 클라이언트 토큰은 지운다
        token.value = null
        router.push({ name: 'LogInView' })
      })
  }

  return { token, isLogin, signup, login, logout }
}, { persist: true })
```

### 왜 store에서 `useRouter()`를 쓰면 안 되나

- `useRouter()`는 내부적으로 `inject`를 쓰므로 **컴포넌트 `setup` 안에서만** 동작
- 이 store는 처음 `router.beforeEach` 가드 안에서 생성됨 → `router`가 `undefined`
- 로그인 순서: 토큰 저장 ✅ → `undefined.push` TypeError ❌ → `.catch`가 삼켜서 콘솔에만 찍힘 → **페이지 이동 없이 그대로**
- 해결: `import router from '@/router'` (과제 9-4의 `useAuthStore`도 같은 패턴이라 주의)

### 토큰 유지 — `pinia-plugin-persistedstate`

- `token`을 `ref`에만 두면 **새로고침(F5) 시 사라짐** → 로그아웃 상태가 됨
- 개발자도구 Application 탭에 토큰이 안 보였던 이유도 같다 (메모리에만 있음)

```js
// main.js
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
const pinia = createPinia()
pinia.use(piniaPluginPersistedstate)
app.use(pinia)
```

- store에 `{ persist: true }` → Application → Local Storage → `account` 키에 `token` 저장
- 확인 방법: Vue DevTools의 **Pinia 탭** 또는 Local Storage

## 6. 요청마다 토큰 싣기

```js
// stores/articles.js
const getArticles = function () {
  axios({
    method: 'get',
    url: `${API_URL}/api/v1/articles/`,
    headers: { Authorization: `Token ${accountStore.token}` },
  })
    .then(res => { articles.value = res.data })
    .catch(err => console.log(err))
}
```

### 오늘 겪은 문제: "글 생성이 안 돼요"

- 실제로는 **POST는 201로 성공**했다
- 생성 후 목록으로 이동 → `getArticles`가 **헤더 없이** GET → `IsAuthenticated`에 걸려 **401** → 목록이 안 바뀜
- `persist: true` 때문에 예전 `articles`가 남아 있어 더 헷갈림
- 교훈: `@permission_classes`는 view 함수 단위 → **GET/POST 모두** 토큰 필요. 요청하는 **모든** axios에 헤더를 넣는다

| 응답 | 의미 | 확인할 것 |
|---|---|---|
| 401 `Authentication credentials were not provided.` | 헤더 없음 | axios `headers` 누락 |
| 401 `Invalid token.` | `Token null` 또는 DB에서 지워진 토큰 | 로그인 여부, Local Storage `account` 삭제 후 재로그인 |
| 400 | 입력값 검증 실패 | `err.response.data` (중복 username 등) |
| 404 | `get_list_or_404` — 글이 하나도 없음 | 첫 글 작성 전엔 정상 |
| 500 | 서버 코드/DB 오류 | `runserver` 터미널 |

- 과제 9-2: "회원가입 완료!" 뒤에 400이 뜬 건 **같은 아이디로 한 번 더 요청**했기 때문 → 첫 가입은 성공

## 7. 라우터 가드로 접근 제어

```js
// router/index.js — 전역 가드
router.beforeEach((to, from) => {
  const accountStore = useAccountStore()

  if (to.name === 'ArticleView' && !accountStore.isLogin) {
    window.alert('로그인 필요!')
    return { name: 'LogInView' }
  }
  if ((to.name === 'SignUpView' || to.name === 'LogInView') && accountStore.isLogin) {
    window.alert('이미 로그인 했음')
    return { name: 'ArticleView' }
  }
})
```

```js
// 과제 9-2 명세: 라우트별 가드 beforeEnter
{
  path: '/signup',
  name: 'signup',
  component: SignUpView,
  beforeEnter: (to, from) => {
    const accountStore = useAccountStore()
    if (accountStore.isLogin) {
      window.alert('이미 로그인 했음')
      return { name: 'home' }
    }
  },
},
```

| | `router.beforeEach` | `beforeEnter` |
|---|---|---|
| 종류 | 전역 가드 | 라우트별 가드 |
| 실행 시점 | **모든** 페이지 이동마다 | 그 라우트에 **들어갈 때만** |
| 쓰는 곳 | `router` 생성 후 | routes 배열의 각 객체 안 |

- 오타 주의: 라우트 이름 `'LogInView'` vs `'LoginView'` (대소문자 하나로 가드가 안 걸림), `window.alert` (대문자 `Window`는 에러)
- 화면에 로그인 상태 보여주기: `App.vue` nav에서 `v-if="accountStore.isLogin"`으로 SignUp/LogIn ↔ Logout 전환

## 8. 과제 9-4 보충 — 전체 잠금 가드, 작성자 이름, 로그인 상태 computed

### 8-1. "로그인 안 했으면 무조건 로그인 페이지로" (허용 목록 방식)

처음엔 막을 페이지를 하나씩 나열했다가 두 번 틀렸다.

```js
if (to.name === 'home' && !store.isAuthenticated)                      // ❌ /create는 안 막힘
if (to.name === 'home' && to.name === 'create' && ...)                // ❌ 항상 false → 아무것도 안 막힘
```

- `to.name`은 한 번에 **값 하나**만 가진다 → `'home'`이면서 `'create'`일 수 없으니 `&&`는 항상 false (나열하려면 `||`)
- 막을 페이지를 나열하면 페이지가 늘 때마다 빠뜨리기 쉬움 → **거꾸로, 들어가도 되는 페이지만 적는다**

```js
router.beforeEach((to, from) => {
  const store = useAuthStore()
  const allowList = ['signin', 'signup']          // 로그인 없이 허용할 페이지

  if (!allowList.includes(to.name) && !store.isAuthenticated) {
    return { name: 'signin' }
  }
})
```

- 로그인·회원가입 페이지를 허용 목록에 안 넣으면 → signin으로 보냄 → 또 막힘 → **무한 리다이렉트**
- "이미 로그인했으면 signup/signin 못 들어감"은 각 라우트의 `beforeEnter`로 따로 처리 (전역 가드와 역할 분리)

### 8-2. 목록에 작성자 이름 보여주기 — `source`

```python
# articles/serializers.py
class ArticleListSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)

    class Meta:
        model = Article
        fields = ('pk', 'title', 'content', 'username')
```

```html
<!-- ArticleList.vue -->
<p>작성자: {{ article.username }}</p>
```

- `user` FK를 그대로 내보내면 **pk 숫자(1, 2...)** 만 나옴
- `source='user.username'` → 연결된 User 객체를 따라가서 username을 꺼냄, 출력 전용이니 `read_only=True`
- 새 필드를 만들었으면 `fields`에도 **반드시 이름을 넣어야** 응답에 포함된다

### 8-3. makemigrations 안내 메시지는 에러가 아니다

```
Your models in app(s): 'articles' have changes that are not yet reflected in a migration ...
```

- 모델만 고치고 `migrate`만 돌렸을 때 나오는 **안내** → `makemigrations` 먼저, 그다음 `migrate`
- 확인: `migrations/` 폴더에 `0002_article_user.py`가 생겼는지, `showmigrations`에 `[X]`가 찍혔는지

### 8-4. 로그인 여부: `ref`로 직접 관리 vs `computed`로 계산

```js
// 방법 A — ref를 직접 바꿈
const isAuthenticated = ref(false)
// 로그인 성공 시
token.value = res.data.key
isAuthenticated.value = true          // 잊으면 상태가 어긋남, 로그아웃 때도 false로 돌려야 함

// 방법 B — 토큰에서 계산 (최종 선택)
const isAuthenticated = computed(() => token.value ? true : false)
```

| | 방법 A (`ref`) | 방법 B (`computed`) |
|---|---|---|
| 값의 출처 | 따로 저장하는 두 번째 상태 | `token` 하나에서 파생 |
| 로그인/로그아웃 시 | `true`/`false`를 매번 직접 대입 | 토큰만 바꾸면 자동 |
| 어긋날 위험 | 토큰은 있는데 `false` 같은 불일치 가능 | 없음 |

- 진짜 상태는 **토큰 하나**, 로그인 여부는 거기서 계산되는 값 → `computed`가 자연스럽다
- dj-rest-auth 회원가입(`/accounts/signup/`) 응답에도 `key`가 오므로, 가입하자마자 토큰을 저장해 바로 로그인 상태로 만들 수 있다

### 8-5. 여러 요소를 한꺼번에 숨기기 — `<template v-if>`

```html
<nav>
  <RouterLink to="/">Home</RouterLink>
  <template v-if="!authStore.isAuthenticated">
    | <RouterLink to="/signup">SignUp</RouterLink>
    | <RouterLink to="/signin">SignIn</RouterLink>
  </template>
</nav>
```

| 시도 | 결과 |
|---|---|
| `v-if`를 각 `<RouterLink>`에만 붙임 | 링크는 사라지지만 구분자 `\|`는 남아 `Home \| \|` |
| `<template>`으로 감싸고 `v-if` 빠뜨림 | 일반 HTML `<template>`로 출력돼 **안의 내용이 아예 안 보임** |
| `<template v-if="...">` | 링크와 `\|`가 함께 보였다/숨었다 ✅ |

- `v-if`는 **붙은 태그 하나**에만 적용 → 태그 밖 글자(`|`)는 별개
- `<template>`은 렌더링 결과에 남지 않는 **보이지 않는 묶음** → 여러 요소를 같은 조건으로 묶을 때 사용 (단, 지시어가 있어야 Vue가 처리)

## 핵심 정리

| 개념 | 설명 |
|---|---|
| dj-rest-auth | `/accounts/login/`, `/logout/`, `/signup/` API 제공, 로그인 응답 `{ key }` |
| TokenAuthentication | 헤더 `Authorization: Token <키>` → `request.user` |
| `@permission_classes([IsAuthenticated])` | 토큰 없으면 401 (GET·POST 모두) |
| `serializer.save(user=request.user)` | 작성자는 서버가 토큰으로 채움 + `read_only_fields = ('user',)` |
| CustomRegisterSerializer | `RegisterSerializer` 상속 → 필드 추가, `save` 오버라이드, `REST_AUTH`에 등록 |
| migrate | 인증 앱 추가 후 안 하면 500 (`no such table`) |
| store에서 라우터 | `useRouter()` ❌ → `import router from '@/router'` ✅ |
| persist | 토큰을 localStorage에 저장해 새로고침 후에도 로그인 유지 |
| 가드 | `beforeEach`(전역) / `beforeEnter`(라우트별) |
| 허용 목록 가드 | `!allowList.includes(to.name) && !isAuthenticated` → 로그인 페이지로 |
| `source='user.username'` | FK의 pk 대신 작성자 이름을 응답에 포함 |
| 로그인 여부 | `ref` 직접 관리보다 `computed(() => !!token)`로 토큰에서 계산 |
| `<template v-if>` | 여러 요소(링크 + 구분자)를 한 조건으로 묶어 숨김 |
| 디버깅 순서 | 상태 코드 → `err.response.data` → 서버 터미널 |

> **오늘의 핵심:** 로그인하면 서버가 토큰을 주고, Vue는 그 토큰을 store에 저장(persist)해 두었다가 **모든 요청 헤더에 `Token <키>`로 실어 보낸다** — 하나라도 빠지면 401.
