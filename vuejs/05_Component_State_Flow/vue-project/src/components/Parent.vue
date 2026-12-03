
<template>
    <div>
        <h1>Parent</h1>
        <ParentChild 
        my-msg="did you get my message?" 
        :dynamic-props="name"
        @some-event="someCallback"
        @emit-args="getNumbers"
        @update-name="updateName"
        />    
        <p>Parent : {{ searchText }}</p>
        
        <ParentInput v-model="searchText" />
        <ParentItem
            v-for="item in items"
            :key="item.id"
            :my-prop="item"
        />
    </div>
</template>

<script setup>
import { ref} from 'vue';
import ParentChild from '@/components/ParentChild.vue';
import ParentItem from './ParentItem.vue';
import ParentInput from '@/components/ParentInput.vue';
const name = ref('Alice')
const items = ref([
    {id:1, name:'사과'},
    {id:2, name:'딸기'},

])
const someCallback = function() {
    console.log('some event 발생!!')
}

const getNumbers = function(...args) {
    console.log(args)
    console.log('emit args 발생!!!')
}

const updateName = function() {
    name.value='Bella'
}


const searchText = ref('')
</script>

<style scoped>

</style>
