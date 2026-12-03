<template>
  <div>
    <h1>UserView</h1>
    <!-- [Nested Routes] params를 생략하면 현재 route의 params(:id)를 그대로 사용 -->
    <RouterLink :to="{ name: 'userProfile' }">Profile</RouterLink>
    <RouterLink :to="{ name: 'userPosts' }">Posts</RouterLink>

    <!-- [Dynamic Route Matching] 템플릿에서는 $route로 바로 접근 -->
    <h2>{{ $route.params }}번 User 페이지</h2>
    <h2>{{ $route.params.id }}번 User 페이지</h2>
    <!-- ref에 복사한 값 (onBeforeRouteUpdate가 없으면 갱신되지 않음) -->
    <h2>{{ userId }}번 User 페이지</h2>

    <!-- [Programmatic Navigation] -->
    <button @click="goHome">홈으로!</button>
    <!-- [In-component Guard] 같은 라우트 안에서 이동 -->
    <button @click="routeUpdate">100번 유저 페이지</button>

    <hr>
    <RouterView />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'

// useRoute: 현재 경로 정보 읽기용 / useRouter: 페이지 이동용
const route = useRoute()
const router = useRouter()

// ref()에 넣으면 지금 값만 복사됨 => URL이 바뀌어도 그대로
const userId = ref(route.params.id)

// [참고] 자동 갱신 방법: route 객체를 직접 사용하거나 computed로 감싸기
// import { computed } from 'vue'
// const userId = computed(() => route.params.id)

const goHome = function () {
  router.push({ name: 'home' })
  // router.replace({ name: 'home' })
}

const routeUpdate = function () {
  router.push({ name: 'user', params: { id: 100 } })
}

// 현재 페이지를 떠나기 전에 실행
onBeforeRouteLeave((to, from) => {
  const answer = window.confirm('정말 떠나실 건가요?')
  if (answer === false) {
    return false
  }
})

// 같은 라우트 안에서 params만 바뀔 때 실행 (컴포넌트는 재사용되어 setup이 다시 실행되지 않음)
onBeforeRouteUpdate((to, from) => {
  userId.value = to.params.id
})
</script>
