<!-- ParentInput.vue -->

<template>
  <div>
    <p>ParentInput : {{ model }}</p>
    <input v-model="model">
  </div>
</template>

<script setup>
// 부모의 v-model과 연결된 ref (defineModel도 import 없이 쓰는 매크로)
// model.value가 바뀌면 부모의 searchText도 함께 바뀜 (양방향)
const model = defineModel()

// [비교] defineModel()이 대신 해 주는 일
// <input :value="modelValue" @input="emit('update:modelValue', $event.target.value)">
// defineProps({ modelValue: String })
// const emit = defineEmits(['update:modelValue'])
</script>
