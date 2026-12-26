import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Drawer, Input, Popconfirm } from 'antd'
import { Link } from 'react-router-dom'

import { apiClient } from '../../api'
import type { ConversationResponse } from '../../types/assistant'
import { formatTime, shortName } from './messages'

const PAGE_SIZE = 30
const URL = '/v1/assistant/conversations'

/** 가구 구성원 모두의 대화 기록. 열 때마다 새로 읽는다. */
function HistoryDrawer({
  open,
  currentId,
  onClose,
  onRemoved,
}: {
  open: boolean
  currentId?: string
  onClose: () => void
  onRemoved: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<ConversationResponse[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // 늦게 도착한 앞 검색의 결과가 새 결과를 덮지 않게 한다.
  const latest = useRef(0)

  const load = useCallback(async (text: string, offset: number) => {
    const request = ++latest.current
    setError(null)
    try {
      const { data } = await apiClient.get<ConversationResponse[]>(URL, {
        params: { query: text || undefined, limit: PAGE_SIZE, offset },
      })
      if (request !== latest.current) return
      setItems((prev) => (offset === 0 ? data : [...(prev ?? []), ...data]))
      setHasMore(data.length === PAGE_SIZE)
    } catch {
      if (request === latest.current) setError('기록을 불러오지 못했습니다.')
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => load(query.trim(), 0), query ? 300 : 0)
    return () => clearTimeout(timer)
  }, [open, query, load])

  const remove = async (id: string) => {
    setError(null)
    try {
      await apiClient.delete(`${URL}/${id}`)
      setItems((prev) => (prev ?? []).filter((c) => c.id !== id))
      onRemoved(id)
    } catch {
      setError('대화를 지우지 못했습니다.')
    }
  }

  return (
    <Drawer title="대화 기록" open={open} onClose={onClose} size={420}>
      <Input
        aria-label="기록 검색"
        placeholder="제목이나 내용으로 찾기"
        allowClear
        value={query}
        maxLength={100}
        onChange={(e) => setQuery(e.target.value)}
      />
      {error && (
        <div role="alert" style={{ color: 'var(--bad)', marginTop: 12 }}>
          {error}
        </div>
      )}
      {items === null && !error && (
        <div className="muted" style={{ marginTop: 12 }}>
          불러오는 중…
        </div>
      )}
      {items?.length === 0 && (
        <div className="muted" style={{ marginTop: 12 }}>
          {query.trim()
            ? '찾는 대화가 없습니다.'
            : '아직 나눈 대화가 없습니다.'}
        </div>
      )}
      <ul className="ask-history">
        {items?.map((c) => (
          <li key={c.id}>
            <Link
              to={`/assistant/${c.id}`}
              onClick={onClose}
              aria-current={c.id === currentId ? 'page' : undefined}
            >
              <div style={{ fontSize: 14, overflowWrap: 'anywhere' }}>
                {c.title}
              </div>
              <div className="muted" style={{ fontSize: 11 }}>
                {c.mine ? '나' : shortName(c.author)} ·{' '}
                {formatTime(c.updated_at)}
              </div>
            </Link>
            {c.mine && (
              <Popconfirm
                title="이 대화를 지울까요?"
                description="다른 구성원의 기록에서도 사라집니다."
                okText="지우기"
                cancelText="취소"
                onConfirm={() => remove(c.id)}
              >
                <Button
                  size="small"
                  type="text"
                  aria-label={`${c.title} 지우기`}
                >
                  지우기
                </Button>
              </Popconfirm>
            )}
          </li>
        ))}
      </ul>
      {hasMore && (
        <Button block onClick={() => load(query.trim(), items?.length ?? 0)}>
          더 보기
        </Button>
      )}
    </Drawer>
  )
}

export default HistoryDrawer
