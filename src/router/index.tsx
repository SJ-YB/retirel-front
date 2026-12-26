/* eslint-disable react-refresh/only-export-components */
import { lazy, Suspense } from 'react'
import { createBrowserRouter } from 'react-router-dom'
import RootLayout from '../layouts/RootLayout.tsx'
import ProtectedRoute from '../components/ProtectedRoute.tsx'
import AuthGuard from '../components/AuthGuard.tsx'
import PageFallback from '../components/ui/PageFallback.tsx'

const DashboardPage = lazy(() => import('../pages/DashboardPage.tsx'))
const AccountsPage = lazy(() => import('../pages/AccountsPage.tsx'))
const TransactionsPage = lazy(() => import('../pages/TransactionsPage.tsx'))
const AssetsPage = lazy(() => import('../pages/AssetsPage.tsx'))
const WatchlistPage = lazy(() => import('../pages/WatchlistPage.tsx'))
const PricesPage = lazy(() => import('../pages/PricesPage.tsx'))
const AssistantPage = lazy(() => import('../pages/AssistantPage.tsx'))
const ReturnsPage = lazy(() => import('../pages/ReturnsPage.tsx'))
const LoginPage = lazy(() => import('../pages/LoginPage.tsx'))

const router = createBrowserRouter([
  {
    path: '/',
    element: <ProtectedRoute />,
    children: [
      {
        element: <RootLayout />,
        children: [
          {
            index: true,
            element: (
              <Suspense fallback={<PageFallback />}>
                <DashboardPage />
              </Suspense>
            ),
          },
          {
            path: 'accounts',
            element: (
              <Suspense fallback={<PageFallback />}>
                <AccountsPage />
              </Suspense>
            ),
          },
          {
            path: 'transactions',
            element: (
              <Suspense fallback={<PageFallback />}>
                <TransactionsPage />
              </Suspense>
            ),
          },
          {
            path: 'assets',
            element: (
              <Suspense fallback={<PageFallback />}>
                <AssetsPage />
              </Suspense>
            ),
          },
          {
            path: 'watchlist',
            element: (
              <Suspense fallback={<PageFallback />}>
                <WatchlistPage />
              </Suspense>
            ),
          },
          {
            path: 'prices',
            element: (
              <Suspense fallback={<PageFallback />}>
                <PricesPage />
              </Suspense>
            ),
          },
          {
            path: 'returns',
            element: (
              <Suspense fallback={<PageFallback />}>
                <ReturnsPage />
              </Suspense>
            ),
          },
          {
            // 새 대화가 기록되어 주소가 생겨도 화면을 다시 만들지 않게 한 경로로 둔다.
            path: 'assistant/:conversationId?',
            element: (
              <Suspense fallback={<PageFallback />}>
                <AssistantPage />
              </Suspense>
            ),
          },
        ],
      },
    ],
  },
  {
    path: '/auth',
    element: <AuthGuard />,
    children: [
      {
        path: 'login',
        element: (
          <Suspense fallback={<PageFallback />}>
            <LoginPage />
          </Suspense>
        ),
      },
    ],
  },
])

export default router
