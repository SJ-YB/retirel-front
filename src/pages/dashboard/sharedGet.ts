import { apiClient } from '../../api'

// 진행 중인 GET 요청(주소별). 끝나면 지운다.
const inflight = new Map<string, Promise<unknown>>()

/**
 * 같은 주소를 동시에 부르는 카드들이 요청 하나를 함께 쓴다.
 *
 * 홈 대시보드는 브릿지·인출·은퇴 시점 카드가 같은 /v1/bridge 등을 동시에 읽는다.
 * 각자 부르면 백엔드(SQLite)가 같은 계산을 여러 번 하며 잠금을 오래 잡는다.
 * 결과를 보관하지는 않는다. 요청이 끝난 뒤 다시 부르면 새로 읽는다.
 */
export function sharedGet<T>(url: string): Promise<{ data: T }> {
  const pending = inflight.get(url)
  if (pending) return pending as Promise<{ data: T }>
  const request = apiClient.get<T>(url).finally(() => inflight.delete(url))
  inflight.set(url, request)
  return request
}
