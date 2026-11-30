import numpy as np
import sounddevice as sd

SR = 48000
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
voices = {}                                # one voice for each key that sounds: note -> its state
params = {"vibrato": 0.0, "bright": 0.5}   # what the knobs move, from 0 to 1
controls = {1: "vibrato", 74: "bright"}    # control number -> parameter
bend = 1.0                                 # pitch bend, as a ratio of frequencies
lfo = 0.0                                  # the phase of the vibrato, in turns


def name(note):
    """60 is C4, the middle C; 69 is A4, 440 Hz."""
    return f"{NAMES[note % 12]}{note // 12 - 1}"


def receive(status, data1=0, data2=0):
    """A MIDI message: a status byte, then one or two data bytes."""
    global bend
    kind = status >> 4                     # the first four bits: what it is
    channel = (status & 0x0F) + 1          # the last four: the channel, 1 to 16
    if kind == 0x9 and data2 > 0:
        old = voices.get(data1, {})
        voices[data1] = {"f": 440 * 2 ** ((data1 - 69) / 12), "amp": data2 / 127, "gate": True,
                         "level": old.get("level", 0.0), "phase": old.get("phase", 0.0)}
        return f"note on   {name(data1):4} velocity {data2}   channel {channel}"
    if kind in (0x8, 0x9):                 # a note on with velocity 0 is a note off
        if data1 in voices:
            voices[data1]["gate"] = False  # the voice stays, and fades out in the callback
        return f"note off  {name(data1):4}"
    if kind == 0xB:
        if data1 in controls:
            params[controls[data1]] = data2 / 127
        return f"control   {data1} = {data2}"
    if kind == 0xE:
        value = (data2 << 7 | data1) - 8192            # 14 bits, from -8192 to 8191
        bend = 2 ** (2 * value / 8192 / 12)            # up to two semitones, up or down
        return f"pitch bend {value}"
    return "other"


def callback(outdata, frames, time, status):
    global lfo
    n = np.arange(1, frames + 1)
    out = np.zeros(frames)
    wobble = 1 + 0.02 * params["vibrato"] * np.sin(2 * np.pi * (lfo + 5.5 * n / SR))   # 5.5 Hz
    lfo = (lfo + 5.5 * frames / SR) % 1
    for note, v in list(voices.items()):
        target, tau = (v["amp"], 0.005) if v["gate"] else (0.0, 0.2)     # up in 5 ms, down in 200
        env = target + (v["level"] - target) * np.exp(-n / (tau * SR))
        v["level"] = env[-1]
        phases = v["phase"] + np.cumsum(v["f"] * bend * wobble) / SR     # the frequency moves: add it up
        v["phase"] = phases[-1] % 1
        saw, sine = 2 * (phases % 1) - 1, np.sin(2 * np.pi * phases)
        out += env * (params["bright"] * saw + (1 - params["bright"]) * sine)
        if not v["gate"] and v["level"] < 1e-3:
            del voices[note]                                             # silent: forget it
    outdata[:, 0] = 0.3 * np.tanh(out)     # tanh: many voices bend the sum instead of clipping it


stream = sd.OutputStream(samplerate=SR, blocksize=256, channels=1, callback=callback)
stream.start()
