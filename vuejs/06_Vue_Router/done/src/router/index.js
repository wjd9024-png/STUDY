import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import UserView from '@/views/UserView.vue'
import LoginView from '@/views/LoginView.vue'
import UserProfile from '@/components/UserProfile.vue'
import UserPosts from '@/components/UserPosts.vue'

// [Per-route Guard] 로그인 여부 (Vue with DRF 교재에서는 Pinia store의 토큰 유무로 판단)
const isAuthenticated = true

const router = createRouter({
  // # 없는 깔끔한 주소 (배포 서버에서는 모든 경로를 index.html로 보내는 설정 필요)
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
    },
    {
      path: '/about',
      name: 'about',
      // [Lazy Loading] 이 경로에 처음 방문할 때 AboutView 파일을 내려받음 (빌드 시 별도 파일로 분리)
      component: () => import('../views/AboutView.vue'),
    },
    // [Dynamic Route Matching + Nested Routes]
    {
      path: '/user/:id',
      // 이름은 부모가 아니라 빈 경로('') 자식에게 둠
      // (부모에 두면 그 이름으로 이동할 때 빈 경로 자식이 렌더링되지 않음)
      component: UserView,
      children: [
        // /user/:id => UserView의 <RouterView>에 UserProfile 렌더링
        { path: '', name: 'user', component: UserProfile },
        // /user/:id/profile
        { path: 'profile', name: 'userProfile', component: UserProfile },
        // /user/:id/posts
        { path: 'posts', name: 'userPosts', component: UserPosts }
      ]
    },
    // [Per-route Guard] 이미 로그인한 상태라면 LoginView 대신 Home으로
    {
      path: '/login',
      name: 'login',
      component: LoginView,
      beforeEnter: (to, from) => {
        if (isAuthenticated === true) {
          console.log('이미 로그인 상태입니다.')
          return { name: 'home' }
        }
      }
    }
  ],
})

// [Globally Guard] 모든 이동 직전에 실행 (Per-route Guard 실습 전에는 주석을 풀고 진행)
// router.beforeEach((to, from) => {
//   const isAuthenticated = false
//
//   // (1) 로그인이 되어있지 않고, (2) 이동하려는 페이지가 login이 아니라면
//   // (2)가 없으면 login으로 가는 이동도 다시 막혀 무한 리다이렉트
//   if (!isAuthenticated && to.name !== 'login') {
//     console.log('로그인이 필요합니다.')
//     return { name: 'login' }
//   }
// })

export default router
