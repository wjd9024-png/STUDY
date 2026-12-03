
<template>
    <div>
        <h2>ParentChild</h2>
        <p>{{ myMsg }}</p>
        <p>{{ dynamicProps }}</p>
        <button @click="$emit('someEvent')">someEvent</button>
        <button @click="buttonClick">buttonClick</button>
        <button @click="emitArgs">emitArgs</button>

        <ParentGrandChild 
        @update-name="updateName"
        :my-msg="myMsg"
        />
    </div>
</template>

<script setup>
import ParentGrandChild from '@/components/ParentGrandChild.vue';

// defineProps({
//     myMsg: String,

// })
const props = defineProps({
    myMsg: String,
    dynamicProps: String,

})
console.log(props)

const emit = defineEmits(['someEvent', 'emitArgs', 'updateName'])

const buttonClick = function () {
    emit('someEvent')

}

const emitArgs = function () {
    emit('emitArgs', 1 , 2, 3)

}

const updateName = function() {
    console.log('ParentChild get: updateName')
    emit('updateName')
}

</script>

<style scoped>

</style>
