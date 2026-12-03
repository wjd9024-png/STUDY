<!-- ParentGrandChild.vue -->

<template>
  <div>
    <p>{{ myMsg }}</p>
    <button @click="updateName">이름 변경</button>
  </div>
</template>

<script setup>
defineProps({
  myMsg: String
})

const emit = defineEmits(['updateName'])

// 직접 이름을 바꾸지 않고 "이름 바꿔 주세요"라는 이벤트만 위로 발신
const updateName = function () {
  emit('updateName')
}
</script>
