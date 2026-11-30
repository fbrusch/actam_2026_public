import { startPython, audio } from '{{SITE}}pysound.js'

const $ = (id) => document.getElementById(id)

const py = await startPython({ button: '#rec' })
py.runPython(PYTHON)
const record = py.globals.get('record')
const stopRecording = py.globals.get('stop_recording')
const listen = py.globals.get('listen')
const picture = py.globals.get('picture')
$('rec').disabled = false

let recording = false
$('rec').onclick = () => {
  recording = !recording
  $('rec').classList.toggle('on', recording)
  $('rec').textContent = recording ? '■ stop' : '● record'
  if (recording) record()
  else {
    $('took').textContent = `${stopRecording().toFixed(2)} s`
    draw()
    $('listen').disabled = false
  }
}
$('listen').onclick = () => listen()

// The whole recording, and the part kept.
function draw() {
  const canvas = $('wave'), g = canvas.getContext('2d'), w = canvas.width, h = canvas.height
  const columns = picture(py.globals.get('raw'), w).toJs()
  const [start, end] = py.globals.get('cut').toJs()
  const length = py.runPython('len(raw)')
  g.clearRect(0, 0, w, h)
  g.fillStyle = '#d8eeec'
  g.fillRect(w * start / length, 0, w * (end - start) / length, h)
  g.fillStyle = '#182f3a'
  columns.forEach(([lo, hi], x) => g.fillRect(x, h / 2 - hi * h / 2, 1, Math.max(1, (hi - lo) * h / 2)))
}

setInterval(() => {
  $('meter').firstChild.style.width = `${Math.min(100, 100 * py.globals.get('peak'))}%`
  $('state').textContent = audio.ready
    ? `${audio.engine} · microphone: ${audio.wantInput ? 'recording' : audio.microphone ? 'open' : 'off'} · underflows: ${audio.underflows}`
    : 'Python is ready'
}, 50)
