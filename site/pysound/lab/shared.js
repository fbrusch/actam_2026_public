// What the lab and the editor share: the diff of lines, the code editor, putting a page together,
// downloading it, opening it on CodePen.

export const SITE = new URL('../', import.meta.url).href     // where pysound.js is, here
export const PUBLIC = 'https://actam.bruschi.dev/pysound/'   // the same, on the course site

// --- Lines: a longest common subsequence, then the lines that are the same, added, removed ---
export function diffOps(text, old) {
  const a = text.split('\n'), b = old.split('\n')
  const L = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const ops = []
  let i = 0, j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { ops.push({ type: 'same', line: a[i] }); i++; j++ }
    else if (L[i][j + 1] >= L[i + 1][j]) { ops.push({ type: 'del', line: b[j] }); j++ }
    else { ops.push({ type: 'add', line: a[i] }); i++ }
  }
  for (; i < a.length; i++) ops.push({ type: 'add', line: a[i] })
  for (; j < b.length; j++) ops.push({ type: 'del', line: b[j] })
  return ops
}
const blank = (line) => line.trim() === ''
export function changes(text, old) {          // which lines of text are new, and how many lines went
  if (old === undefined) return { fresh: text.split('\n').map(() => false), added: 0, removed: 0 }
  const fresh = [], ops = diffOps(text, old)
  let removed = 0
  for (const o of ops) {
    if (o.type === 'del') { if (!blank(o.line)) removed++ }
    else fresh.push(o.type === 'add' && !blank(o.line))
  }
  return { fresh, added: fresh.filter(Boolean).length, removed }
}

// --- Colours: highlight.js colours the code; the lines are split keeping the open spans ---
const HL = 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/es/'
const LANG = { py: 'python', js: 'javascript', css: 'css', html: 'xml' }
let hljs = null
const hljsReady = (async () => {
  try {
    const core = (await import(HL + 'core.min.js')).default
    for (const lang of new Set(Object.values(LANG)))
      core.registerLanguage(lang, (await import(`${HL}languages/${lang}.min.js`)).default)
    hljs = core
  } catch { /* offline: plain text */ }
})()
function splitLines(html) {                    // one piece of HTML per line, each with its spans closed
  const out = [], open = []
  let cur = ''
  for (const part of html.split(/(<span[^>]*>|<\/span>|\n)/)) {
    if (part === '\n') { out.push(cur + '</span>'.repeat(open.length)); cur = open.join('') }
    else if (part.startsWith('<span')) { open.push(part); cur += part }
    else if (part === '</span>') { open.pop(); cur += part }
    else cur += part
  }
  out.push(cur + '</span>'.repeat(open.length))
  return out
}
function colour(text, file) {                  // the lines of text as HTML, or null without colours
  if (!hljs || !LANG[file]) return null
  try { return splitLines(hljs.highlight(text, { language: LANG[file], ignoreIllegals: true }).value) }
  catch { return null }
}

// --- The editor: a textarea over a <pre> that marks the lines; tabs for the files ---
export function codeEditor({ tabs, textarea, marks, onRun = null, onChange = () => {}, showRemoved = false }) {
  let files = {}, before = null, current = null, view = false
  const box = textarea.parentElement
  for (const b of tabs.querySelectorAll('[data-file]')) b.dataset.label = b.textContent

  function sync() { if (current) files[current] = textarea.value }
  function line(text, cls, html) {
    const div = document.createElement('div')
    if (html) div.innerHTML = html
    else div.textContent = text || ' '
    if (cls) div.className = cls
    return div
  }
  function paint() {
    const text = textarea.value, old = before?.[current]
    const viewing = view && old !== undefined
    box.classList.toggle('view', viewing)
    box.classList.toggle('colours', !!(hljs && LANG[current]))
    if (viewing) {
      marks.replaceChildren(...diffOps(text, old).map((o) =>
        line(o.line, o.type === 'add' && !blank(o.line) ? 'new' : o.type === 'del' && !blank(o.line) ? 'del' : '',
             o.type === 'del' ? null : colour(o.line, current)?.[0])))
    } else {
      const { fresh } = changes(text, old), html = colour(text, current)
      marks.replaceChildren(...text.split('\n').map((t, i) => line(t, fresh[i] ? 'new' : '', html?.[i])))
      marks.scrollTop = textarea.scrollTop
      marks.scrollLeft = textarea.scrollLeft
    }
    for (const b of tabs.querySelectorAll('[data-file]')) {
      const k = b.dataset.file
      const { added, removed } = changes(k === current ? text : files[k] ?? '', before?.[k])
      const n = showRemoved ? [added && `+${added}`, removed && `−${removed}`].filter(Boolean).join(' ') : added || ''
      b.innerHTML = ''
      b.append(b.dataset.label)
      if (n) { const sup = document.createElement('sup'); sup.textContent = n; b.append(sup) }
      b.classList.toggle('current', k === current)
    }
  }
  function show(k) {
    sync()
    current = k
    textarea.value = files[k] ?? ''
    textarea.scrollTop = 0
    marks.scrollTop = 0
    paint()
  }

  hljsReady.then(() => { if (current) paint() })
  tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-file]'); if (b) show(b.dataset.file) })
  textarea.addEventListener('input', () => { sync(); paint(); onChange(current) })
  textarea.addEventListener('scroll', () => { if (!view) { marks.scrollTop = textarea.scrollTop; marks.scrollLeft = textarea.scrollLeft } })
  textarea.addEventListener('keydown', (e) => {
    if (onRun && (e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); onRun() }
    else if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault()
      if (e.shiftKey) dedent()
      else insert(unit())
    }
    else if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && !e.isComposing) {
      e.preventDefault()                         // a new line keeps the indent; one more after : { ( [
      const text = textarea.value, at = textarea.selectionStart
      const before = text.slice(text.lastIndexOf('\n', at - 1) + 1, at)
      let indent = before.match(/^[ \t]*/)[0]
      const end = before.trimEnd()
      if (current === 'py' ? end.endsWith(':') : /[{([]$/.test(end)) indent += unit()
      insert('\n' + indent)
    }
    else if (e.key === 'Backspace' && textarea.selectionStart === textarea.selectionEnd) {
      const text = textarea.value, at = textarea.selectionStart
      const before = text.slice(text.lastIndexOf('\n', at - 1) + 1, at)
      if (before.length && /^ +$/.test(before)) {   // in the indent: back by one level
        e.preventDefault()
        const n = (before.length - 1) % unit().length + 1
        textarea.setSelectionRange(at - n, at)
        insert('')
      }
    }
  })
  function unit() { return current === 'py' ? '    ' : '  ' }
  function insert(s) {                           // typed text, so ⌘Z undoes it
    if (!document.execCommand('insertText', false, s)) textarea.setRangeText(s, textarea.selectionStart, textarea.selectionEnd, 'end')
    sync(); paint(); onChange(current)
  }
  function dedent() {                            // Shift+Tab: the selected lines, one level back
    const text = textarea.value, a = textarea.selectionStart, b = textarea.selectionEnd
    const start = text.lastIndexOf('\n', a - 1) + 1
    const end = text.indexOf('\n', b) === -1 ? text.length : text.indexOf('\n', b)
    const block = text.slice(start, end)
    const out = block.split('\n').map((l) => l.replace(new RegExp(`^ {1,${unit().length}}|^\\t`), '')).join('\n')
    if (out === block) return
    textarea.setSelectionRange(start, end)
    insert(out)
    textarea.setSelectionRange(start, start + out.length)
  }

  return {
    load(newFiles, newBefore, focus) {          // the files of a step, and the ones to compare with
      files = { ...newFiles }
      before = newBefore ? { ...newBefore } : null
      current = null
      show(focus in files ? focus : Object.keys(files)[0])
    },
    compare(newBefore) { before = newBefore ? { ...newBefore } : null; paint() },
    setView(v) { view = v; paint() },
    files() { sync(); return { ...files } },
    get current() { return current },
  }
}

// --- Shortcuts: a key combination as text, 'Mod+Shift+S' (Mod is ⌘ on a Mac, Ctrl elsewhere) ---
export const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
export function comboOf(e) {
  if (['Meta', 'Control', 'Alt', 'Shift', 'CapsLock'].includes(e.key)) return null
  const key = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : /^Digit\d$/.test(e.code) ? e.code.slice(5)
            : e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key
  const mods = []
  if (MAC ? e.metaKey : e.ctrlKey) mods.push('Mod')
  if (MAC && e.ctrlKey) mods.push('Ctrl')
  if (e.altKey) mods.push('Alt')
  if (e.shiftKey) mods.push('Shift')
  return [...mods, key].join('+')
}
const SIGNS = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: '↩', Backspace: '⌫', Escape: 'Esc' }
export function showCombo(c) {
  if (!c) return ''
  const parts = c.split('+').map((p) => SIGNS[p] ?? p)
  if (!MAC) return parts.map((p) => p === 'Mod' ? 'Ctrl' : p).join('+')
  return parts.map((p) => ({ Mod: '⌘', Ctrl: '⌃', Alt: '⌥', Shift: '⇧' })[p] ?? p).join('')
}
// keys: { 'Mod+Enter': run }, or a function from a combination to what to do. The preview counts too.
export function shortcuts(keys, preview) {
  const find = typeof keys === 'function' ? keys : (c) => keys[c]
  const onKey = (e) => {
    if (e.defaultPrevented) return
    const f = find(comboOf(e))
    if (f) { e.preventDefault(); f() }
  }
  document.addEventListener('keydown', onKey)
  preview?.addEventListener('load', () => {     // the page in the preview is a srcdoc: same origin
    try { preview.contentDocument.addEventListener('keydown', onKey) } catch {}
  })
}

// --- The page, put together ---
// page.html is the whole document. Its <link href="style.css"> becomes style.css itself, and its
// <script src="main.js"> becomes main.js itself, inline, after `const PYTHON = <main.py>`.
function pythonLiteral(text) {          // a template literal when possible: easier to read
  return /[`\\]|\$\{/.test(text) ? JSON.stringify(text) : '`' + text + '`'
}
const MAIN = /<script\b[^>]*\bsrc=["']main\.js["'][^>]*>\s*<\/script>/
const STYLE = /<link\b[^>]*\bhref=["']style\.css["'][^>]*>/
const noClose = (t) => t.replaceAll('</scr' + 'ipt', '<\\/scr' + 'ipt')

export function compose(f, { swap = (t) => t, extraCss = '' } = {}) {
  const script = `const PYTHON = ${pythonLiteral(swap(f.py ?? ''))}\n\n${swap(f.js ?? '')}`
  const inline = '<script type="module">\n' + noClose(script) + '\n</scr' + 'ipt>'
  const css = f.css ?? ''
  let html = swap(f.html ?? '')
  const head = (s) => { html = html.includes('</head>') ? html.replace('</head>', () => s + '\n</head>') : s + '\n' + html }
  if (STYLE.test(html)) html = html.replace(STYLE, () => `<style>\n${css.replace(/\s+$/, '')}\n</style>`)
  else if (css.trim()) head(`<style>\n${css}\n</style>`)
  if (extraCss) head(`<style>${extraCss}</style>`)
  html = MAIN.test(html) ? html.replace(MAIN, () => inline)
       : html.includes('</body>') ? html.replace('</body>', () => inline + '\n</body>') : html + '\n' + inline
  return { html, script }
}

export function downloadText(name, text, type = 'text/html') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export function openPen(title, f, swap = (t) => t) {    // CodePen wants the head, the style and the body apart
  const doc = new DOMParser().parseFromString(swap(f.html ?? ''), 'text/html')
  doc.querySelector('link[href="style.css"]')?.remove()
  const styles = [...doc.querySelectorAll('style')].map((e) => { e.remove(); return e.textContent.replace(/^\n|\s+$/g, '').replace(/^    /gm, '') })
  const css = [f.css ?? '', ...styles].filter((s) => s.trim()).join('\n')
  doc.querySelector('script[src="main.js"]')?.remove()
  const head = [...doc.head.children].filter((e) => !/^(META|TITLE)$/.test(e.tagName)).map((e) => e.outerHTML).join('\n')
  const body = doc.body.innerHTML.trim().replace(/^  /gm, '')
  const data = { title, head, css, js: '',
    html: `${body}\n\n<script type="module">\n${compose(f, { swap }).script}\n</scr` + `ipt>` }
  const form = document.createElement('form')
  form.action = 'https://codepen.io/pen/define'
  form.method = 'POST'
  form.target = '_blank'
  const input = document.createElement('input')
  input.type = 'hidden'; input.name = 'data'; input.value = JSON.stringify(data)
  form.append(input); document.body.append(form); form.submit(); form.remove()
}
