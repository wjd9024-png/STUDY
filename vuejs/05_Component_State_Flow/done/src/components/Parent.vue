<!-- Parent.vue -->

<template>
  <div>
    <h1>Parent</h1>

    <!--
      [Props] 아래로: my-msg(정적), dynamic-props(동적)
      [Emit]  위로: some-event, emit-args, update-name 이벤트를 수신
    -->
    <ParentChild
      my-msg="message"
      :dynamic-props="name"
      @some-event="someCallback"
      @emit-args="getNumbers"
      @update-name="updateName"
    />

    <!-- [Props] v-for와 함께 객체 데이터를 하나씩 내려 주기 -->
    <ParentItem
      v-for="item in items"
      :key="item.id"
      :my-prop="item"
    />

    <!-- [참고] 컴포넌트 v-model: props(아래로) + emit(위로)를 한 번에 연결 -->
    <p>Parent : {{ searchText }}</p>
    <ParentInput v-model="searchText" />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import ParentChild from '@/components/ParentChild.vue'
import ParentItem from '@/components/ParentItem.vue'
import ParentInput from '@/components/ParentInput.vue'

const name = ref('Alice')

const items = ref([
  { id: 1, name: '사과' },
  { id: 2, name: '바나나' },
  { id: 3, name: '딸기' }
])

const searchText = ref('')

const someCallback = function () {
  console.log('ParentChild가 발신한 이벤트를 수신했어요.')
}

const getNumbers = function (...args) {
  console.log(args)
  console.log(`ParentChild가 전달한 추가인자 ${args}를 수신했어요.`)
}

// GrandChild => ParentChild => Parent 로 올라온 이벤트를 받아 실제 데이터를 변경
// name이 바뀌면 name을 props로 받는 모든 자식이 자동으로 갱신됨
const updateName = function () {
  name.value = 'Bella'
}
</script>
