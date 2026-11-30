import numpy as np
import sounddevice as sd

SR = 48000
recording = []                             # the blocks heard, in order
peak = 0.0                                 # the loudest sample of the last block
sample = np.zeros(1)


def heard(indata, frames, time, status):
    global peak
    recording.append(indata[:, 0].copy())  # copy: the block is not ours to keep
    peak = float(np.abs(indata).max())


mic = sd.InputStream(samplerate=SR, channels=1, callback=heard)


def record():
    recording.clear()
    mic.start()


def stop_recording():
    global sample, peak
    mic.stop()
    peak = 0.0
    sample = np.concatenate(recording) if recording else np.zeros(1)
    return len(sample) / SR                # seconds


def listen():
    sd.play(sample, SR)
