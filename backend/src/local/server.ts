/**
 * ローカル開発用サーバー (DynamoDB Local 不要のインメモリ実装)
 * 起動: npm run dev
 */
import * as http from 'http'
import { randomUUID } from 'crypto'

const PORT = 3001

interface Reservation {
  id: string
  startDate: string
  endDate: string
  name: string
  memo: string
  color?: string
}

interface EquipmentItem {
  id: string
  name: string
  category: string
  quantity: number
  location: string
  status: string
  notes: string
  attachment?: { key: string; name: string }
}

// ローカル用: アップロードされたファイルをメモリに保持 (key -> ファイル)
const uploads: Record<string, { data: Buffer; contentType: string }> = {}

const store: Record<string, Reservation> = {}
let nextId = 1
let nextEquipmentId = 9

const equipmentStore: Record<string, EquipmentItem> = {
  '1': { id: '1', name: 'プロジェクター', category: '映像機器', quantity: 2, location: '会議室A棚', status: '使用可能', notes: 'EPSON EB-W06' },
  '2': { id: '2', name: 'ホワイトボード', category: '会議用品', quantity: 3, location: '各会議室', status: '使用可能', notes: '' },
  '3': { id: '3', name: 'ノートPC（貸出用）', category: 'PC機器', quantity: 5, location: '総務棚B', status: '貸出中', notes: '田中さん使用中（7/1返却予定）' },
  '4': { id: '4', name: 'ポータブルスピーカー', category: '音響機器', quantity: 1, location: '総務棚A', status: '修理中', notes: '充電不良のため修理依頼中' },
  '5': { id: '5', name: 'デジタルカメラ', category: '映像機器', quantity: 1, location: '総務棚A', status: '使用可能', notes: 'Canon EOS Kiss X10' },
  '6': { id: '6', name: 'モバイルWi-Fiルーター', category: '通信機器', quantity: 3, location: '受付カウンター', status: '使用可能', notes: '' },
  '7': { id: '7', name: '延長コード（10m）', category: '電源・ケーブル', quantity: 4, location: '倉庫', status: '使用可能', notes: '' },
  '8': { id: '8', name: 'レーザーポインター', category: '会議用品', quantity: 2, location: '会議室A棚', status: '廃棄予定', notes: '電池切れ・旧型のため廃棄予定' },
}

function json(res: http.ServerResponse, status: number, body: unknown) {
  const data = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type,X-Access-Key',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  })
  res.end(data)
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url!, `http://localhost:${PORT}`)

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type,X-Access-Key',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    })
    res.end()
    return
  }

  // GET /reservations?month=YYYY-MM
  if (req.method === 'GET' && url.pathname === '/reservations') {
    const month = url.searchParams.get('month')
    if (!month) return json(res, 400, { error: 'month required' })
    const [year, m] = month.split('-').map(Number)
    const monthStart = `${month}-01`
    const lastDay = new Date(year, m, 0).getDate()
    const monthEnd = `${month}-${String(lastDay).padStart(2, '0')}`
    const result = Object.values(store).filter(
      r => r.startDate <= monthEnd && r.endDate >= monthStart
    )
    return json(res, 200, result)
  }

  // POST /reservations
  if (req.method === 'POST' && url.pathname === '/reservations') {
    let body = ''
    req.on('data', chunk => { body += chunk })
    req.on('end', () => {
      try {
        const { startDate, endDate, name, memo = '', color = '' } = JSON.parse(body)
        if (!startDate || !endDate || !name) {
          return json(res, 400, { error: 'startDate, endDate, name required' })
        }
        const id = String(nextId++)
        const reservation: Reservation = { id, startDate, endDate, name, memo, color }
        store[id] = reservation
        json(res, 201, reservation)
      } catch {
        json(res, 400, { error: 'Invalid body' })
      }
    })
    return
  }

  const idMatch = url.pathname.match(/^\/reservations\/(.+)$/)

  // PUT /reservations/:id
  if (req.method === 'PUT' && idMatch) {
    const id = idMatch[1]
    if (!store[id]) return json(res, 404, { error: 'Not found' })
    let body = ''
    req.on('data', chunk => { body += chunk })
    req.on('end', () => {
      try {
        const { startDate, endDate, name, memo = '', color = '' } = JSON.parse(body)
        if (!startDate || !endDate || !name) {
          return json(res, 400, { error: 'startDate, endDate, name required' })
        }
        store[id] = { id, startDate, endDate, name, memo, color }
        json(res, 200, store[id])
      } catch {
        json(res, 400, { error: 'Invalid body' })
      }
    })
    return
  }

  // DELETE /reservations/:id
  if (req.method === 'DELETE' && idMatch) {
    const id = idMatch[1]
    if (!store[id]) return json(res, 404, { error: 'Not found' })
    delete store[id]
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*' })
    res.end()
    return
  }

  // GET /equipment
  if (req.method === 'GET' && url.pathname === '/equipment') {
    return json(res, 200, Object.values(equipmentStore))
  }

  // POST /equipment/upload-url (本番では S3 署名付きURL。ローカルは自サーバーの /uploads/:key)
  if (req.method === 'POST' && url.pathname === '/equipment/upload-url') {
    const key = `equipment/${randomUUID()}`
    return json(res, 200, { uploadUrl: `http://localhost:${PORT}/uploads/${key}`, key })
  }

  // GET /uploads/:key (本番の S3 署名付きURL相当)
  const uploadMatch = url.pathname.match(/^\/uploads\/(equipment\/[\w-]+)$/)
  if (req.method === 'GET' && uploadMatch) {
    const file = uploads[uploadMatch[1]]
    if (!file) return json(res, 404, { error: 'Not found' })
    const name = url.searchParams.get('name') ?? 'file'
    res.writeHead(200, {
      'Content-Type': file.contentType,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Access-Control-Allow-Origin': '*',
    })
    res.end(file.data)
    return
  }

  // PUT /uploads/:key
  if (req.method === 'PUT' && uploadMatch) {
    const chunks: Buffer[] = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => {
      uploads[uploadMatch[1]] = {
        data: Buffer.concat(chunks),
        contentType: req.headers['content-type'] ?? 'application/octet-stream',
      }
      json(res, 200, {})
    })
    return
  }

  // GET /equipment/:id/attachment
  const attachmentMatch = url.pathname.match(/^\/equipment\/([^/]+)\/attachment$/)
  if (req.method === 'GET' && attachmentMatch) {
    const attachment = equipmentStore[attachmentMatch[1]]?.attachment
    const file = attachment && uploads[attachment.key]
    if (!attachment || !file) return json(res, 404, { error: 'Not found' })
    return json(res, 200, {
      url: `http://localhost:${PORT}/uploads/${attachment.key}?name=${encodeURIComponent(attachment.name)}`,
    })
  }

  // POST /equipment
  if (req.method === 'POST' && url.pathname === '/equipment') {
    let body = ''
    req.on('data', chunk => { body += chunk })
    req.on('end', () => {
      try {
        const { name, category, quantity, location, status, notes = '', attachment } = JSON.parse(body)
        if (!name || !category || !location || !status || typeof quantity !== 'number') {
          return json(res, 400, { error: 'name, category, quantity, location, status required' })
        }
        const id = String(nextEquipmentId++)
        const item: EquipmentItem = { id, name, category, quantity, location, status, notes, attachment }
        equipmentStore[id] = item
        json(res, 201, item)
      } catch {
        json(res, 400, { error: 'Invalid body' })
      }
    })
    return
  }

  const equipmentIdMatch = url.pathname.match(/^\/equipment\/(.+)$/)

  // PUT /equipment/:id
  if (req.method === 'PUT' && equipmentIdMatch) {
    const id = equipmentIdMatch[1]
    if (!equipmentStore[id]) return json(res, 404, { error: 'Not found' })
    let body = ''
    req.on('data', chunk => { body += chunk })
    req.on('end', () => {
      try {
        const { name, category, quantity, location, status, notes = '', attachment } = JSON.parse(body)
        if (!name || !category || !location || !status || typeof quantity !== 'number') {
          return json(res, 400, { error: 'name, category, quantity, location, status required' })
        }
        equipmentStore[id] = { id, name, category, quantity, location, status, notes, attachment }
        json(res, 200, equipmentStore[id])
      } catch {
        json(res, 400, { error: 'Invalid body' })
      }
    })
    return
  }

  // DELETE /equipment/:id
  if (req.method === 'DELETE' && equipmentIdMatch) {
    const id = equipmentIdMatch[1]
    if (!equipmentStore[id]) return json(res, 404, { error: 'Not found' })
    delete equipmentStore[id]
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*' })
    res.end()
    return
  }

  json(res, 404, { error: 'Not found' })
})

server.listen(PORT, () => {
  console.log(`[K2310 Local API] http://localhost:${PORT}`)
  console.log('Routes:')
  console.log('  GET    /reservations?month=YYYY-MM')
  console.log('  POST   /reservations')
  console.log('  PUT    /reservations/:id')
  console.log('  DELETE /reservations/:id')
  console.log('  GET    /equipment')
  console.log('  POST   /equipment')
  console.log('  PUT    /equipment/:id')
  console.log('  DELETE /equipment/:id')
  console.log('  POST   /equipment/upload-url')
  console.log('  GET    /equipment/:id/attachment')
})
