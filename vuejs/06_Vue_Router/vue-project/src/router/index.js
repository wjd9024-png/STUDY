import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import MyVue from '@/views/MyVue.vue'
import UserView from '@/views/UserView.vue'
import UserProfile from '@/components/UserProfile.vue'
import UserPost from '@/components/UserPost.vue'
import LoginView from '@/views/LoginView.vue'


const router = createRouter({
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
      // route level code-splitting
      // this generates a separate chunk (About.[hash].js) for this route
      // which is lazy-loaded when the route is visited.
      component: () => import('../views/AboutView.vue'),
    },
    {
      path: '/myvue',
      name : 'myvue',
      component : MyVue,
      
    },
    {
      path: '/user/:id',
      component : UserView,
      children : [
        {
          path:'',
          name:'user',
          component: UserProfile  
        },
        {
          path:'profile',
          name:'userProfile',
          component: UserProfile
        },
        {
          path:'post',
          name:'userPost',
          component: UserPost  
        }
      ]
    },
    {
      path: '/login',
      name: 'login',
      component:LoginView,
      beforeEnter: (to, from) => {
        const isAuthenticated = false
        if (isAuthenticated) {
          console.log('이미 로그인 되어있습니다.')
          return { name: 'home' }
        }
      },
    },
  ],
})

// router.beforeEach((to, from) => {
//   // console.log(to, from)
//   const isAuthenticated = false
  
//   if (!isAuthenticated && to.name !== 'login') {
//     console.log('로그인이 필요합니다')
//     return { name: 'login'}
//   }
// })

export default router
