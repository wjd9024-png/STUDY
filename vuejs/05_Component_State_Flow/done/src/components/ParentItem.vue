<!-- ParentItem.vue -->

<template>
  <div>
    <p>{{ myProp.id }}</p>
    <p>{{ myProp.name }}</p>
    <!-- [시연] 아래 주석을 풀고 버튼을 눌러 보기 -->
    <!-- <button @click="changeInner">내부 값 변경</button> -->
    <!-- <button @click="changeWhole">통째로 변경</button> -->
  </div>
</template>

<script setup>
const props = defineProps({
  myProp: Object
})

// 객체 props의 내부 값 변경 => 경고 없이 부모 원본(items)까지 바뀜 (주의!)
const changeInner = function () {
  props.myProp.name = '수박'
}

// props 자체를 다른 값으로 교체 => 콘솔 경고와 함께 막힘 (읽기 전용)
const changeWhole = function () {
  props.myProp = { id: 99, name: '수박' }
}
</script>
