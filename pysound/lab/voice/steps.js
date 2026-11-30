// The steps of the second lab: a MIDI keyboard, then a voice, recorded and played on the keys.
export const name = 'A keyboard and a voice'
export const more = { href: '../', label: 'the synth ↗' }

export const steps = [
  {
    title: 'MIDI messages',
    focus: 'js',
    text: 'A MIDI keyboard sends <em>messages</em>: a status byte, what it is and on which channel, and one or two data bytes, each from 0 to 127. <code>navigator.requestMIDIAccess()</code> gives the inputs; each message comes to <code>onmidimessage</code>. JavaScript passes the three numbers to <code>receive</code>, in Python, which reads them.',
    try: ['Press a key slowly, then hard: what changes? Release it: is it a note off, or a note on with velocity 0?', 'Move a knob, the wheels, the sustain pedal (if there is one): which numbers do they send?', 'The status byte in binary: why does <code>status >> 4</code> give the kind, and <code>status & 0x0F</code> the channel?'],
  },
  {
    title: 'Polyphony',
    focus: 'py',
    text: 'One voice for each key down: a dict from the note to its state, frequency, velocity, envelope, phase. <code>receive</code> adds a voice or lets it go; the callback adds up all the voices and forgets the silent ones. The phase is in turns, so the saw is <code>2 * (phase % 1) - 1</code>.',
    try: ['Play a chord of six notes, then twelve. Without <code>np.tanh</code> (<code>0.1 * out</code>), how does the sum sound?', 'Velocity changes only the loudness. Make it change the attack too: slower when soft.', 'Twelve voices at most: when a thirteenth arrives, take the oldest away.'],
  },
  {
    title: 'Knobs',
    focus: 'py',
    text: 'A <em>control change</em> (status <code>0xB0</code>) is a number and a value: <code>controls</code> says which control moves which parameter. Pitch bend has 14 bits, in two bytes of 7, centred on 8192. The frequency now moves inside a block, so the phase is a sum: <code>np.cumsum</code>.',
    try: ['Find the numbers of your keyboard\'s knobs in step 1, and put them in <code>controls</code>.', 'The sustain pedal is control 64: while it is down, a note off leaves the voice on.', 'Bend by a fifth instead of two semitones. Should the vibrato depth be in semitones too?'],
  },
  {
    title: 'A microphone',
    focus: 'py',
    text: 'The adapter in the other direction: <code>sd.InputStream</code>, with a callback that gets <code>indata</code>, the blocks the page has heard. The page asks for the microphone without echo cancellation, noise suppression or automatic gain: we want the sound as it is. A recording is a list of blocks, joined at the end with <code>np.concatenate</code>.',
    try: ['Why <code>indata[:, 0].copy()</code> and not just <code>indata[:, 0]</code>?', 'Show the length while recording, from <code>len(recording)</code> blocks of 512.', 'Stop by itself after three seconds.'],
  },
  {
    title: 'Cut and tidy',
    focus: 'py',
    text: 'A recording has silence before and after. <code>tidy</code> keeps from the first loud sample to the last; then the peak goes to 0.9 and the edges fade in and out in 10 ms, or they click. To draw thousands of samples in 800 pixels, Python gives the lowest and highest sample of each column.',
    try: ['Record in a noisy room: what <code>threshold</code> works?', 'Play it backwards: <code>sample[::-1]</code>.', 'Draw <code>sample</code> under <code>raw</code>, the same width: what did normalizing do?'],
  },
  {
    title: 'The voice on the keys',
    focus: 'py',
    text: 'A sampler: each key reads the recording at its own speed. An octave up is twice as fast, so <code>rate = 2 ** (semitones / 12)</code>. The positions fall between samples: <code>np.interp</code> draws a straight line between the two neighbours. Faster is higher <em>and</em> shorter: pitch and time go together.',
    try: ['Sing a note, find which it is, and set <code>ROOT</code> so that the keys are in tune.', 'Loop while the key is down: when <code>pos</code> reaches the end, go back to a point in the middle.', 'Two octaves down: what do you hear between the samples? Try reading the nearest sample instead of <code>np.interp</code>.'],
  },
  {
    title: 'Slices',
    focus: 'py',
    text: 'A recording of several sounds, cut where each one begins: the <em>onsets</em>. The loudness of each hop of 512 samples (its RMS) crosses a threshold going up, and not too close to the one before. Each slice goes on a key, at its own pitch: a drum kit made with the voice.',
    try: ['Record "boom", "tss", "ka": a kit. Play a beat on it.', 'Play the slices with <code>Steps</code> of lesson 11: a row for each slice.', 'Slices on the white keys, the whole recording at pitch on the black ones.'],
  },
]
