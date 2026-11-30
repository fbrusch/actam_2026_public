import { startPython } from '{{SITE}}pysound.js'

const $ = (id) => document.getElementById(id)

const py = await startPython({ button: '#rec' })
py.runPython(PYTHON)
$('state').textContent = 'ready'

$('rec').onclick = () => py.runPython('start()')
$('stop').onclick = () => py.runPython('x = stop()')
$('play').onclick = () => py.runPython('sd.play(x, SR)')
