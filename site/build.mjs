import { access, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { parseSync } from '@slidev/parser'
import MarkdownIt from 'markdown-it'
import { publishNotebooks } from './notebooks/publish.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const publicLayout = await exists(path.join(root, 'lesson-01'))
const introduction = publicLayout
  ? path.join(root, 'introduction', 'content.md')
  : path.join(root, 'introduction', 'publish', 'content.md')
const lesson01 = publicLayout
  ? path.join(root, 'lesson-01')
  : path.join(root, 'lesson_01', 'publish', 'lesson-01')
const lesson02 = publicLayout
  ? path.join(root, 'lesson-02')
  : path.join(root, 'lesson_02', 'publish', 'lesson-02')
const lesson03 = publicLayout
  ? path.join(root, 'lesson-03')
  : path.join(root, 'lesson_03', 'publish', 'lesson-03')
const lesson04 = publicLayout
  ? path.join(root, 'lesson-04')
  : path.join(root, 'lesson_04', 'publish', 'lesson-04')
const lesson05 = publicLayout
  ? path.join(root, 'lesson-05')
  : path.join(root, 'lesson_05', 'publish', 'lesson-05')
const lesson06 = publicLayout
  ? path.join(root, 'lesson-06')
  : path.join(root, 'lesson_06', 'publish', 'lesson-06')
const lesson07 = publicLayout
  ? path.join(root, 'lesson-07')
  : path.join(root, 'lesson_07', 'publish', 'lesson-07')
const lesson08 = publicLayout
  ? path.join(root, 'lesson-08')
  : path.join(root, 'lesson_08', 'publish', 'lesson-08')
const lesson09 = publicLayout
  ? path.join(root, 'lesson-09')
  : path.join(root, 'lesson_09', 'publish', 'lesson-09')
// Lessons 04, 05, 07 and 08 also publish ready-made static pages (kit, tools, …).
const lesson04Pages = path.join(lesson04, 'pages')
const lesson05Pages = path.join(lesson05, 'pages')
const lesson07Pages = path.join(lesson07, 'pages')
const lesson08Pages = path.join(lesson08, 'pages')
const lesson10 = publicLayout
  ? path.join(root, 'lesson-10')
  : path.join(root, 'lesson_10', 'publish', 'lesson-10')
const lesson10Pages = path.join(lesson10, 'pages')
const lesson12 = publicLayout
  ? path.join(root, 'lesson-12')
  : path.join(root, 'lesson_12', 'publish', 'lesson-12')
const lesson13 = publicLayout
  ? path.join(root, 'lesson-13')
  : path.join(root, 'lesson_13', 'publish', 'lesson-13')
const lesson11Pages = publicLayout
  ? path.join(root, 'lesson-11', 'pages')
  : path.join(root, 'lesson_11', 'publish', 'lesson-11', 'pages')
const exerciseFolder = publicLayout && await exists(path.join(root, 'lab-01'))
  ? path.join(root, 'lab-01')
  : lesson01
const basePath = process.env.SITE_BASE_PATH || '/'

if (!/^\/(?:[A-Za-z0-9._-]+\/)*$/.test(basePath)) {
  throw new Error(`Invalid SITE_BASE_PATH: ${basePath}`)
}

await rm(dist, { recursive: true, force: true })
await mkdir(dist, { recursive: true })
await writeFile(path.join(dist, 'index.html'), prepareHome(await readFile(path.join(root, 'site', 'index.html'), 'utf8')))
await writeFile(path.join(dist, '.nojekyll'), '')

if (process.env.SITE_CUSTOM_DOMAIN) {
  if (!/^[a-z0-9.-]+$/i.test(process.env.SITE_CUSTOM_DOMAIN)) {
    throw new Error(`Invalid SITE_CUSTOM_DOMAIN: ${process.env.SITE_CUSTOM_DOMAIN}`)
  }
  await writeFile(path.join(dist, 'CNAME'), `${process.env.SITE_CUSTOM_DOMAIN}\n`)
}

function buildSlides(source, cwd, base, out) {
  execFileSync(
    path.join(root, 'node_modules', '.bin', 'slidev'),
    ['build', source, '--base', base, '--out', out, '--without-notes'],
    { cwd, stdio: 'inherit' },
  )
}

function cleanNotebook(data) {
  const notebook = JSON.parse(data)
  notebook.cells = notebook.cells.filter((cell) =>
    cell.cell_type !== 'code' || (Array.isArray(cell.source) ? cell.source.join('') : cell.source).trim(),
  )
  for (const cell of notebook.cells) {
    if (cell.cell_type !== 'code') continue
    cell.execution_count = null
    cell.outputs = []
  }
  return `${JSON.stringify(notebook, null, 1)}\n`
}

buildSlides(
  path.relative(root, introduction),
  root,
  `${basePath}slides/`,
  path.join(dist, 'slides'),
)

for (const [slug, folder, includeExercise] of [
  ['lesson-01', lesson01, false],
  ['lesson-02', lesson02, false],
  ['lesson-03', lesson03, false],
  ['lesson-04', lesson04, false],
  ['lesson-06', lesson06, false],
  ['lesson-07', lesson07, false],
]) {
  await mkdir(path.join(dist, slug), { recursive: true })
  const notebookSource = path.join(folder, 'notebook.ipynb')
  const notebookTarget = path.join(dist, slug, 'notebook.ipynb')
  if (slug !== 'lesson-01' && slug !== 'lesson-02') {
    await writeFile(notebookTarget, cleanNotebook(await readFile(notebookSource, 'utf8')))
  } else {
    await cp(notebookSource, notebookTarget)
  }
  buildSlides(
    'slides.md',
    folder,
    `${basePath}${slug}/slides/`,
    path.join(dist, slug, 'slides'),
  )
  if (includeExercise) {
    buildSlides(
      'exercise.md',
      folder,
      `${basePath}${slug}/exercise/`,
      path.join(dist, slug, 'exercise'),
    )
  }
}

buildSlides(
  'exercise.md',
  exerciseFolder,
  `${basePath}lesson-01/exercise/`,
  path.join(dist, 'lesson-01', 'exercise'),
)

await cp(lesson04Pages, path.join(dist, 'lesson-04'), { recursive: true })
await cp(lesson05Pages, path.join(dist, 'lesson-05'), { recursive: true })
await cp(lesson07Pages, path.join(dist, 'lesson-07'), { recursive: true })
await cp(lesson08Pages, path.join(dist, 'lesson-08'), { recursive: true })
await cp(lesson10Pages, path.join(dist, 'lesson-10'), { recursive: true })
await cp(lesson11Pages, path.join(dist, 'lesson-11'), { recursive: true })
await cp(path.join(lesson05, 'class-notebook.ipynb'), path.join(dist, 'lesson-05', 'class-notebook.ipynb'))
await cp(path.join(lesson08, 'class-notebook.ipynb'), path.join(dist, 'lesson-08', 'class-notebook.ipynb'))
// Lesson 09: the notebook from class, a live notebook, and the stand-in for sounddevice it imports in the browser.
await cp(path.join(lesson09, 'class-notebook.ipynb'), path.join(dist, 'lesson-09', 'class-notebook.ipynb'))
await cp(path.join(lesson09, 'live-notebook.ipynb'), path.join(dist, 'lesson-09', 'live-notebook.ipynb'))
// In the private repo the stand-in sits outside the lesson folder: next to a notebook it would hide the real sounddevice in a local Jupyter.
const browserSounddevice = publicLayout
  ? path.join(lesson09, 'sounddevice.py')
  : path.join(root, 'lesson_09', 'browser', 'sounddevice.py')
await cp(browserSounddevice, path.join(dist, 'lesson-09', 'sounddevice.py'))
// A blank notebook, linked from the home page, that runs in the browser with the same stand-in.
await mkdir(path.join(dist, 'playground'), { recursive: true })
await cp(path.join(root, 'site', 'notebooks', 'playground.ipynb'), path.join(dist, 'playground', 'notebook.ipynb'))
await cp(browserSounddevice, path.join(dist, 'playground', 'sounddevice.py'))
// The final project and the exam: the text for the students, rendered into a page.
const examGuidelines = publicLayout
  ? path.join(root, 'exam', 'guidelines.md')
  : path.join(root, 'projects', 'guidelines.md')
await mkdir(path.join(dist, 'exam'), { recursive: true })
const examText = new MarkdownIt().render(await readFile(examGuidelines, 'utf8'))
await writeFile(path.join(dist, 'exam', 'index.html'),
  (await readFile(path.join(root, 'site', 'exam', 'template.html'), 'utf8')).replace('<!-- CONTENT -->', () => examText))
// Lesson 13: the sampler notebook, with the same stand-in (it has InputStream, for the microphone).
await mkdir(path.join(dist, 'lesson-13'), { recursive: true })
await cp(path.join(lesson13, 'notebook.ipynb'), path.join(dist, 'lesson-13', 'notebook.ipynb'))
await cp(browserSounddevice, path.join(dist, 'lesson-13', 'sounddevice.py'))
// pysound: Python with sounddevice in any web page, and a synth made with it.
await cp(path.join(root, 'site', 'pysound'), path.join(dist, 'pysound'), { recursive: true })
buildSlides(
  'slides.md',
  lesson09,
  `${basePath}lesson-09/slides/`,
  path.join(dist, 'lesson-09', 'slides'),
)
buildSlides(
  'slides.md',
  lesson10,
  `${basePath}lesson-10/slides/`,
  path.join(dist, 'lesson-10', 'slides'),
)
buildSlides(
  'slides.md',
  lesson12,
  `${basePath}lesson-12/slides/`,
  path.join(dist, 'lesson-12', 'slides'),
)
buildSlides(
  'slides.md',
  lesson13,
  `${basePath}lesson-13/slides/`,
  path.join(dist, 'lesson-13', 'slides'),
)

// Every notebook copied above gets a read-only page next to it, and the
// trusted ones can run in the browser with JupyterLite. See site/notebooks/.
await publishNotebooks({ root, dist })

if (process.env.SITE_ANALYTICS_TOKEN) {
  const token = process.env.SITE_ANALYTICS_TOKEN
  if (!/^[a-f0-9]{32}$/i.test(token)) throw new Error('Invalid SITE_ANALYTICS_TOKEN')
  const snippet = `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='${JSON.stringify({ token, spa: false })}'></script>`
  const pages = [
    'index.html',
    'slides/index.html',
    'lesson-01/slides/index.html',
    'lesson-01/exercise/index.html',
    'lesson-02/slides/index.html',
    'lesson-03/slides/index.html',
    'lesson-04/slides/index.html',
    'lesson-04/kit/index.html',
    'lesson-04/challenges/index.html',
    'lesson-04/drum-links/index.html',
    'lesson-04/drum-submit/index.html',
    'lesson-04/submissions/index.html',
    'lesson-05/tools/index.html',
    'lesson-06/slides/index.html',
    'lesson-07/slides/index.html',
    'lesson-07/tools/index.html',
    'lesson-08/tools/index.html',
    'lesson-08/your-version/index.html',
    'lesson-08/submissions/index.html',
    'lesson-09/slides/index.html',
    'lesson-10/tools/index.html',
    'lesson-10/slides/index.html',
    'lesson-11/tools/index.html',
    'pysound/index.html',
    'pysound/lab/index.html',
    'pysound/editor/index.html',
    'pysound/round/index.html',
    'lesson-12/slides/index.html',
    'lesson-13/slides/index.html',
    'exam/index.html',
  ]
  for (const file of pages) {
    const target = path.join(dist, file)
    const html = await readFile(target, 'utf8')
    if (!html.includes('</body>')) throw new Error(`Missing body closing tag in ${file}`)
    await writeFile(target, html.replace('</body>', `  ${snippet}\n</body>`))
  }
}

const slideRoutes = [
  ['slides', introduction, ''],
  ['lesson-01/slides', lesson01, 'slides.md'],
  ['lesson-02/slides', lesson02, 'slides.md'],
  ['lesson-03/slides', lesson03, 'slides.md'],
  ['lesson-04/slides', lesson04, 'slides.md'],
  ['lesson-06/slides', lesson06, 'slides.md'],
  ['lesson-07/slides', lesson07, 'slides.md'],
  ['lesson-09/slides', lesson09, 'slides.md'],
  ['lesson-10/slides', lesson10, 'slides.md'],
  ['lesson-12/slides', lesson12, 'slides.md'],
  ['lesson-13/slides', lesson13, 'slides.md'],
  ['lesson-01/exercise', exerciseFolder, 'exercise.md'],
]
for (const [route, folder, source] of slideRoutes) {
  const count = parseSync(await readFile(source ? path.join(folder, source) : folder, 'utf8')).slides.length
  const indexPage = path.join(dist, route, 'index.html')
  await Promise.all(Array.from({ length: count }, async (_, index) => {
    const slideDir = path.join(dist, route, String(index + 1))
    await mkdir(slideDir, { recursive: true })
    await cp(indexPage, path.join(slideDir, 'index.html'))
  }))
}

// Home page: each lesson is a <details>. Count its materials, and open the
// latest lesson so the page starts on the current one.
function prepareHome(html) {
  const parts = html.split('<details class="lesson"')
  for (let i = 1; i < parts.length; i++) {
    const body = parts[i].slice(0, parts[i].indexOf('</details>'))
    const n = (body.match(/<a /g) || []).length
    parts[i] = parts[i].replace('<!-- COUNT -->', `${n} ${n === 1 ? 'item' : 'items'}`)
  }
  if (parts.length > 1) parts[parts.length - 1] = ' open' + parts[parts.length - 1]
  return parts.join('<details class="lesson"')
}

async function exists(file) {
  try {
    await access(file)
    return true
  } catch {
    return false
  }
}
