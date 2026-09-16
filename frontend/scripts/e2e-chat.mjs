/**
 * 챗봇·검색 화면을 **실제 프론트 + 실제 백엔드 + 실제 모델**로 클릭해 점검한다.
 *
 * <pre>
 *   # 1) 백엔드를 띄운다 (backend/.env에 GETIT_SEARCH_OPENAI_API_KEY 필요)
 *   # 2) 프론트를 실제 API 모드로 띄운다 (frontend/.env.local: VITE_USE_MOCK_API=false)
 *   # 3) 크로미움을 CDP 포트로 띄운다
 *   chromium --headless=new --remote-debugging-port=9222 --no-sandbox about:blank
 *   # 4) 돌린다
 *   node scripts/e2e-chat.mjs
 * </pre>
 *
 * 왜 이것이 필요한가 — 단위 테스트는 `fetch`를 스텁하므로 **실제 요청이 400인 것을 잡지
 * 못한다.** 실제로 `filter-options`에 `sort`를 실어 보내 두 번째 턴이 통째로 오류였는데
 * 650개 단위 테스트가 전부 통과하고 있었다. 모델 응답이 매번 같지 않다는 점도 스텁으로는
 * 드러나지 않는다. 이 스크립트로 잡은 실제 결함이 네 건이다.
 *
 * CI에서는 돌지 않는다 — 실제 모델 호출(문장당 1회)과 적재된 매물이 필요하다. 손으로
 * 확인할 때 쓴다. 전제 조건은 `scripts/README.md`에 있다.
 *
 * 환경 변수: `E2E_BASE`(기본 http://localhost:5173) `E2E_API`(기본 http://localhost:8080)
 * `E2E_EMAIL` `E2E_PASSWORD` `E2E_CDP`(기본 http://127.0.0.1:9222)
 */
const BASE = process.env.E2E_BASE ?? 'http://localhost:5173'
const API = process.env.E2E_API ?? 'http://localhost:8080'
const CDP = process.env.E2E_CDP ?? 'http://127.0.0.1:9222'
const EMAIL = process.env.E2E_EMAIL ?? 'buyer@getit.local'
const PASSWORD = process.env.E2E_PASSWORD ?? 'Test1234!'

const list = await (await fetch(`${CDP}/json/list`)).json()
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl)
let id = 0; const pending = new Map()
await new Promise((r) => (ws.onopen = r))
const bad = []          // 4xx/5xx 응답
const consoleErrors = []
ws.onmessage = (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? m.error); pending.delete(m.id); return }
  if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) {
    bad.push(m.params.response.status + ' ' + m.params.response.url.replace(API, ''))
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    consoleErrors.push((m.params.args?.[0]?.value ?? '').toString().slice(0, 120))
  }
}
const send = (m, p = {}) => new Promise((res) => { const n = ++id; pending.set(n, res); ws.send(JSON.stringify({ id: n, method: m, params: p })) })
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }))?.result?.value
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? '  통과' : '  실패'} ${name}${detail ? ' — ' + detail : ''}`) }

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await send('Page.navigate', { url: `${BASE}/login` })
await wait(3000)
await ev(`(() => { const set=(s,v)=>{const el=document.querySelector(s);Object.getOwnPropertyDescriptor(el.constructor.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}))}
  set('input[type=email], input[name=email]', ${JSON.stringify(EMAIL)}); set('input[type=password]', ${JSON.stringify(PASSWORD)}); document.querySelector('form').requestSubmit() })()`)
await wait(3500)

const turns = () => ev(`document.querySelectorAll('ol > li').length`)
// 봇이 하는 말은 마지막 답 박스의 **첫** p다. 카드 안에도 p가 있어 마지막 p를 읽으면
// `정가 160,000원`이 잡힌다.
const lastBot = () => ev(`(() => { const s=[...document.querySelectorAll('ol li section')].pop(); return s ? (s.querySelector('p')?.textContent ?? '') : '' })()`)
const suggestions = () => ev(`JSON.stringify([...document.querySelectorAll('button[aria-label$="조건 넣기"]')].map(b=>b.textContent.trim()))`)
const applied = () => ev(`JSON.stringify([...document.querySelectorAll('button[aria-label$="조건 빼기"]')].map(b=>b.textContent.trim()))`)
const errorText = () => ev(`(() => { const t=document.body.innerText; return ['요청 형식을 확인해','불러오지 못했','검색하지 못했'].filter(w=>t.includes(w)) })()`)
const cards = () => ev(`document.querySelectorAll('ol li a[href^="/tickets/"]').length`)
const agentLink = () => ev(`Boolean(document.querySelector('ol li a[href="/agents/new"]'))`)

async function ask(query) {
  const before = await turns()
  await ev(`(() => { const el=document.querySelector('input[aria-label="메시지"]')
    Object.getOwnPropertyDescriptor(el.constructor.prototype,'value').set.call(el, ${JSON.stringify(query)})
    el.dispatchEvent(new Event('input',{bubbles:true})); el.form.querySelector('button[type=submit]').click() })()`)
  // 답이 그려질 때까지 기다린다. 턴 수만 보면 사용자 말풍선만 생긴 상태를 답으로 읽는다.
  for (let i = 0; i < 40; i++) {
    await wait(500)
    if ((await turns()) >= before + 2 && (await lastBot()).trim()) break
  }
  await wait(400)
  return { message: await lastBot(), suggestions: JSON.parse(await suggestions()), applied: JSON.parse(await applied()), cards: await cards() }
}

async function fresh() { await send('Page.navigate', { url: `${BASE}/search/chat` }); await wait(2500) }

console.log('\n■ 챗봇 — 정상 경로')
await fresh()
let r = await ask('콘서트 2장')
check('콘서트가 대중음악으로 옮겨져 결과가 나온다', r.cards > 0 && /건/.test(r.message), `${r.message} · 카드 ${r.cards}`)
check('제안이 3개 이하다', r.suggestions.length <= 3, r.suggestions.join(' / '))
check('걸린 조건을 다시 권하지 않는다', !r.suggestions.some((s) => r.applied.some((a) => s.includes(a.replace(/\s*×$/, '')))), `걸림 ${r.applied} / 제안 ${r.suggestions}`)

console.log('\n■ 챗봇 — 제안 칩 클릭')
const beforeCount = r.message
const beforeTurns = await turns()
await ev(`document.querySelector('button[aria-label$="조건 넣기"]').click()`)
for (let i = 0; i < 30; i++) { await wait(500); if ((await turns()) > beforeTurns) break }
await wait(1500)
check('클릭하면 새 턴이 생긴다', (await turns()) > beforeTurns, `${beforeTurns} → ${await turns()}`)
check('클릭 후 오류 문구가 없다', (await errorText()).length === 0, (await errorText()).join(','))
const after = await lastBot()
check('건수가 줄어든다', after !== beforeCount, `${beforeCount} → ${after}`)

console.log('\n■ 챗봇 — 조건 칩 빼기')
const t2 = await turns()
await ev(`document.querySelector('button[aria-label$="조건 빼기"]').click()`)
for (let i = 0; i < 30; i++) { await wait(500); if ((await turns()) > t2) break }
await wait(1500)
check('빼면 새 턴이 생기고 오류가 없다', (await turns()) > t2 && (await errorText()).length === 0)

console.log('\n■ 챗봇 — 0건 경우')
for (const [query, expect] of [['내년 3월 뮤지컬', /없어요/], ['아이유 콘서트 VIP', /없어요/]]) {
  await fresh()
  const z = await ask(query)
  const link = await agentLink()
  check(`'${query}' → 없다고 말한다`, expect.test(z.message), z.message)
  check(`'${query}' → 카드를 안 보여준다`, z.cards === 0, `카드 ${z.cards}`)
  check(`'${query}' → 예약구매 길을 준다`, link)
  check(`'${query}' → 대안을 준다`, z.suggestions.length > 0, z.suggestions.join(' / '))
}

console.log('\n■ 챗봇 — 어휘 매핑')
for (const query of ['클래식 1층', '국악 연석']) {
  await fresh()
  const m = await ask(query)
  check(`'${query}' → 결과가 있다`, m.cards > 0, `${m.message} · 카드 ${m.cards}`)
  check(`'${query}' → 조건을 미지원으로 버리지 않는다`, !/기준을 정할 수 없어서/.test(m.message), m.message)
}

console.log('\n■ 챗봇 — 범위 밖 표현')
await fresh()
r = await ask('10만원 이하 좋은 자리')
check('가격 상한을 안내한다', /가격으로 걸 수 없어서/.test(r.message), r.message)
await fresh()
r = await ask('자동구매 등록해줘')
check('검색 밖 요청을 안내한다', /검색으로 할 수 있는 일이 아니/.test(r.message), r.message)
// 못 알아들은 것으로 읽히지 않게 결과를 내지 않는다. 사용자가 원한 것은 예약구매 화면이다.
check('검색 밖 요청에 매물을 쏟지 않는다', r.cards === 0 && (await agentLink()), `카드 ${r.cards}`)
check('검색 밖 요청에 0건 문구를 덧붙이지 않는다', !/조건에 맞는 매물이 없어요/.test(r.message), r.message)

console.log('\n■ 검색 화면')
await send('Page.navigate', { url: `${BASE}/search` })
await wait(4000)
const genres = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('div[role="group"][aria-label="장르"] button')].map(b=>b.textContent.trim()))`))
check('장르가 적재된 값과 건수로 나온다', genres.length > 0 && !genres.some((g) => g.includes('콘서트')), genres.slice(0, 3).join(' / '))
await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith('필터')).click()`)
await wait(1200)
// 모달은 Radix Dialog다 — 네이티브 `<dialog>`가 아니므로 역할로 찾는다.
const axes = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('[role="dialog"] p')].map(p=>p.textContent.trim()).filter(Boolean))`))
check('필터 시트에 축이 나온다', axes.length >= 5, axes.join(' / '))
// 고르기와 적용은 다른 클릭이다. 같은 틱에 넣으면 React가 첫 상태를 반영하기 전에
// 적용 핸들러가 옛 초안을 읽는다 — 사람은 그렇게 누를 수 없다.
const picked = await ev(`Boolean([...document.querySelectorAll('[role="dialog"] button')].find(x=>/^2매/.test(x.textContent.trim())))`)
await ev(`[...document.querySelectorAll('[role="dialog"] button')].find(x=>/^2매/.test(x.textContent.trim()))?.click()`)
await wait(700)
await ev(`[...document.querySelectorAll('[role="dialog"] button')].find(x=>x.textContent.trim()==='적용')?.click()`)
await wait(3000)
check('필터 시트에서 값을 고르고 적용할 수 있다', picked)
check('필터를 적용하면 칩이 남고 건수가 바뀐다',
  (await ev(`Boolean(document.querySelector('button[aria-label$="조건 빼기"]'))`))
  && !(await ev(`document.querySelector('h2')?.textContent`)).startsWith('586')
  && (await errorText()).length === 0,
  await ev(`document.querySelector('h2')?.textContent`))

console.log('\n■ 전반')
check('4xx/5xx 응답이 없다', bad.length === 0, bad.join(' , '))
check('콘솔 오류가 없다', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' , '))
check('가로 스크롤 넘침이 없다', !(await ev('document.documentElement.scrollWidth > document.documentElement.clientWidth')))

const failed = results.filter((x) => !x.ok)
console.log(`\n===== ${results.length - failed.length}/${results.length} 통과`)
failed.forEach((f) => console.log('  실패:', f.name, '—', f.detail))
ws.close()
process.exit(failed.length === 0 ? 0 : 1)
