import Markdown from 'react-markdown'
import remarkCjkFriendly from 'remark-cjk-friendly'
import remarkGfm from 'remark-gfm'

import CardSurface from '../../components/a2ui/CardSurface'
import { shortName } from './messages'
import type { Message } from './messages'

// 한국어는 '**없음(0원)**고'처럼 괄호 뒤에 조사가 붙어, 표준 규칙으로는 굵은 글씨가
// 별표로 남는다. remark-cjk-friendly가 이를 바로잡는다.
const PLUGINS = [remarkGfm, remarkCjkFriendly]

function ToolChips({ tools }: { tools: string[] }) {
  if (tools.length === 0) return null
  return (
    <div
      data-testid="assistant-tools"
      style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}
    >
      {tools.map((label) => (
        <span
          key={label}
          className="mono"
          style={{
            fontSize: 10,
            padding: '2px 6px',
            borderRadius: 999,
            background: 'var(--accent-dim)',
            color: 'var(--accent-hi)',
          }}
        >
          조회 · {label}
        </span>
      ))}
    </div>
  )
}

function Bubble({ message }: { message: Message }) {
  const isUser = message.role === 'user'
  return (
    <div
      data-testid={`assistant-message-${message.role}`}
      style={{
        alignSelf: isUser ? 'flex-end' : 'stretch',
        maxWidth: isUser ? '80%' : '100%',
        padding: '10px 14px',
        borderRadius: 'var(--radius-sm)',
        background: isUser ? 'var(--card-hi)' : 'transparent',
        border: isUser ? 'none' : '1px solid var(--border)',
        fontSize: 14,
        lineHeight: 1.6,
        minWidth: 0,
        overflowX: 'auto',
        overflowWrap: 'anywhere',
      }}
    >
      {isUser && !message.mine && message.author && (
        <div className="muted" style={{ fontSize: 11 }}>
          {shortName(message.author)}
        </div>
      )}
      {!isUser && <ToolChips tools={message.tools} />}
      {message.blocks.map((block, i) => {
        if (block.type === 'ui') {
          return block.ui ? <CardSurface key={i} message={block.ui} /> : null
        }
        return isUser ? (
          <div key={i} style={{ whiteSpace: 'pre-wrap' }}>
            {block.text}
          </div>
        ) : (
          <div key={i} className="assistant-markdown">
            <Markdown remarkPlugins={PLUGINS}>{block.text}</Markdown>
          </div>
        )
      })}
      {message.pending && message.blocks.length === 0 && (
        <div className="muted" style={{ fontSize: 12 }}>
          {message.tools.length > 0 ? '데이터를 보고 있어요…' : '생각 중…'}
        </div>
      )}
      {message.error && (
        <div style={{ fontSize: 12, color: 'var(--bad)', marginTop: 4 }}>
          ⚠ {message.error}
        </div>
      )}
    </div>
  )
}

export default Bubble
