import { startPython, audio } from '{{SITE}}pysound.js'

const $ = (id) => document.getElementById(id)

const py = await startPython({ button: '#rec' })
py.runPython(PYTHON)
const record = py.globals.get('record')
const stopRecording = py.globals.get('stop_recording')
const receive = py.globals.get('receive')
const picture = py.globals.get('picture')
$('rec').disabled = $('midi').disabled = false

let recording = false
$('rec').onclick = () => {
  recording = !recording
  $('rec').classList.toggle('on', recording)
  $('rec').textContent = recording ? '■ stop' : '● record'
  if (recording) record()
  else {
    $('took').textContent = `${stopRecording().toFixed(2)} s`
    draw()
  }
}

// Web MIDI: every input the browser sees, now and when one is plugged in.
$('midi').onclick = async () => {
  if (!navigator.requestMIDIAccess) { $('devices').textContent = 'no Web MIDI in this browser (Chrome and Edge have it): use the keyboard'; return }
  let access
  try { access = await navigator.requestMIDIAccess() }
  catch { $('devices').textContent = 'MIDI not allowed: use the keyboard'; return }
  const listen = () => {
    const names = []
    for (const input of access.inputs.values()) {
      input.onmidimessage = (e) => { if (e.data[0] < 0xF0) receive(...e.data) }
      names.push(input.name)
    }
    $('devices').textContent = names.length ? names.join(', ') : 'no MIDI input: plug one in'
  }
  listen()
  access.onstatechange = listen
}

// The computer keyboard sends the same messages.
const keys = 'awsedftgyhujk'
addEventListener('keydown', (e) => { const i = keys.indexOf(e.key); if (i >= 0 && !e.repeat) receive(0x90, 60 + i, 100) })
addEventListener('keyup', (e) => { const i = keys.indexOf(e.key); if (i >= 0) receive(0x80, 60 + i, 0) })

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
  g.fillStyle = '#c4472f'                                    // where the slices begin
  for (const s of py.globals.get('starts').toJs()) g.fillRect(Math.round(w * (start + s) / length), 0, 2, h)
}

setInterval(() => {
  $('meter').firstChild.style.width = `${Math.min(100, 100 * py.globals.get('peak'))}%`
  $('state').textContent = audio.ready
    ? `${audio.engine} · microphone: ${audio.wantInput ? 'recording' : audio.microphone ? 'open' : 'off'} · underflows: ${audio.underflows} · voices: ${py.runPython('len(voices)')}`
    : 'Python is ready'
}, 50)
