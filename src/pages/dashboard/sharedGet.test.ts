import { afterEach, describe, expect, it, vi } from 'vitest'

import { sharedGet } from './sharedGet'
import { apiClient } from '../../api'

vi.mock('../../api', () => ({
  apiClient: { get: vi.fn() },
}))

const mockedGet = vi.mocked(apiClient.get)

afterEach(() => vi.clearAllMocks())

describe('sharedGet', () => {
  it('동시에 부르면 요청 하나를 함께 쓴다', async () => {
    mockedGet.mockResolvedValue({ data: 1 })
    const [a, b] = await Promise.all([sharedGet('/x'), sharedGet('/x')])
    expect(a).toBe(b)
    expect(mockedGet).toHaveBeenCalledTimes(1)
  })

  it('끝난 뒤 다시 부르면 새로 읽는다', async () => {
    mockedGet.mockResolvedValue({ data: 1 })
    await sharedGet('/x')
    await sharedGet('/x')
    expect(mockedGet).toHaveBeenCalledTimes(2)
  })

  it('실패해도 다음 요청은 새로 보낸다', async () => {
    mockedGet.mockRejectedValueOnce(new Error('x'))
    await expect(sharedGet('/x')).rejects.toThrow('x')
    mockedGet.mockResolvedValueOnce({ data: 2 })
    await expect(sharedGet('/x')).resolves.toEqual({ data: 2 })
  })

  it('주소가 다르면 따로 부른다', async () => {
    mockedGet.mockResolvedValue({ data: 1 })
    await Promise.all([sharedGet('/x'), sharedGet('/y')])
    expect(mockedGet).toHaveBeenCalledTimes(2)
  })
})
