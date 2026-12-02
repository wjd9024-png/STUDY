# Component State Flow (Props & Emit)

> 2026.12.02 · 부모-자식 컴포넌트 간 데이터 주고받기

## 1. 단방향 데이터 흐름

```
Parent ──── props (데이터) ────▶ Child
Parent ◀─── emit (이벤트) ───── Child
```

- 데이터는 **부모 → 자식** 방향으로만 내려간다 (One-Way Data Flow).
- 자식은 props를 **직접 수정하면 안 된다** (읽기 전용).
- 자식이 값을 바꾸고 싶으면 **이벤트를 emit** 해서 부모에게 알리고, **부모가 직접 변경**한다.
- 이유: 데이터를 변경하는 곳이 한 곳(부모)이어야 흐름을 추적하기 쉽다.

## 2. Props

부모가 자식에게 데이터를 전달하는 속성.

### 부모: 전달

```vue
<ParentChild
  my-msg="did you get my message?"   <!-- 정적 props (문자열) -->
  :dynamic-props="name"              <!-- 동적 props (v-bind) -->
/>
```

### 자식: 선언

```vue
<script setup>
const props = defineProps({
  myMsg: String,
  dynamicProps: String,
})
console.log(props.myMsg)
</script>

<template>
  <p>{{ myMsg }}</p>        <!-- 템플릿에서는 바로 사용 -->
  <p>{{ dynamicProps }}</p>
</template>
```

- `defineProps()`로 반드시 선언해야 받을 수 있다. (객체 선언으로 타입 지정 → 유효성 검사)
- `defineProps`는 import 없이 사용하는 컴파일러 매크로

### 선언 방식 비교

```js
// 1. 배열 선언 — 이름만 나열 (타입 검사 X)
defineProps(['myMsg'])

// 2. 객체 선언 — 타입 지정 (권장)
const props = defineProps({ myMsg: String, dynamicProps: String })
console.log(props.myMsg)   // script에서는 props. 으로 접근

// 3. 구조분해 할당 — 반응형 유지 (Vue 3.5+), 기본값 지정 가능
const { myMsg = '기본 메시지', dynamicProps } = defineProps({
  myMsg: String,
  dynamicProps: String,
})
```

| 방식 | 타입 검사 | 기본값 | script 접근 |
|---|---|---|---|
| 배열 | X | X | `props.myMsg` |
| 객체 | O | `default` 옵션 | `props.myMsg` |
| 구조분해 | O | `= 값` 문법 | `myMsg` |

### 이름 규칙

| 위치 | 표기 | 예 |
|---|---|---|
| 선언 (script) | camelCase | `myMsg` |
| 전달 (template) | kebab-case | `my-msg` |

### 동적 props + v-for

```vue
<ParentItem
  v-for="item in items"
  :key="item.id"
  :my-prop="item"
/>
```

```js
// ParentItem.vue
defineProps({ myProp: Object })
```

### ⚠️ 객체 props 변경 주의

```js
const props = defineProps({ myProp: Object })

// 내부 값 변경 → 경고 없이 부모 원본(items)까지 바뀜!
props.myProp.name = '수박'

// props 자체를 교체 → 콘솔 경고와 함께 막힘 (읽기 전용)
props.myProp = { id: 99, name: '수박' }
```

| 시도 | 결과 |
|---|---|
| `props.myProp = {...}` (통째 교체) | 막힘 + 경고 |
| `props.myProp.name = ...` (내부 값) | **바뀜** (같은 객체 참조) → 단방향 흐름이 깨지므로 하지 말 것 |

→ 객체/배열은 참조로 전달되기 때문. 바꾸고 싶으면 역시 emit으로 부모에게 요청한다.

### 다단계 전달
- props는 **바로 아래 자식**에게만 전달된다.
- 손자(GrandChild)에게 주려면 자식이 받은 props를 다시 내려준다: `<ParentGrandChild :my-msg="myMsg" />`
- 깊어질수록 번거로움 → 이후 상태 관리(Pinia)로 해결

## 3. Emit (Component Events)

자식이 부모에게 **이벤트를 발생시켜** 알리는 방법.

### 템플릿에서 바로 emit

```vue
<button @click="$emit('someEvent')">someEvent</button>
```

### script에서 emit

```vue
<script setup>
const emit = defineEmits(['someEvent', 'emitArgs', 'updateName'])

const buttonClick = function () {
  emit('someEvent')
}
const emitArgs = function () {
  emit('emitArgs', 1, 2, 3)   // 인자 전달
}
</script>
```

### 부모: 이벤트 수신

```vue
<ParentChild
  @some-event="someCallback"
  @emit-args="getNumbers"
/>

<script setup>
const someCallback = function () {
  console.log('some event 발생!!')
}
const getNumbers = function (...args) {
  console.log(args)           // [1, 2, 3]
}
</script>
```

| 위치 | 표기 |
|---|---|
| 발신 (`emit`) | camelCase `'someEvent'` |
| 수신 (`@`) | kebab-case `@some-event` |

## 4. 실습: 손자에서 부모 데이터 바꾸기

```
Parent (name = 'Alice')
  └ ParentChild      @update-name → emit('updateName')   (중계)
      └ ParentGrandChild  버튼 클릭 → emit('updateName')
```

```js
// ParentGrandChild.vue
const emit = defineEmits(['updateName'])
const updateName = () => emit('updateName')

// ParentChild.vue — 받은 이벤트를 다시 위로 emit
const updateName = function () {
  emit('updateName')
}

// Parent.vue — 실제 데이터 변경은 부모가
const updateName = function () {
  name.value = 'Bella'
}
```

→ 버튼 클릭 시 `name`이 `'Bella'`로 바뀌고, props로 내려가는 `dynamicProps` 화면도 자동 갱신된다.

## 5. 컴포넌트 v-model (`defineModel`)

props(아래로) + emit(위로)를 **한 번에** 연결하는 양방향 바인딩.

```vue
<!-- Parent.vue -->
<p>Parent : {{ searchText }}</p>
<ParentInput v-model="searchText" />

<script setup>
const searchText = ref('')
</script>
```

```vue
<!-- ParentInput.vue -->
<template>
  <p>ParentInput : {{ model }}</p>
  <input v-model="model">
</template>

<script setup>
const model = defineModel()   // 부모 v-model과 연결된 ref (import 불필요)
</script>
```

- 자식에서 `model.value`가 바뀌면 부모의 `searchText`도 함께 바뀐다.

### `defineModel()`이 대신 해 주는 일

```vue
<!-- defineModel 없이 직접 구현하면 -->
<input :value="modelValue" @input="emit('update:modelValue', $event.target.value)">

<script setup>
defineProps({ modelValue: String })
const emit = defineEmits(['update:modelValue'])
</script>
```

| 직접 구현 | defineModel |
|---|---|
| prop `modelValue` + emit `update:modelValue` | `const model = defineModel()` 한 줄 |
| 값 변경 시 emit 직접 호출 | `model.value = ...` 대입만 하면 됨 |

→ 결국 내부적으로는 **단방향 흐름(props + emit)** 그대로다. 문법만 줄여 준 것.

---

## 핵심 정리

| 개념 | 핵심 내용 |
|---|---|
| 단방향 흐름 | props는 아래로, 이벤트는 위로 |
| `defineProps` | 자식이 받을 props 선언 (읽기 전용) |
| 정적 / 동적 props | `my-msg="..."` / `:my-msg="변수"` |
| `defineEmits` | 자식이 발생시킬 이벤트 선언 |
| `$emit` / `emit()` | 템플릿 / script에서 이벤트 발생 |
| 이름 규칙 | script는 camelCase, template은 kebab-case |
| 다단계 | 중간 컴포넌트가 props/emit을 중계 |
| 객체 props | 교체는 막히지만 내부 값 변경은 원본까지 바뀜 → 금지 |
| `defineModel` | 컴포넌트 v-model = `modelValue` props + `update:modelValue` emit |

> **오늘의 핵심:** 데이터의 주인은 부모다. 자식은 props로 받아서 보여 주고, 바꾸고 싶으면 emit으로 부탁한다.
