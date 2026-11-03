import { APIGatewayRequestAuthorizerHandler } from 'aws-lambda'
import { timingSafeEqual } from 'crypto'

const ACCESS_KEY = process.env.ACCESS_KEY ?? ''

function matches(provided: string | undefined): boolean {
  if (!ACCESS_KEY || !provided) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(ACCESS_KEY)
  return a.length === b.length && timingSafeEqual(a, b)
}

// X-Access-Key ヘッダーが合言葉と一致したときだけ API 全体を許可する
export const handler: APIGatewayRequestAuthorizerHandler = async (event) => {
  const headers = Object.fromEntries(
    Object.entries(event.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
  )
  const allowed = matches(headers['x-access-key'])

  // 結果はキャッシュされるため、特定メソッドではなく API 全体に対するポリシーにする
  const [arnBase] = event.methodArn.split('/', 1)
  return {
    principalId: 'family',
    policyDocument: {
      Version: '2012-10-17',
      Statement: [{
        Action: 'execute-api:Invoke',
        Effect: allowed ? 'Allow' : 'Deny',
        Resource: `${arnBase}/*`,
      }],
    },
  }
}
