<template>
    <div>
        <RouterLink :to="{ name: 'userProfile'}">Profile</RouterLink>
        <RouterLink :to="{ name: 'userPost' }">Post</RouterLink>
        <h1>UserView</h1>
        <h2>{{  $route.params }}</h2>
        <h2>{{  $route.params.id }}</h2>
        <h2>{{  userId }}번 User 페이지</h2>
        <button @click="goHome">홈으로</button>
        <button @click="routeUpdate">100번 유저</button>
        <hr>
        <RouterView />
    </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'

const route=useRoute()
const userId = ref(route.params.id)

const router = useRouter()
const goHome = function() {
    router.push({ name: 'home'})
    // router.replace({ name: 'home'})
}

const routeUpdate = function() {
    router.push({ name: 'user', params: { id:100 }})
}

onBeforeRouteLeave((to, from) => {
    const answer = window.confirm('정말 떠나실 건가요?')
    if (answer === false) {
        return false
    }
})

onBeforeRouteUpdate((to, from) => {
    userId.value = to.params.id
})
</script>

<style lang="scss" scoped>

</style>