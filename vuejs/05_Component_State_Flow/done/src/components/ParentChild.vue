<!-- ParentChild.vue -->

<template>
  <div>
    <h2>ParentChild</h2>
    <!-- 템플릿에서 활용해야하는 경우 -->
    <p>{{ myMsg }}</p>
    <p>{{ dynamicProps }}</p>
    <button @click="$emit('someEvent')">클릭</button>
    <button @click="buttonClick">클릭</button>
    <button @click="emitArgs">추가 인자 전달</button>
    <!-- 받은 myMsg를 손자에게 다시 props로 전달, 손자의 이벤트는 위로 다시 발신 (릴레이) -->
    <ParentGrandChild :my-msg="myMsg" @update-name="updateName" />
  </div>
</template>

<script setup>
import ParentGrandChild from '@/components/ParentGrandChild.vue'

// 내려받은 props를 선언 (defineProps는 import 없이 쓰는 컴파일러 매크로)
// 1. 배열 선언 방식
// defineProps(['myMsg'])

// 2. 객체 선언 방식
const props = defineProps({
  myMsg: String,
  dynamicProps: String
})

// js에서 props 데이터를 활용해야하는 경우
console.log(props.myMsg)

// 또는 구조분해 할당으로 꺼내 쓰기 (반응형 유지, 기본값도 지정 가능)
// const { myMsg = '기본 메시지', dynamicProps } = defineProps({
//   myMsg: String,
//   dynamicProps: String
// })
// console.log(myMsg)

// emit 이벤트 선언 (배열 방식)
const emit = defineEmits(['someEvent', 'emitArgs', 'updateName'])

const buttonClick = function () {
  emit('someEvent')
}

const emitArgs = function () {
  emit('emitArgs', 1, 2, 3)
}

// 손자에게 받은 이벤트를 직접 쓰지 않고 부모에게 그대로 전달만 함 (릴레이)
// => 단계가 깊어질수록 이런 코드가 늘어남 (State Management(Pinia)에서 해결)
const updateName = function () {
  emit('updateName')
}
</script>
