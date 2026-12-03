<template>
  <div>
    <p>ParentInput : {{ model }}</p>
    <input v-model="model">
    
  </div>
</template>

<script setup>
const model = defineModel()
</script>

<style scoped>

</style>
