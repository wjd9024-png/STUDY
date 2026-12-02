# Vue.js 기본 문법 (Basic Syntax 01 · 02)

> 2026.11.30 · CDN 방식(`createApp` + `setup()` + `ref`)으로 실습

## 1. Template Syntax

DOM을 컴포넌트의 데이터에 **선언적으로 바인딩**하는 HTML 기반 문법이다.

```html
<p>Message: {{ msg }}</p>                    <!-- 텍스트 보간 (Mustache) -->
<div v-html="rawHtml"></div>                 <!-- HTML 그대로 출력 (XSS 주의) -->
{{ ok ? 'YES' : 'NO' }}                      <!-- 표현식 사용 가능 -->
{{ msg.split('').reverse().join('') }}
```

- `{{ }}` 안에는 **하나의 JavaScript 표현식**만 올 수 있다. (문장, `if` 등은 불가)
- `setup()`에서 `return`한 값만 템플릿에서 사용할 수 있다.

### Directive

`v-` 접두사가 붙은 특수 속성. `v-name:argument.modifier="value"` 형태.

| 구성 | 예시 | 의미 |
|---|---|---|
| name | `v-on` | 디렉티브 종류 |
| argument | `:submit` | 대상 (속성/이벤트 이름) |
| modifier | `.prevent` | 특별한 방식으로 동작 |
| value | `"onSubmit"` | JavaScript 표현식 |

## 2. v-bind — 속성 바인딩

```html
<img v-bind:src="imageSrc">
<img :src="imageSrc">              <!-- 축약형 -->
<p :[dynamicattr]="dynamicValue">  <!-- 동적 속성 이름 -->
```

- 따옴표 안은 문자열이 아니라 **JavaScript 표현식**이다.

### Class 바인딩

```html
<div :class="{ active: isActive }"></div>
<div class="static" :class="{ active: isActive, 'text-primary': hasInfo }"></div>
<div :class="classObj"></div>
<div :class="[activeClass, infoClass]"></div>
<div :class="[{ active: isActive }, infoClass]"></div>
```

- 객체: `{ 클래스이름: 조건 }` → 조건이 true일 때만 붙음
- 하이픈이 있는 클래스 이름은 따옴표로 감싼다.
- 일반 `class`와 `:class`는 함께 쓰면 합쳐진다.

### Style 바인딩

```html
<div :style="{ color: activeColor, fontSize: fontSize + 'px' }"></div>
<div :style="{ color: activeColor, 'font-size': fontSize + 'px' }"></div>
<div :style="[styleObj, styleObj2]"></div>
```

- CSS 속성 이름은 camelCase 권장 (kebab-case는 따옴표 필요)
- 배열로 묶으면 **뒤 객체가 같은 속성을 덮어쓴다.**

## 3. v-on — 이벤트 핸들링

```html
<button @click="count++">인라인 핸들러</button>
<button @click="increase">메서드 핸들러</button>
<button @click="greeting('hello')">인자 전달</button>
<button @click="warning('경고입니다', $event)">인자 + event</button>
```

- `v-on:` → `@` 축약
- 메서드 이름만 쓰면 **event 객체가 자동 전달**된다.
- 인자와 event를 함께 넘길 때는 `$event` 사용

### 수식어 (Modifiers)

| 수식어 | 의미 |
|---|---|
| `.prevent` | `event.preventDefault()` |
| `.stop` | `event.stopPropagation()` (버블링 막기) |
| `.prevent.stop` | 이어서 사용 가능 |
| `@keyup.enter` | Enter 키 |
| `@keyup.ctrl.enter` | Ctrl + Enter |

## 4. Form Input Binding & v-model

```html
<!-- v-bind + v-on 으로 직접 구현 -->
<input :value="inputText1" @input="onInput">
<!-- v-model 로 양방향 바인딩 -->
<input v-model="inputText2">
```

- `v-model` = `:value` + `@input`
- (한국어 IME는 조합 중 업데이트가 안 되므로 직접 구현 방식이 더 즉각적)

| 입력 요소 | v-model 결과 |
|---|---|
| 단일 checkbox | `true` / `false` |
| 여러 checkbox (같은 배열) | 체크된 `value` 배열 (초기값 `[]`) |
| select | 선택된 option의 value |

| 수식어 | 동작 |
|---|---|
| `.lazy` | `input` 대신 `change` 시점에 동기화 |
| `.number` | 숫자로 변환 |
| `.trim` | 앞뒤 공백 제거 |

### ref 언래핑
- `<script>`에서는 `count.value`, 템플릿에서는 `count` (자동 언래핑)
- **최상위** 속성만 자동 언래핑된다.

---

## 5. Computed

```js
const restOfTodos = computed(() => {
  return todos.value.length > 0 ? '아직 남았다' : '퇴근!'
})
```

| | computed | method |
|---|---|---|
| 실행 | 의존하는 반응형 데이터가 바뀔 때만 재계산 | 렌더링될 때마다 호출 |
| 캐싱 | O | X |
| 용도 | 의존 데이터에 따른 **파생 값** | 이벤트 처리 등 동작 |

- computed의 반환값은 원본 데이터를 변경하지 않는다 (읽기 전용으로 사용).

## 6. 조건부 렌더링

```html
<p v-if="isSeen">true일 때</p>
<p v-else>false일 때</p>

<div v-if="name === 'Alice'">Alice</div>
<div v-else-if="name === 'Bella'">Bella</div>
<div v-else>Unknown</div>

<template v-if="name === 'Cathy'"> ... </template>  <!-- 여러 요소 묶기 -->
<div v-show="isShow">v-show</div>
```

| | v-if | v-show |
|---|---|---|
| 동작 | 조건이 false면 요소 자체를 렌더링 X | 항상 렌더링, `display: none`으로 토글 |
| 비용 | 토글 비용 높음 | 초기 렌더링 비용 높음 |
| 사용 | 조건이 잘 안 바뀔 때 | 자주 토글될 때 |

- `v-else`는 바로 앞 형제의 `v-if`와 짝을 이룬다.
- `<template>`은 화면에 그려지지 않는 감싸개다.

## 7. 리스트 렌더링 (v-for)

```html
<div v-for="n in 5">{{ n }}</div>
<div v-for="(item, index) in myArr">{{ index }} / {{ item.name }}</div>
<div v-for="(value, key, index) in myObj">{{ index }} / {{ key }} / {{ value }}</div>

<ul v-for="item in myInfo">
  <li v-for="friend in item.friends">{{ item.name }} - {{ friend }}</li>
</ul>
```

- 배열: `(요소, 인덱스)` / 객체: `(값, 키, 인덱스)`
- 바깥 v-for의 변수를 안쪽에서 그대로 사용할 수 있다.

### v-for와 key

```html
<div v-for="item in items" :key="item.id">
```

- **반드시 고유한 `key`** 를 지정한다 → Vue가 각 요소를 식별하여 효율적으로 재사용·재정렬
- **index를 key로 쓰지 말 것** (순서가 바뀌면 key도 바뀜)

### v-for와 v-if

- 같은 요소에 함께 쓰지 않는다. **v-if가 v-for보다 우선순위가 높아** v-for 변수에 접근할 수 없다.
- 해결 1: `computed`로 필터링한 배열을 v-for
- 해결 2: `<template v-for>` 안에서 `v-if`

```html
<li v-for="todo in incompleteTodos" :key="todo.id">{{ todo.name }}</li>

<template v-for="todo in todos" :key="todo.id">
  <li v-if="!todo.isCompleted">{{ todo.name }}</li>
</template>
```

### 배열 변경 감지
- 변경 메서드(`push`, `pop`, `splice`, `sort`, `reverse` …)는 반응형으로 화면 갱신
- `filter`, `concat`, `slice` 등은 새 배열을 반환 → 원본에 재할당하거나 computed 사용
- `sort`/`reverse`는 원본을 바꾸므로 computed 안에서는 복사본(`[...arr]`)에 사용

## 8. Watchers

```js
watch(count, (newValue, oldValue) => {
  console.log(`newValue: ${newValue}, oldValue: ${oldValue}`)
})
watch(message, (newValue) => {
  messageLength.value = newValue.length
})
```

- 감시 대상에는 `.value`를 붙이지 않는다.
- 데이터 변경 시 **부수 효과(side effect)** 를 수행할 때 사용 (API 요청, DOM 조작 등)

| | computed | watch |
|---|---|---|
| 목적 | 계산된 값 반환 | 변경에 따른 동작 수행 |
| 반환 | 값 | 없음 |

## 9. Lifecycle Hooks

```js
onMounted(() => { console.log('mounted') })        // 처음 화면에 그려진 뒤 1번
onUpdated(() => { console.log('updated! count:', count.value) })  // 데이터 변경으로 다시 그려진 뒤
```

- 활용 예: `onMounted`에서 API 요청 (고양이 사진 API 실습 — `axios` / `async-await`)
- 훅은 `setup()` 안에서 **동기적으로** 등록해야 한다.

### 실습 (99_)
- Todo 앱: `v-model` + `v-for` + `computed`로 할 일 추가/완료/필터링
- Cat API: `onMounted`에서 이미지 요청 → 버튼으로 새 이미지 불러오기

---

## 핵심 정리

| 개념 | 핵심 내용 |
|---|---|
| `{{ }}` | 텍스트 보간, 표현식 1개 |
| `v-bind` (`:`) | 속성/클래스/스타일 바인딩 |
| `v-on` (`@`) | 이벤트 처리, `.prevent` `.stop` 수식어 |
| `v-model` | 폼 양방향 바인딩, `.lazy` `.number` `.trim` |
| `computed` | 캐싱되는 파생 값 |
| `v-if` / `v-show` | 렌더링 여부 / display 토글 |
| `v-for` + `key` | 고유 key 필수, v-if와 같은 요소에 사용 X |
| `watch` | 데이터 변경 시 부수 효과 |
| `onMounted` / `onUpdated` | 생명주기 시점에 코드 실행 |

> **오늘의 핵심:** 데이터를 선언하고 디렉티브로 연결하면, 화면은 Vue의 반응성이 알아서 맞춰 준다.
