import { startPython, audio } from '{{SITE}}pysound.js'

const $ = (id) => document.getElementById(id)

const py = await startPython({ button: '#rec' })
py.runPython(PYTHON)
const record = py.globals.get('record')
const stopRecording = py.globals.get('stop_recording')
const listen = py.globals.get('listen')
$('rec').disabled = false

let recording = false
$('rec').onclick = () => {
  recording = !recording
  $('rec').classList.toggle('on', recording)
  $('rec').textContent = recording ? '■ stop' : '● record'
  if (recording) record()
  else {
    $('took').textContent = `${stopRecording().toFixed(2)} s`
    $('listen').disabled = false
  }
}
$('listen').onclick = () => listen()

setInterval(() => {
  $('meter').firstChild.style.width = `${Math.min(100, 100 * py.globals.get('peak'))}%`
  $('state').textContent = audio.ready
    ? `${audio.engine} · microphone: ${audio.wantInput ? 'recording' : audio.microphone ? 'open' : 'off'} · underflows: ${audio.underflows}`
    : 'Python is ready'
}, 50)
