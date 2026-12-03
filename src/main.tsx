import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ConfigProvider } from 'antd'
import koKR from 'antd/locale/ko_KR'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { RouterProvider } from 'react-router-dom'
import { ENV } from './config/env.ts'
import theme from './styles/theme.ts'
import './styles/global.css'
import router from './router/index.tsx'

// 예전 배포본은 운영에서도 MSW worker 를 등록했다. 이미 등록된 브라우저에서
// 그 worker 가 남아 있지 않도록 운영에서는 찾아서 해제한다.
async function unregisterMockServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  try {
    const registrations = await navigator.serviceWorker.getRegistrations()
    await Promise.all(
      registrations
        .filter((r) =>
          [r.active, r.waiting, r.installing].some((w) =>
            w?.scriptURL.endsWith('/mockServiceWorker.js'),
          ),
        )
        .map((r) => r.unregister()),
    )
  } catch {
    // 해제에 실패해도 앱 렌더링은 막지 않는다.
  }
}

async function bootstrap() {
  // MSW 는 개발 서버에서만 켠다. import.meta.env.DEV 는 빌드 시 상수로 바뀌므로
  // 운영 번들에는 mocks 모듈과 msw 가 포함되지 않는다.
  if (import.meta.env.DEV) {
    const { worker } = await import('./mocks/browser')
    await worker.start({ onUnhandledRequest: 'bypass' })
  } else {
    void unregisterMockServiceWorker()
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <GoogleOAuthProvider clientId={ENV.GOOGLE_CLIENT_ID}>
        <ConfigProvider theme={theme} locale={koKR}>
          <RouterProvider router={router} />
        </ConfigProvider>
      </GoogleOAuthProvider>
    </StrictMode>,
  )
}

bootstrap()
