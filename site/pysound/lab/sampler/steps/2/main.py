import numpy as np
import sounddevice as sd

SR = 48000
x = np.zeros(1)
piece = x

blocks = []

def heard(indata, frames, time, status):
    blocks.append(indata[:, 0].copy())

mic = sd.InputStream(samplerate=SR, channels=1, callback=heard)

def start():
    blocks.clear()
    mic.start()

def stop():
    mic.stop()
    return np.concatenate(blocks)

def cut(a, b):
    global piece
    piece = x[int(a * SR):int(b * SR)]
