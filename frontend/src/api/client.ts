import type { Reservation, EquipmentItem, EquipmentAttachment } from '../types'

const API_BASE = import.meta.env.VITE_API_URL ?? '/api'

const ACCESS_KEY_STORAGE = 'k2310.accessKey'

export function getAccessKey(): string {
  try {
    return localStorage.getItem(ACCESS_KEY_STORAGE) ?? ''
  } catch {
    return ''
  }
}

export function setAccessKey(key: string): void {
  try {
    if (key) localStorage.setItem(ACCESS_KEY_STORAGE, key)
    else localStorage.removeItem(ACCESS_KEY_STORAGE)
  } catch {
    // 保存できない環境では、リロードすると再入力になるだけ
  }
}

// 合言葉が拒否されたら呼び出し側 (App) に知らせて入力画面に戻す
export const AUTH_FAILED_EVENT = 'k2310:auth-failed'

// 全 API 呼び出しの共通入口。X-Access-Key を付け、401/403 なら合言葉を破棄する
async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...init.headers, 'X-Access-Key': getAccessKey() },
  })
  if (res.status === 401 || res.status === 403) {
    setAccessKey('')
    window.dispatchEvent(new Event(AUTH_FAILED_EVENT))
  }
  return res
}

// 合言葉が正しいかを軽いリクエストで確認する (true: 有効 / false: 無効)
export async function verifyAccessKey(key: string): Promise<boolean> {
  const res = await fetch(`${API_BASE}/equipment`, { headers: { 'X-Access-Key': key } })
  return res.status !== 401 && res.status !== 403
}

export async function fetchMonthReservations(year: number, month: number): Promise<Reservation[]> {
  const monthStr = `${year}-${String(month).padStart(2, '0')}`
  const res = await apiFetch(`/reservations?month=${monthStr}`)
  if (!res.ok) throw new Error(`Failed to fetch reservations: ${res.status}`)
  return res.json()
}

export async function createReservation(startDate: string, endDate: string, name: string, memo: string, isCancelled: boolean, isProvisional: boolean, color: string): Promise<Reservation> {
  const res = await apiFetch(`/reservations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ startDate, endDate, name, memo, isCancelled, isProvisional, color }),
  })
  if (!res.ok) throw new Error(`Failed to create reservation: ${res.status}`)
  return res.json()
}

export async function updateReservation(id: string, startDate: string, endDate: string, name: string, memo: string, isCancelled: boolean, isProvisional: boolean, color: string): Promise<Reservation> {
  const res = await apiFetch(`/reservations/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ startDate, endDate, name, memo, isCancelled, isProvisional, color }),
  })
  if (!res.ok) throw new Error(`Failed to update reservation: ${res.status}`)
  return res.json()
}

export async function deleteReservation(id: string): Promise<void> {
  const res = await apiFetch(`/reservations/${id}`, { method: 'DELETE' })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error ?? `Failed to delete reservation: ${res.status}`)
  }
}

export async function fetchEquipment(): Promise<EquipmentItem[]> {
  const res = await apiFetch(`/equipment`)
  if (!res.ok) throw new Error(`Failed to fetch equipment: ${res.status}`)
  return res.json()
}

export async function createEquipment(item: Omit<EquipmentItem, 'id'>): Promise<EquipmentItem> {
  const res = await apiFetch(`/equipment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(item),
  })
  if (!res.ok) throw new Error(`Failed to create equipment: ${res.status}`)
  return res.json()
}

export async function updateEquipment(id: string, item: Omit<EquipmentItem, 'id'>): Promise<EquipmentItem> {
  const res = await apiFetch(`/equipment/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(item),
  })
  if (!res.ok) throw new Error(`Failed to update equipment: ${res.status}`)
  return res.json()
}

// 添付ファイルを新しいタブで開く。認証ヘッダーが要るため <a href> ではなくこの関数を使う
export async function openEquipmentAttachment(id: string): Promise<void> {
  // iOS Safari 等のポップアップブロック対策として、クリック直後に空タブを開いておく
  const tab = window.open('', '_blank')
  try {
    const res = await apiFetch(`/equipment/${id}/attachment`)
    if (!res.ok) throw new Error(`Failed to get attachment: ${res.status}`)
    const { url } = await res.json()
    if (tab) tab.location.href = url
    else window.location.href = url
  } catch (err) {
    tab?.close()
    throw err
  }
}

export async function uploadEquipmentAttachment(file: File): Promise<EquipmentAttachment> {
  const contentType = file.type || 'application/octet-stream'
  const res = await apiFetch(`/equipment/upload-url`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contentType }),
  })
  if (!res.ok) throw new Error(`Failed to get upload url: ${res.status}`)
  const { uploadUrl, key } = await res.json()

  const put = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file })
  if (!put.ok) throw new Error(`Failed to upload file: ${put.status}`)
  return { key, name: file.name }
}

export async function deleteEquipment(id: string): Promise<void> {
  const res = await apiFetch(`/equipment/${id}`, { method: 'DELETE' })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error ?? `Failed to delete equipment: ${res.status}`)
  }
}
