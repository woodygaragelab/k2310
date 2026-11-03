import { useState, useEffect } from 'react'
import type { ReactNode } from 'react'
import { getAccessKey, setAccessKey, verifyAccessKey, AUTH_FAILED_EVENT } from '../api/client'
import './NameModal.css'

// 合言葉が保存・承認されるまで children を表示しない
export function AccessKeyGate({ children }: { children: ReactNode }) {
  const [authed, setAuthed] = useState(() => getAccessKey() !== '')
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)

  // API が合言葉を拒否したら入力画面に戻す
  useEffect(() => {
    const onFailed = () => {
      setAuthed(false)
      setError('合言葉が正しくありません。もう一度入力してください')
    }
    window.addEventListener(AUTH_FAILED_EVENT, onFailed)
    return () => window.removeEventListener(AUTH_FAILED_EVENT, onFailed)
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const key = input.trim()
    if (!key) return
    setChecking(true)
    setError('')
    try {
      if (await verifyAccessKey(key)) {
        setAccessKey(key)
        setInput('')
        setAuthed(true)
      } else {
        setError('合言葉が正しくありません')
      }
    } catch {
      setError('サーバーに接続できませんでした')
    } finally {
      setChecking(false)
    }
  }

  if (authed) return <>{children}</>

  return (
    <div className="modal-overlay">
      <form className="modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2>合言葉を入力（現地町名のアルファベット表記9文字）</h2>
        </div>
        <div className="modal-body">
          <input
            type="password"
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder="合言葉"
            className="name-input"
            autoComplete="current-password"
            autoFocus
          />
          {error && <span className="attachment-error">{error}</span>}
        </div>
        <div className="modal-footer">
          <button type="submit" className="btn-save" disabled={checking || !input.trim()}>
            {checking ? '確認中...' : '開く'}
          </button>
        </div>
      </form>
    </div>
  )
}
