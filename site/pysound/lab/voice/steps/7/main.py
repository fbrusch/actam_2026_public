import numpy as np
import sounddevice as sd

SR = 48000
recording = []                             # the blocks heard, in order
peak = 0.0                                 # the loudest sample of the last block
sample = np.zeros(1)
index = np.arange(1)                       # 0, 1, 2, … len(sample) - 1: where each sample is
ROOT = 60                                  # the key of the first slice
voices = {}                                # note -> where it is reading, how fast, how loud
starts = [0]                               # where each slice begins, in samples of `sample`


def heard(indata, frames, time, status):
    global peak
    recording.append(indata[:, 0].copy())  # copy: the block is not ours to keep
    peak = float(np.abs(indata).max())


mic = sd.InputStream(samplerate=SR, channels=1, callback=heard)


def record():
    recording.clear()
    mic.start()


def tidy(x, threshold=0.05):
    """Where the sound is: from the first sample above threshold × the peak, to the last."""
    loud = np.flatnonzero(np.abs(x) > threshold * np.abs(x).max())
    if len(loud) == 0:
        return 0, len(x)
    return int(max(loud[0] - 0.01 * SR, 0)), int(min(loud[-1] + 0.05 * SR, len(x)))   # int: numpy ints do not cross to JavaScript as numbers


def onsets(x, hop=512, threshold=0.15, gap=0.12):
    """Where a sound begins: the loudness of each hop crosses threshold × the loudest, going up."""
    frames = len(x) // hop
    loudness = np.sqrt(np.mean(x[:frames * hop].reshape(frames, hop) ** 2, axis=1))   # RMS
    above = loudness > threshold * loudness.max()
    found = []
    for i in np.flatnonzero(above[1:] & ~above[:-1]) + 1:          # from below to above
        if not found or (i - found[-1]) * hop > gap * SR:          # not too close to the last one
            found.append(int(i))
    return [0] + [i * hop for i in found if i * hop > gap * SR]


def stop_recording():
    global raw, sample, index, cut, peak, starts
    mic.stop()
    peak = 0.0
    raw = np.concatenate(recording) if recording else np.zeros(1)
    cut = tidy(raw)
    x = raw[cut[0]:cut[1]].copy()
    x *= 0.9 / max(np.abs(x).max(), 1e-6)  # normalize: the peak at 0.9
    fade = min(len(x), int(0.01 * SR))     # 10 ms in and out: no clicks at the edges
    x[:fade] *= np.linspace(0, 1, fade)
    x[len(x) - fade:] *= np.linspace(1, 0, fade)
    sample, index = x, np.arange(len(x))
    starts = onsets(sample)
    return len(sample) / SR                # seconds


def picture(x, width=800):
    """The lowest and the highest sample of each column: enough to draw the wave."""
    columns = np.array_split(x, width)
    return [[float(c.min()), float(c.max())] if len(c) else [0.0, 0.0] for c in columns]


def receive(status, data1=0, data2=0):
    kind = status >> 4
    if kind == 0x9 and data2 > 0:
        k = (data1 - ROOT) % len(starts)                        # the slices repeat along the keyboard
        end = starts[k + 1] if k + 1 < len(starts) else len(sample)
        voices[data1] = {"pos": float(starts[k]), "end": end, "rate": 1.0,
                         "amp": data2 / 127, "gate": True, "level": 1.0}
    elif kind in (0x8, 0x9) and data1 in voices:
        voices[data1]["gate"] = False


def callback(outdata, frames, time, status):
    n = np.arange(frames)
    out = np.zeros(frames)
    for note, v in list(voices.items()):
        where = v["pos"] + v["rate"] * n                        # the positions to read: fractions too
        v["pos"] = where[-1] + v["rate"]
        x = np.interp(where, index, sample, right=0.0)          # between two samples: a straight line
        x[where >= v["end"]] = 0.0                              # not into the next slice
        if v["gate"]:
            env = np.ones(frames)
        else:                                                   # let go: down in 50 ms
            env = v["level"] * np.exp(-(n + 1) / (0.05 / 4 * SR))
            v["level"] = env[-1]
        out += v["amp"] * env * x
        if v["pos"] >= v["end"] - 1200:                         # 25 ms from the next slice: let go
            v["gate"] = False
        if v["pos"] >= len(sample) or v["level"] < 1e-4:
            del voices[note]
    outdata[:, 0] = 0.5 * np.tanh(out)


stream = sd.OutputStream(samplerate=SR, blocksize=256, channels=1, callback=callback)
stream.start()
