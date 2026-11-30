import { startPython } from '{{SITE}}pysound.js'

const $ = (id) => document.getElementById(id)

const py = await startPython({ button: '#rec' })
py.runPython(PYTHON)
$('state').textContent = 'ready'

$('rec').onclick = () => py.runPython('start()')
$('stop').onclick = () => {
  py.runPython('x = stop()')
  $('a').max = $('b').max = py.runPython('len(x) / SR')
}
$('play').onclick = () => py.runPython('sd.play(x, SR)')

const cut = py.globals.get('cut')
$('a').oninput = $('b').oninput = () => {
  cut(Number($('a').value), Number($('b').value))
  $('where').textContent = `${$('a').value} – ${$('b').value} s`
}
$('slice').onclick = () => py.runPython('sd.play(piece, SR)')

// A S D F G H J K: a major scale, from the slice as it is to an octave up.
const keys = 'asdfghjk'
const semitones = [0, 2, 4, 5, 7, 9, 11, 12]
addEventListener('keydown', (e) => {
  const i = keys.indexOf(e.key)
  if (i >= 0) py.runPython(`sd.play(speed(piece, 2 ** (${semitones[i]} / 12)), SR)`)
})
