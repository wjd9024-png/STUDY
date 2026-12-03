<template>
  <div>
    <h3>THis is ParentItem</h3>
    <p>{{  myProp.id }}</p>
    <p>{{  myProp.name }}</p>
  </div>
</template>

<script setup>
defineProps({
    myProp: Object,

})
</script>

<style scoped>

</style>
