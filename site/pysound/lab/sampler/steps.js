// The notebook's sampler, put in a page in three steps.
export const name = 'A sampler in a page'
export const more = { href: '?set=voice', label: 'a keyboard and a voice ↗' }

export const steps = [
  {
    title: 'Record',
    focus: 'js',
    text: 'The Python of the notebook, unchanged: <code>start</code>, <code>stop</code>, <code>sd.play</code>. Each button runs a line of it with <code>py.runPython</code>.',
    try: ['A button that plays the recording backwards: <code>x[::-1]</code>.'],
  },
  {
    title: 'The slice',
    focus: 'js',
    text: 'Two sliders, in seconds, for where the slice begins and ends. After <code>stop</code> their maximum is the length of the recording. They call <code>cut</code>, which keeps <code>piece</code>.',
    try: ['Play the slice each time a slider moves.'],
  },
  {
    title: 'The keys',
    focus: 'js',
    text: 'Each key plays the slice at its own speed: <code>speed(piece, 2 ** (semitones / 12))</code>, the same function as in the notebook.',
    try: ['Another row of keys, an octave down.', 'Three slices, on three groups of keys.'],
  },
]
