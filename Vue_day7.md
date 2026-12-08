# Vue with DRF

> 2026.12.08 · Django REST Framework API 서버와 Vue 클라이언트 연결하기 (게시글 목록·상세·작성)

## 1. 전체 구조

서버(DRF)는 **JSON 데이터만** 응답하고, 화면은 클라이언트(Vue)가 그린다.

```
08_Vue_with_DRF/
├─ django-pjt/   ← API 서버 (http://127.0.0.1:8000)
│   ├─ articles/ (models, serializers, views, urls)
│   └─ accounts/ (User 커스텀 모델)
└─ vue-project/  ← 클라이언트 (http://localhost:5173)
    ├─ stores/articles.js   (Pinia + axios)
    ├─ views/  ArticleView, DetailView, CreateView, (SignUp/LogIn은 다음 시간)
    └─ components/ ArticleList, ArticleListItem
```

```bash
# 서버
python -m venv venv
pip install -r requirements.txt
python manage.py migrate
python manage.py loaddata articles.json   # fixtures로 더미 데이터
python manage.py runserver

# 클라이언트
npm install
npm i axios pinia-plugin-persistedstate
npm run dev
```

## 2. DRF 서버 정리

### Model & Serializer

```python
# articles/models.py
class Article(models.Model):
    title = models.CharField(max_length=100)
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
```

```python
# articles/serializers.py
class ArticleListSerializer(serializers.ModelSerializer):   # 목록용 (필요한 필드만)
    class Meta:
        model = Article
        fields = ('id', 'title', 'content')

class ArticleSerializer(serializers.ModelSerializer):       # 상세/생성용
    class Meta:
        model = Article
        fields = '__all__'
```

- 목록과 상세에서 보여줄 필드가 다르면 **serializer를 나눈다**
- `fields`에 `'id'` 대신 `'pk'`를 써도 됨 → 프론트에서도 **같은 이름**(`article.pk`)으로 꺼내야 함

### View & URL

```python
@api_view(['GET', 'POST'])
def article_list(request):
    if request.method == 'GET':
        articles = get_list_or_404(Article)
        serializer = ArticleListSerializer(articles, many=True)
        return Response(serializer.data)

    elif request.method == 'POST':
        serializer = ArticleSerializer(data=request.data)
        if serializer.is_valid(raise_exception=True):
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)


@api_view(['GET'])
def article_detail(request, article_pk):
    article = get_object_or_404(Article, pk=article_pk)
    serializer = ArticleSerializer(article)
    return Response(serializer.data)
```

```python
# my_api/urls.py
path('api/v1/', include('articles.urls')),

# articles/urls.py
path('articles/', views.article_list),
path('articles/<int:article_pk>/', views.article_detail),
```

| 요청 | URL | 응답 |
|---|---|---|
| GET | `/api/v1/articles/` | 게시글 목록 (`many=True`) |
| POST | `/api/v1/articles/` | 생성된 게시글, 201 |
| GET | `/api/v1/articles/<pk>/` | 게시글 상세 |

- `raise_exception=True` → 유효성 검사 실패 시 자동으로 **400 + 에러 내용** 응답
- `AUTH_USER_MODEL = 'accounts.User'` (`AbstractUser` 상속) → 프로젝트 시작할 때 미리 설정 (나중에 인증 기능 추가 대비)

## 3. CORS (Cross-Origin Resource Sharing)

Vue(5173 포트)에서 Django(8000 포트)로 요청하면 브라우저 콘솔에 **CORS 에러**가 뜬다.

- **Origin** = 프로토콜 + 도메인 + **포트**. 포트만 달라도 다른 출처
- **SOP(동일 출처 정책)**: 브라우저는 다른 출처의 응답을 기본적으로 막는다
- 서버는 응답을 정상적으로 보냈지만, **응답 헤더에 허용 표시가 없어서 브라우저가 차단**하는 것
- 해결: 서버가 응답에 `Access-Control-Allow-Origin` 헤더를 붙여 준다 → `django-cors-headers`

```bash
pip install django-cors-headers
```

```python
# settings.py
INSTALLED_APPS = [
    ...
    'rest_framework',
    'corsheaders',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'corsheaders.middleware.CorsMiddleware',      # CommonMiddleware보다 위에!
    'django.middleware.common.CommonMiddleware',
    ...
]

CORS_ALLOWED_ORIGINS = [
    'http://127.0.0.1:5173',
    'http://localhost:5173',
]
```

| 설정 | 의미 |
|---|---|
| `CORS_ALLOWED_ORIGINS = [...]` | 목록에 있는 출처만 허용 (실습 프로젝트) |
| `CORS_ALLOW_ALL_ORIGINS = True` | 모든 출처 허용 (과제에서 사용, 개발용으로만) |

- `localhost`와 `127.0.0.1`은 **다른 출처**로 취급 → 둘 다 등록

## 4. Vue에서 API 요청 — axios + Pinia

### 목록 조회: store에 action으로

```js
// stores/articles.js
export const useArticleStore = defineStore('article', () => {
  const articles = ref([])
  const API_URL = 'http://127.0.0.1:8000'

  const getArticles = function () {
    axios({
      method: 'GET',
      url: `${API_URL}/api/v1/articles/`,
    })
      .then(res => {
        articles.value = res.data   // 응답 데이터는 res.data 에
      })
      .catch(err => console.log(err))
  }

  return { articles, API_URL, getArticles }
}, { persist: true })
```

```vue
<!-- ArticleView.vue -->
<script setup>
const store = useArticleStore()
onMounted(() => {
  store.getArticles()     // 페이지가 마운트되면 목록 요청
})
</script>
```

```vue
<!-- ArticleList.vue → ArticleListItem.vue -->
<ArticleListItem
  v-for="article in store.articles"
  :key="article.id"
  :article="article"
/>

<!-- ArticleListItem.vue -->
<RouterLink :to="{ name: 'DetailView', params: { id: article.id } }">[DETAIL]</RouterLink>
```

- `API_URL`을 store에 두고 return → 다른 컴포넌트에서도 `store.API_URL`로 재사용
- 과제 8-2에서는 `.then(res => console.log(res))`로 **응답 구조부터 확인** → `res.data`가 실제 데이터라는 것을 보고 `articles.value`에 저장

### 상세 조회: 컴포넌트 안에서 직접 요청

```vue
<!-- DetailView.vue -->
<template>
  <div v-if="article">          <!-- 응답 오기 전엔 null → v-if로 보호 -->
    <p>제목: {{ article.title }}</p>
    <p>생성시간: {{ article.created_at }}</p>
  </div>
</template>

<script setup>
const route = useRoute()
const store = useArticleStore()
const article = ref(null)

onMounted(() => {
  axios({
    method: 'GET',
    url: `${store.API_URL}/api/v1/articles/${route.params.id}/`,
  })
    .then(res => { article.value = res.data })
    .catch(err => console.log(err))
})
</script>
```

- 상세 데이터는 이 페이지에서만 쓰므로 store가 아니라 **컴포넌트의 ref**에 저장
- `v-if` 없이 `article.title`에 접근하면 첫 렌더링 때 `null.title` → 에러

### 게시글 작성: POST 후 페이지 이동

```vue
<!-- CreateView.vue -->
<form @submit.prevent="createArticle">
  <input type="text" v-model.trim="title">
  <textarea v-model.trim="content"></textarea>
  <input type="submit">
</form>

<script setup>
const createArticle = function () {
  axios({
    method: 'POST',
    url: `${store.API_URL}/api/v1/articles/`,
    data: { title: title.value, content: content.value },
  })
    .then(() => router.push({ name: 'ArticleView' }))
    .catch(err => console.log(err.response.data))   // DRF가 보낸 검증 에러 메시지
}
</script>
```

- `@submit.prevent` → 폼 제출 시 **페이지 새로고침 막기**
- 실패 시 `err.response.data`에 `{ "title": ["This field is required."] }` 처럼 필드별 DRF 에러가 들어 있음

#### 과제 8-4: 요청을 store action으로 옮기고 Promise 반환

```js
// store
const createArticle = function (title, content) {
  return axios({                  // ⚠️ return 해야 컴포넌트에서 .then 가능
    method: 'post',
    url: 'http://127.0.0.1:8000/api/v1/articles/',
    data: { title, content },
  })
}
```

```js
// Create.vue
store.createArticle(title.value, content.value)
  .then(() => router.push({ name: 'home' }))
  .catch(err => console.log(err.response.data))
```

- API 호출은 store에, **화면 이동(router)은 컴포넌트**에 → 역할 분리
- axios는 Promise를 반환하므로 action에서 `return`하면 호출한 쪽이 성공/실패에 따라 처리할 수 있다

| 데이터 | 어디에 저장? | 이유 |
|---|---|---|
| 게시글 목록 | Pinia store | 여러 컴포넌트(목록, 아이템, 작성 후 갱신)가 공유 |
| 게시글 상세 | 컴포넌트 `ref` | 해당 페이지에서만 사용 |
| 폼 입력값 | 컴포넌트 `ref` + `v-model` | 입력 중인 임시 데이터 |

## 5. 다음 단계 (주석으로 준비된 부분)

실습 코드에 주석 처리된 부분 → 인증(Authentication) 시간에 이어서 진행 예정.

- `Article.user = ForeignKey(settings.AUTH_USER_MODEL)` + `serializer.save(user=request.user)`
- `rest_framework.authtoken`, `dj_rest_auth`, `allauth` → 회원가입/로그인 API (`accounts/`, `accounts/signup/`)
- `TokenAuthentication`, `@permission_classes([IsAuthenticated])`
- Vue의 `SignUpView`, `LogInView` 라우트

## 핵심 정리

| 개념 | 설명 |
|---|---|
| DRF 역할 | JSON 데이터만 응답하는 API 서버 |
| Serializer 분리 | 목록용(필드 일부) / 상세·생성용(`__all__`) |
| CORS | 포트가 달라도 다른 출처 → 브라우저가 응답 차단 |
| django-cors-headers | `corsheaders` 등록 + `CorsMiddleware`(CommonMiddleware 위) + `CORS_ALLOWED_ORIGINS` |
| axios 응답 | 성공 데이터 `res.data`, 실패 내용 `err.response.data` |
| 목록 요청 | store action + 페이지 `onMounted`에서 호출 |
| 상세 요청 | `route.params.id`로 URL 구성, `v-if`로 null 보호 |
| 생성 요청 | `@submit.prevent` → POST → `router.push` |
| action에서 `return axios(...)` | 컴포넌트에서 `.then/.catch`로 후속 처리 |

> **오늘의 핵심:** 서버는 데이터만, Vue는 화면만 — 둘 사이 통로는 axios이고, 다른 출처 요청은 서버에서 CORS로 허락해 줘야 한다.
