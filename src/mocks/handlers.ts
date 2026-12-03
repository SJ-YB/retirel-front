import type { RequestHandler } from 'msw'

// 개발 서버(npm run dev)에서만 쓰는 MSW 핸들러. 운영 빌드에서는 MSW 를 켜지 않는다.
// 화면은 백엔드 버전 경로(`/v1/...`)를 부르므로, 백엔드 없이 화면을 볼 때는
// 그 경로를 가로채는 핸들러를 여기에 추가한다. 처리하지 않은 요청은 실제 네트워크로 나간다.
export const handlers: RequestHandler[] = []
