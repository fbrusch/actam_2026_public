import numpy as np
import sounddevice as sd

SR = 48000
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
voices = {}                                # one voice for each key that sounds: note -> its state


def name(note):
    """60 is C4, the middle C; 69 is A4, 440 Hz."""
    return f"{NAMES[note % 12]}{note // 12 - 1}"


def receive(status, data1=0, data2=0):
    """A MIDI message: a status byte, then one or two data bytes."""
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
        return f"control   {data1} = {data2}"
    if kind == 0xE:
        return f"pitch bend {(data2 << 7 | data1) - 8192}"
    return "other"


def callback(outdata, frames, time, status):
    n = np.arange(1, frames + 1)
    out = np.zeros(frames)
    for note, v in list(voices.items()):
        target, tau = (v["amp"], 0.005) if v["gate"] else (0.0, 0.2)     # up in 5 ms, down in 200
        env = target + (v["level"] - target) * np.exp(-n / (tau * SR))
        v["level"] = env[-1]
        phases = v["phase"] + v["f"] * n / SR                            # in turns, not radians
        v["phase"] = phases[-1] % 1
        out += env * (2 * (phases % 1) - 1)                              # a saw
        if not v["gate"] and v["level"] < 1e-3:
            del voices[note]                                             # silent: forget it
    outdata[:, 0] = 0.3 * np.tanh(out)     # tanh: many voices bend the sum instead of clipping it


stream = sd.OutputStream(samplerate=SR, blocksize=256, channels=1, callback=callback)
stream.start()
