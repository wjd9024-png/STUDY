# State Management - Pinia

> 2026.12.08 · props/emit 없이 여러 컴포넌트가 하나의 상태를 공유하기

## 1. 왜 상태 관리가 필요할까?

- 컴포넌트 구조가 깊어지면 props를 **여러 단계 내려보내고**(Props Drilling) emit을 **여러 단계 올려보내야** 함
- 형제/먼 컴포넌트끼리 같은 데이터를 쓰려면 공통 부모까지 끌어올려야 해서 코드가 복잡해짐
- 해결: 상태를 컴포넌트 밖 **중앙 저장소(store)** 에 두고, 필요한 컴포넌트가 직접 꺼내 씀

| | props / emit | Pinia store |
|---|---|---|
| 데이터 위치 | 부모 컴포넌트 | 컴포넌트 밖 중앙 저장소 |
| 전달 방식 | 단계별로 내려주고 올려줌 | 어느 컴포넌트든 `useXxxStore()`로 직접 접근 |
| 적합한 경우 | 부모-자식 간 단순한 전달 | 여러 컴포넌트가 공유하는 전역 상태 |

```bash
npm create vue@latest   # Pinia 옵션 Yes 선택
```

```js
// main.js
import { createPinia } from 'pinia'

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')
```

## 2. Store 정의 — `defineStore`

`src/stores/` 폴더에 store 파일을 만든다. Composition API(Setup Store) 문법 그대로 사용.

```js
// stores/balance.js
import { ref, computed } from 'vue'
import { defineStore } from 'pinia'

export const useBalanceStore = defineStore('balance', () => {
  // state
  const balances = ref([
    { name: '김하나', balance: 100000 },
    { name: '김두리', balance: 10000 },
  ])

  // getter
  const getBalance = computed(() => {
    return (name) => balances.value.find((item) => item.name === name)
  })

  // action
  const increaseBalance = (name) => {
    const person = balances.value.find((item) => item.name === name)
    if (person) person.balance += 1000
  }

  return { balances, getBalance, increaseBalance }   // ⚠️ 반드시 return
})
```

- 첫 번째 인자 `'balance'`: store의 **고유 id** (devtools에 표시되는 이름)
- 함수 이름은 관례상 `use` + 이름 + `Store`
- **return 한 것만** 컴포넌트에서 사용할 수 있다

### Store의 3요소

| 요소 | Setup Store에서 | 역할 |
|---|---|---|
| **state** | `ref()` | 반응형 데이터 |
| **getters** | `computed()` | state로 계산한 값 |
| **actions** | `function` | state를 변경하는 메서드 |

> 인자를 받는 getter는 `computed`가 **함수를 반환**하도록 작성한다 → `store.getBalance('김하나')`

## 3. 컴포넌트에서 사용하기

```vue
<template>
  <MainPage
    v-for="balance in store.balances"
    :key="balance.name"
    :balance="balance"
  />
</template>

<script setup>
import { useBalanceStore } from '@/stores/balance'
const store = useBalanceStore()
</script>
```

- 템플릿/스크립트 모두 `store.xxx` 로 접근 (store 안의 ref는 **자동 unwrap** → `.value` 불필요)
- props와 함께 쓸 수도 있다: 목록 데이터는 store에서 꺼내고, 각 아이템은 props로 자식에게 전달 (가문 → 부모 → 자식 과제)

```vue
<!-- MainPage.vue (store 직접 X, props로 받음) -->
<script setup>
defineProps({ family: Object })
</script>
```

## 4. Router + Pinia 조합 (과제 7-4)

목록 페이지에서 이름을 params로 넘기고, 수정 페이지에서 그 이름으로 store를 조회·수정.

```js
// router/index.js
{ path: '/update/:name', name: 'update', component: UpdateView }
```

```js
// MainPage.vue — 버튼 클릭 시 이동
router.push({ name: 'update', params: { name: props.balance.name } })
```

```vue
<!-- UpdateView.vue -->
<template>
  <p>이름: {{ person.name }}</p>
  <p>잔고: {{ person.balance }}</p>
  <button @click="increase">+</button>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useBalanceStore } from '@/stores/balance'

const route = useRoute()
const store = useBalanceStore()

const person = computed(() => store.getBalance(route.params.name))
const increase = () => store.increaseBalance(person.value.name)
</script>
```

- `person`을 `computed`로 감싸서 **params가 바뀌어도 자동으로 다시 조회**
- 상태 변경은 컴포넌트에서 직접 하지 않고 **store의 action을 호출** → 변경 로직이 한 곳에 모임
- 수정 후 메인 페이지로 돌아가도 store의 값이 유지되어 있음 (같은 store 공유)

## 5. Todo 예제 — action 패턴

```js
const addTodo = function (todoText) {
  todos.value.push({ id: Date.now(), text: todoText, isDone: false })
}

const deleteTodo = function (selectedId) {
  const index = todos.value.findIndex((todo) => todo.id === selectedId)
  todos.value.splice(index, 1)
}

const updateTodo = function (selectedId) {
  todos.value.forEach((todo) => {
    if (todo.id === selectedId) todo.isDone = !todo.isDone
  })
}

const doneTodoCount = computed(() => todos.value.filter((todo) => todo.isDone).length)
```

## 6. pinia-plugin-persistedstate

새로고침하면 store 상태가 **초기화**된다 → localStorage에 저장해서 유지.

```bash
npm i pinia-plugin-persistedstate
```

```js
// main.js
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'

const pinia = createPinia()
pinia.use(piniaPluginPersistedstate)
app.use(pinia)
```

```js
// store 정의 시 세 번째 인자로 옵션
export const useArticleStore = defineStore('article', () => {
  ...
}, { persist: true })
```

- 개발자 도구 → Application → Local Storage 에 store id(`article`)를 key로 저장됨

## 핵심 정리

| 개념 | 설명 |
|---|---|
| Pinia | Vue 공식 상태 관리 라이브러리 (중앙 저장소) |
| `defineStore(id, setup)` | store 정의. `use___Store` 이름으로 export |
| state / getters / actions | `ref` / `computed` / `function` |
| `return { ... }` | 반환한 것만 컴포넌트에서 사용 가능 |
| `const store = useXxxStore()` | 컴포넌트에서 store 사용, `.value` 없이 접근 |
| 인자 있는 getter | `computed(() => (arg) => ...)` |
| persistedstate | `pinia.use(...)` + `{ persist: true }` → 새로고침해도 유지 |

> **오늘의 핵심:** 여러 컴포넌트가 공유하는 데이터는 store에 두고, 바꾸는 일은 store의 action에 맡긴다.
