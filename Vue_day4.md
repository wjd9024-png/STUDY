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

> **오늘의 핵심:** 데이터의 주인은 부모다. 자식은 props로 받아서 보여 주고, 바꾸고 싶으면 emit으로 부탁한다.
