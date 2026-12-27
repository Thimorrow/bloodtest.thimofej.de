import { blood } from './blood.js'
import { EDITS, APIS } from './reports.js'
import { BENCH } from './bench.js'

const $ = s => document.querySelector(s)
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }

/** One of several buttons: click, arrow keys, one tab stop. */
function choice(list, names, role, pick) {
  const mark = role === 'tab' ? 'ariaSelected' : 'ariaChecked'
  const all = names.map(n => el('button', { type: 'button', role, textContent: n }))
  const select = (b, focus) => {
    if (b[mark] === 'true') return
    for (const o of all) { o[mark] = String(o === b); o.tabIndex = o === b ? 0 : -1 }
    if (focus) b.focus()
    pick(all.indexOf(b))
  }
  list.append(...all)
  list.addEventListener('click', e => { const b = e.target.closest('button'); if (b) select(b) })
  list.addEventListener('keydown', e => {
    const at = all.indexOf(document.activeElement)
    const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    select(all.at(to % all.length), true)
  })
  select(all[0])
  return all
}

/* hero */
{
  const hero = $('.hero')
  let scene = null
  try { scene = blood(hero, $('#blood'), $('h1')) } catch (e) { console.error(e) }
  hero.classList.add(scene ? 'live' : 'plain')
  choice($('#edits'), EDITS.map(e => e.code), 'radio', i => {
    const { passed, failed, range, first } = EDITS[i]
    $('#report b').textContent = failed ? `${failed} failed, ${passed} passed` : `${passed} passed`
    $('#report code').textContent = first
    hero.classList.toggle('broken', failed > 0)
    scene?.show(n => range && n >= range[0] && n <= range[1] && (n - range[0]) % range[2] === 0)
  })
}

/* copy */
{
  const b = $('.copy'), label = b.lastElementChild
  let timer
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); label.textContent = 'copied' }
    catch { getSelection().selectAllChildren(b.firstElementChild); label.textContent = 'select' }
    clearTimeout(timer)
    timer = setTimeout(() => { label.textContent = 'copy' }, 1500)
  })
}

/* benchmarks: every run is a dot, stacked where they would overlap */
function chart(root, rows, max, marks) {
  const NS = 'http://www.w3.org/2000/svg'
  const svgs = rows.map(r => {
    const svg = document.createElementNS(NS, 'svg')
    svg.setAttribute('role', 'img')
    svg.setAttribute('aria-label', `${r.name}: median ${r.median} ms, ${r.ms.length} runs from ${r.ms[0]} to ${r.ms.at(-1)} ms`)
    const ours = r.name.startsWith('Bloodtest')
    root.append(el('div', { className: ours ? 'row ours' : 'row' }, el('span', { textContent: r.name }), svg, el('strong', { textContent: `${r.median.toFixed(1)} ms` })))
    return svg
  })
  const axis = el('div', { className: 'axis', ariaHidden: true }, ...marks.map(m => { const s = el('span', { textContent: m }); s.style.left = m / max * 100 + '%'; return s }))
  root.append(axis)
  new ResizeObserver(() => rows.forEach((r, i) => {
    const svg = svgs[i], w = svg.clientWidth, mid = svg.clientHeight / 2
    let R = w < 500 ? 3.5 : 5, put
    for (; ; R -= .25) {  // the largest dots that still fit the row
      put = []
      for (const ms of r.ms) {
        const x = ms / max * w
        let y = 0
        for (let k = 0; put.some(p => Math.hypot(p[0] - x, p[1] - y) < R * 1.9); k++) y = Math.ceil((k + 1) / 2) * R * (k % 2 ? -1 : 1) * .5
        put.push([x, y])
      }
      if (R <= 1.5 || put.every(p => Math.abs(p[1]) + R <= mid)) break
    }
    const m = r.median / max * w
    svg.innerHTML = put.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${(mid + y).toFixed(1)}" r="${R}"/>`).join('') + `<path d="M${m} -2V${mid * 2 + 2}"/>`
  })).observe(root)
}
chart($('#save'), BENCH.save, 25, [0, 5, 10, 15, 20, 25])
chart($('#fresh'), BENCH.fresh, 500, [0, 100, 200, 300, 400, 500])

/* test APIs */
{
  const paint = source => {
    const pre = el('pre')
    for (const part of source.trimEnd().split(/(\b(?:import|from)\b|"[^"]*")/)) {
      pre.append(/^"/.test(part) ? el('s', { textContent: part }) : /^(import|from)$/.test(part) ? el('i', { textContent: part }) : part)
    }
    return pre
  }
  const panels = APIS.map((a, i) => {
    const p = paint(a.source)
    Object.assign(p, { id: 'api-' + i, role: 'tabpanel', hidden: true })
    p.setAttribute('aria-label', a.name)
    return p
  })
  $('#sources').append(...panels)
  choice($('#apis'), APIS.map(a => a.name), 'tab', i => panels.forEach((p, j) => { p.hidden = i !== j }))
    .forEach((t, i) => t.setAttribute('aria-controls', 'api-' + i))
}
