---
theme: default
title: A keyboard and a voice
info: ACTAM 2026 · Lesson 13
layout: default
class: dark
colorSchema: light
fonts:
  sans: Arial
  mono: Menlo
  provider: none
drawings:
  persist: false
transition: none
---

<div class="kicker">ACTAM 2026 · Lesson 13</div>
<h1 class="cover-title">A keyboard<br>and a voice</h1>
<div class="cover-meta">MIDI, a microphone, a sampler</div>

<!--
The companion is the second lab: seven small pages, from the first MIDI message to a drum kit made with the voice. Same shape as the lab of lesson 12: the code to edit, the page running next to it.
-->

---

# So far: sound out of the page

<div class="columns">
<div>

- Python makes the blocks, the page plays them: the adapter of lesson 12.
- The controls are on the screen: sliders, buttons, the letters of the computer keyboard.
- Two things come **from outside**: a musical keyboard, and a microphone.

</div>
<div>
<div class="stack-title">into the page</div>
<div class="stack">
  <div class="hot">MIDI keyboard <small>which key, how hard</small></div>
  <div class="hot">microphone <small>samples</small></div>
  <div>JavaScript <small>Web MIDI, Web Audio</small></div>
  <div>Python <small>receive, InputStream</small></div>
  <div>the callback <small>out to the speakers</small></div>
</div>
</div>
</div>

---
class: dark
---

<div class="chapter"><div class="kicker">MIDI</div><h1>Gestures,<br>not sound</h1></div>

---

# MIDI

- **M**usical **I**nstrument **D**igital **I**nterface, 1983: a standard for instruments of different makers to talk to each other.
- A keyboard does not send sound. It sends what the hands do: this key went down, this hard; this key came up; this knob moved.
- The receiver decides what to make of it: a synth, a sampler, a light, a score.
- First a cable with five pins, now USB and Bluetooth: the messages are the same.

<div class="answer">Like the clips of lesson 10: notes as data, played by something else.</div>

---
class: table-sm
---

# A message: a status byte, then data

<div class="columns">
<div>

| status | what | data |
|---|---|---|
| `0x9n` | note on | note, velocity |
| `0x8n` | note off | note, velocity |
| `0xBn` | control change | number, value |
| `0xEn` | pitch bend | low 7 bits, high 7 bits |

- The first four bits of the status say what it is, the last four the channel `n`, from 1 to 16.
- A data byte is from 0 to 127: seven bits.

</div>
<div>

```text
0x90  60  100
 │ │   │   └ velocity 100
 │ │   └ note 60: C4
 │ └ channel 1
 └ note on
```

- Note 69 is A4, 440 Hz: `f = 440 * 2 ** ((n - 69) / 12)`.
- A note on with velocity 0 is a note off.

</div>
</div>

---
class: code-sm
---

# Web MIDI

```js
const receive = py.globals.get('receive')          // Python, called from JavaScript

const access = await navigator.requestMIDIAccess()  // the browser asks for permission
for (const input of access.inputs.values()) {
  input.onmidimessage = (e) => receive(...e.data)   // three numbers
}
```

```python
def receive(status, data1=0, data2=0):
    kind = status >> 4                    # the first four bits
    channel = (status & 0x0F) + 1         # the last four
```

- Chrome and Edge have Web MIDI, Safari does not. Without a MIDI keyboard, the computer keyboard sends the same numbers.

<LabCue step="1" task="Connect, press keys softly and hard, move the knobs: read the numbers." />

---

# The lab

<LabFrame :step="1" :height="430" />

---
class: code-sm
---

# Polyphony: a voice for each key

```python
voices = {}                                 # note -> its state

def receive(status, data1=0, data2=0):
    if status >> 4 == 0x9 and data2 > 0:
        voices[data1] = {"f": 440 * 2 ** ((data1 - 69) / 12), "amp": data2 / 127,
                         "gate": True, "level": 0.0, "phase": 0.0}
    elif data1 in voices:
        voices[data1]["gate"] = False       # let go: it fades in the callback

def callback(outdata, frames, time, status):
    for note, v in list(voices.items()):
        ...                                 # envelope, phase, a saw: added to out
        if not v["gate"] and v["level"] < 1e-3:
            del voices[note]                # silent: forget it
    outdata[:, 0] = 0.3 * np.tanh(out)      # receive changes the dict; the callback plays it
```

<LabCue step="2" task="Play chords. Then take np.tanh away and play twelve notes." />

---
class: code-sm
---

# Knobs and wheels

```python
controls = {1: "vibrato", 74: "bright"}     # control number -> parameter

    if kind == 0xB and data1 in controls:
        params[controls[data1]] = data2 / 127
    if kind == 0xE:
        value = (data2 << 7 | data1) - 8192   # 14 bits, centred on 8192
        bend = 2 ** (2 * value / 8192 / 12)   # two semitones, up or down
```

- Which number a knob sends depends on the keyboard: step 1 shows it. 1 is the mod wheel, 64 the sustain pedal.
- With vibrato, the frequency changes inside a block: the phase is a sum, `np.cumsum(f) / SR`.

<LabCue step="3" task="Put your keyboard's knobs in controls. Then the sustain pedal." />

---
class: dark
---

<div class="chapter"><div class="kicker">A microphone</div><h1>The adapter,<br>the other way</h1></div>

---

# InputStream

- In sounddevice, `InputStream` is the twin of `OutputStream`: its callback **gets** a block, `indata`, instead of filling one.
- The adapter grows by the same idea: the AudioWorklet also has an input. It collects the microphone 512 samples at a time and sends them to Python.

<div class="flow">
  <div>microphone</div><b>→</b>
  <div>AudioWorklet<small>input, 512 at a time</small></div><b>→</b>
  <div>sounddevice.py<small>InputStream</small></div><b>→</b>
  <div class="hot">callback<small>indata</small></div>
</div>

<div class="answer">The recording code is the same with the real sounddevice, in a notebook.</div>

---
class: code-sm
---

# A recording is a list of blocks

```python
recording = []

def heard(indata, frames, time, status):
    recording.append(indata[:, 0].copy())    # copy: the block is not ours to keep

mic = sd.InputStream(samplerate=48000, channels=1, callback=heard)

mic.start()                                  # ● record
mic.stop()                                   # ■ stop
sample = np.concatenate(recording)
```

- The microphone **as it is**: no echo cancellation, noise suppression or automatic gain, made for calls. And headphones, or it records the speakers.

<LabCue step="4" task="Record, listen. Watch the level while you speak." />

---
class: code-sm
---

# Cut and tidy

```python
loud = np.flatnonzero(np.abs(x) > 0.05 * np.abs(x).max())
x = x[loud[0]:loud[-1]]                      # without the silence around
x *= 0.9 / np.abs(x).max()                   # the peak at 0.9
x[:fade] *= np.linspace(0, 1, fade)          # 10 ms in, 10 ms out: no clicks
x[-fade:] *= np.linspace(1, 0, fade)
```

- To draw 100 000 samples in 800 pixels: the lowest and the highest of each column.
- Values that cross: `np.int64` does not become a JavaScript number. `int(...)` before giving it to the page.

<LabCue step="5" task="Record with silence around it. Then backwards: sample[::-1]." />

---
class: dark
---

<div class="chapter"><div class="kicker">A sampler</div><h1>The voice<br>on the keys</h1></div>

---
class: table-sm
---

# Higher is faster

<div class="columns">
<div>

- To play a recording an octave up, read it **twice as fast**: every second sample.
- A semitone up: `2 ** (1 / 12)` times as fast, about 1.059.
- Faster is also shorter: pitch and time go together. The voice gets small and quick, or big and slow.

</div>
<div>

| key | rate | length |
|---|---|---|
| C3 | 0.5 | twice |
| G3 | 0.75 | 1.33 × |
| **C4** | **1** | **as recorded** |
| G4 | 1.5 | 0.67 × |
| C5 | 2 | half |

</div>
</div>

<div class="answer">A sampler keeps time and pitch apart only with more work: granular synthesis, time stretching.</div>

---
class: code-sm
---

# Between two samples

```python
def receive(status, data1=0, data2=0):
    if status >> 4 == 0x9 and data2 > 0:
        rate = 2 ** ((data1 - ROOT) / 12)
        voices[data1] = {"pos": 0.0, "rate": rate, "amp": data2 / 127, ...}

def callback(outdata, frames, time, status):
    for note, v in list(voices.items()):
        where = v["pos"] + v["rate"] * n                  # 0, 1.06, 2.12, 3.18, …
        v["pos"] = where[-1] + v["rate"]
        out += v["amp"] * np.interp(where, index, sample, right=0.0)
```

- At 1.06 there is no sample: `np.interp` takes the line between samples 1 and 2.
- Each voice reads the same recording at its own place and speed: chords for free.

<LabCue step="6" task="Record a sung note, set ROOT so the keys are in tune, play a chord." />

---

# The lab

<LabFrame :step="6" :height="430" />

---
class: code-sm
---

# Slices

```python
frames = len(x) // hop
loudness = np.sqrt(np.mean(x[:frames * hop].reshape(frames, hop) ** 2, axis=1))
above = loudness > 0.15 * loudness.max()
onsets = np.flatnonzero(above[1:] & ~above[:-1]) + 1      # from below to above
```

- The loudness of each hop of 512 samples: its RMS, the root of the mean of the squares.
- An **onset** is where it crosses the threshold going up, not too close to the one before.
- Each slice on its own key, at its own pitch: say "boom", "tss", "ka", and it is a drum kit.

<LabCue step="7" task="Say ta · ka · di · mi with gaps. Then a beat on the slices." />

---

# Again, by hand

- The step editor is the same page, to write in, with the microphone and MIDI: *from the lab* copies these seven steps.
- In any page, the same two lines as in lesson 12. The microphone is one more class:

```python
mic = sd.InputStream(samplerate=48000, channels=1, callback=heard)
```

- Microphone and MIDI need a secure page: `https://`, or `localhost` on your computer. The browser asks first.

<LabCue page="editor/?set=voice" label="Step editor" task="From the lab (a copy of its seven steps), or from an empty page." />

---

# To try

- **Hold.** Loop part of the sample while the key is down; the sustain pedal (control 64) keeps it going.
- **A keyboard split.** The recording at pitch on the left half, the slices on the right.
- **Steps on the slices.** The `Steps` of lesson 11, with a row for each slice.
- **Record while playing.** A loop that records over itself, in time with the clock: a loop station.
- **A voice and a keyboard at once.** The microphone as the sound, the keys as the pitch: towards a vocoder.
- **Keep it.** Give the sample to the page as a WAV file to download.
