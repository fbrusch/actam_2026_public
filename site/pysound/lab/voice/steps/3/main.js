import { startPython, audio } from '{{SITE}}pysound.js'

const $ = (id) => document.getElementById(id)

const py = await startPython({ button: '#play' })
py.runPython(PYTHON)
const receive = py.globals.get('receive')     // every MIDI message goes to Python, as three numbers
$('play').disabled = $('midi').disabled = false

function send(status, data1 = 0, data2 = 0) {
  if (status >= 0xF0) return                  // clock and "still here" messages: not for now
  const said = receive(status, data1, data2)
  const li = document.createElement('li')
  const bytes = `0x${status.toString(16).toUpperCase()} ${data1} ${data2}`
  li.textContent = said ? `${bytes.padEnd(14)}${said}` : bytes
  $('log').prepend(li)
  while ($('log').children.length > 14) $('log').lastChild.remove()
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
      input.onmidimessage = (e) => send(...e.data)
      names.push(input.name)
    }
    $('devices').textContent = names.length ? names.join(', ') : 'no MIDI input: plug one in'
  }
  listen()
  access.onstatechange = listen
}

// The sliders send control changes and pitch bend, as the knobs and the wheel of a keyboard would.
for (const slider of document.querySelectorAll('[data-cc]')) {
  slider.oninput = () => send(0xB0, Number(slider.dataset.cc), Number(slider.value))
}
const bendTo = (v) => send(0xE0, v & 0x7F, v >> 7)          // 14 bits: the low 7, then the high 7
$('bend').oninput = () => bendTo(Number($('bend').value))
$('bend').onpointerup = () => { $('bend').value = 8192; bendTo(8192) }   // a wheel springs back

// The computer keyboard sends the same messages.
const keys = 'awsedftgyhujk'
addEventListener('keydown', (e) => { const i = keys.indexOf(e.key); if (i >= 0 && !e.repeat) send(0x90, 60 + i, 100) })
addEventListener('keyup', (e) => { const i = keys.indexOf(e.key); if (i >= 0) send(0x80, 60 + i, 0) })

setInterval(() => {
  const sounding = py.runPython('" ".join(name(n) for n in voices)')
  $('state').textContent = audio.ready ? `${audio.engine} · underflows: ${audio.underflows} · voices: ${sounding || '–'}` : 'Python is ready'
}, 100)
