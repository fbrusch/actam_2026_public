"""sounddevice for the browser: a stand-in with the same interface, for JupyterLite.

In a local Jupyter, `pip install sounddevice` and this file is not used.
In the browser, Python runs in a web worker and cannot reach the sound card.
So the roles are turned around: a background task calls your callback a little
ahead of time, about 150 ms, and sends each block to the page, where an
AudioWorklet plays them in order. If the blocks do not arrive in time, the
worklet plays silence and reports an underflow, as a real sound card would.

    import sounddevice as sd

    def callback(outdata, frames, time, status):
        outdata[:, 0] = ...                  # frames new samples

    stream = sd.OutputStream(samplerate=48000, blocksize=512, channels=1, callback=callback)
    stream.start()
    ...
    stream.stop()

The other way, the microphone: an InputStream calls its callback with the
blocks the page has heard (the browser asks for permission first).

    def callback(indata, frames, time, status):
        blocks.append(indata[:, 0].copy())

    mic = sd.InputStream(samplerate=48000, channels=1, callback=callback)
    mic.start()
    ...
    mic.stop()

Browsers only start audio after a click: press the button that appears when
this module is imported.
"""
import asyncio
import json
import uuid
from types import SimpleNamespace

import numpy as np
import js
from pyodide.ffi import create_proxy, to_js
from IPython.display import HTML, display

_ID = uuid.uuid4().hex[:8]
_CHANNEL = js.BroadcastChannel.new(f"actam-audio-{_ID}")
_page = {"played": 0, "underflows": 0, "ready": False}
_streams = []
_inputs = []


def _on_message(event):
    if getattr(event.data, "type", None) == "input":           # a block from the microphone
        samples = np.frombuffer(event.data.data.to_bytes(), dtype=np.float32)
        for stream in list(_inputs):
            try:
                stream._feed(samples)
            except Exception:
                stream.stop()
                raise
        return
    message = event.data.to_py() if hasattr(event.data, "to_py") else event.data
    if message.get("type") == "played":
        _page["played"] = int(message["frames"])
        _page["underflows"] = int(message["underflows"])
    elif message.get("type") == "ready":
        _page["ready"] = True


_listener = create_proxy(_on_message)
_CHANNEL.onmessage = _listener


def _post(message):
    _CHANNEL.postMessage(to_js(message, dict_converter=js.Object.fromEntries))


class CallbackFlags:
    """What went wrong since the last block; like sounddevice's."""

    def __init__(self, output_underflow=False):
        self.output_underflow = output_underflow

    def __bool__(self):
        return self.output_underflow

    def __repr__(self):
        return "output underflow" if self.output_underflow else ""


class OutputStream:
    def __init__(self, samplerate=48000, blocksize=512, channels=1, callback=None,
                 dtype="float32", latency=0.15, **kwargs):
        if callback is None:
            raise TypeError("OutputStream needs a callback(outdata, frames, time, status).")
        self.samplerate = int(samplerate)
        self.blocksize = int(blocksize) or 512
        self.channels = int(channels)
        self.callback = callback
        self.latency = float(latency) if isinstance(latency, (int, float)) else 0.15
        self.active = False
        self._task = None
        self._produced = 0
        self._start_played = 0
        self._underflows = 0

    @property
    def time(self):
        """Seconds of sound played since start, by the page's clock."""
        return (_page["played"] - self._start_played) / self.samplerate

    def start(self):
        if self.active:
            return
        for other in list(_streams):
            other.stop()
        _post({"type": "start", "rate": self.samplerate, "channels": self.channels})
        self._produced = 0
        self._start_played = _page["played"]
        self._underflows = _page["underflows"]
        self.active = True
        _streams.append(self)
        self._task = asyncio.ensure_future(self._pump())

    def stop(self):
        self.active = False
        if self in _streams:
            _streams.remove(self)
            _post({"type": "stop"})

    close = abort = stop

    def __enter__(self):
        self.start()
        return self

    def __exit__(self, *exc):
        self.stop()

    async def _pump(self):
        block_s = self.blocksize / self.samplerate
        while self.active and not _page["ready"]:     # the button has not been pressed yet
            await asyncio.sleep(0.05)
        self._start_played = _page["played"]
        while self.active:
            played = _page["played"] - self._start_played
            while self.active and self._produced - played < self.latency * self.samplerate:
                outdata = np.zeros((self.blocksize, self.channels), dtype=np.float32)
                status = CallbackFlags(_page["underflows"] > self._underflows)
                self._underflows = _page["underflows"]
                info = SimpleNamespace(currentTime=played / self.samplerate,
                                       outputBufferDacTime=self._produced / self.samplerate)
                try:
                    self.callback(outdata, self.blocksize, info, status)
                except Exception:
                    self.active = False
                    _post({"type": "stop"})
                    raise
                block = np.clip(outdata, -1, 1).astype(np.float32).reshape(-1)
                data = js.Float32Array.new(to_js(block.tobytes()).buffer)
                _CHANNEL.postMessage(to_js({"type": "block", "data": data}, dict_converter=js.Object.fromEntries))
                self._produced += self.blocksize
            await asyncio.sleep(block_s / 2)
        if self in _streams:                 # the callback ended the stream: let the queue play out
            _streams.remove(self)
            _post({"type": "end"})


class InputStream:
    """The microphone, in blocks: callback(indata, frames, time, status), indata of shape (frames, 1)."""

    def __init__(self, samplerate=48000, blocksize=0, channels=1, callback=None,
                 dtype="float32", **kwargs):
        if callback is None:
            raise TypeError("InputStream needs a callback(indata, frames, time, status).")
        self.samplerate = int(samplerate)            # the page's rate: the browser resamples the microphone
        self.blocksize = int(blocksize)              # 0: the blocks as they come, 512 frames
        self.channels = 1
        self.callback = callback
        self.active = False
        self._heard = 0
        self._pending = np.zeros(0, dtype=np.float32)

    @property
    def time(self):
        """Seconds of sound heard since start."""
        return self._heard / self.samplerate

    def start(self):
        if self.active:
            return
        self.active = True
        self._heard = 0
        self._pending = np.zeros(0, dtype=np.float32)
        _inputs.append(self)
        _post({"type": "listen", "on": True, "rate": self.samplerate})

    def stop(self):
        self.active = False
        if self in _inputs:
            _inputs.remove(self)
        if not _inputs:
            _post({"type": "listen", "on": False})

    close = abort = stop

    def __enter__(self):
        self.start()
        return self

    def __exit__(self, *exc):
        self.stop()

    def _feed(self, samples):
        size = self.blocksize or len(samples)
        data = np.concatenate([self._pending, samples]) if len(self._pending) else samples
        while len(data) >= size and self.active:
            block, data = data[:size], data[size:]
            info = SimpleNamespace(currentTime=self._heard / self.samplerate,
                                   inputBufferAdcTime=self._heard / self.samplerate)
            self.callback(block.reshape(-1, 1), size, info, CallbackFlags())
            self._heard += size
        self._pending = data


def play(data, samplerate=48000):
    """Play an array once, like sounddevice.play."""
    data = np.asarray(data, dtype=np.float32)
    if data.ndim == 1:
        data = data[:, None]
    position = [0]

    def callback(outdata, frames, time, status):
        chunk = data[position[0]:position[0] + frames]
        outdata[:len(chunk)] = chunk
        position[0] += frames
        if position[0] >= len(data):
            stream.active = False

    stream = OutputStream(samplerate=samplerate, channels=data.shape[1], callback=callback)
    stream.start()
    return stream


def stop():
    for stream in list(_streams) + list(_inputs):
        stream.stop()


_WORKLET = """
class Player extends AudioWorkletProcessor {
  constructor() {
    super();
    this.queue = []; this.offset = 0; this.channels = 1;
    this.played = 0; this.underflows = 0; this.active = false; this.tick = 0;
    this.listening = false; this.heard = new Float32Array(512); this.filled = 0;
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'block') this.queue.push(m.data);
      else if (m.type === 'listen') { this.listening = m.on; this.filled = 0; }
      else if (m.type === 'start') { this.queue = []; this.offset = 0; this.channels = m.channels; this.active = true; }
      else if (m.type === 'stop') { this.queue = []; this.offset = 0; this.active = false; }
      else if (m.type === 'end') this.active = false;
    };
  }
  process(inputs, outputs) {
    const out = outputs[0], n = out[0].length, ch = this.channels;
    const mic = inputs[0] && inputs[0][0];
    if (this.listening && mic) {                 // the microphone, sent on in blocks of 512
      for (let i = 0; i < mic.length; i++) {
        this.heard[this.filled++] = mic[i];
        if (this.filled === this.heard.length) {
          this.port.postMessage({ type: 'input', data: this.heard }, [this.heard.buffer]);
          this.heard = new Float32Array(512); this.filled = 0;
        }
      }
    }
    let starved = false;
    for (let i = 0; i < n; i++) {
      if (!this.queue.length) { for (const c of out) c[i] = 0; if (this.active) starved = true; continue; }
      const b = this.queue[0];
      for (let c = 0; c < out.length; c++) out[c][i] = b[this.offset * ch + Math.min(c, ch - 1)];
      this.offset++; this.played++;
      if (this.offset * ch >= b.length) { this.queue.shift(); this.offset = 0; }
    }
    if (starved && this.played > 0) this.underflows++;
    if (++this.tick % 4 === 0) this.port.postMessage({ type: 'played', frames: this.played, underflows: this.underflows });
    return true;
  }
}
registerProcessor('actam-player', Player);
"""

_PANEL = """
<div id="actam-audio-ID" style="font-family: ui-monospace, Menlo, monospace; font-size: 13px; display: flex; gap: 12px; align-items: center;">
  <button style="font: inherit; padding: 6px 12px; border: 1px solid #087e83; background: #087e83; color: #fff; cursor: pointer;">&#9654; audio</button>
  <span class="state">audio off: press the button, or any key</span>
</div>
<script>
(() => {
  const root = document.getElementById('actam-audio-ID');
  const button = root.querySelector('button'), state = root.querySelector('.state');
  const channel = new BroadcastChannel('actam-audio-ID');
  let context = null, player = null, engine = '', rate = 48000, received = 0;
  let wantInput = false, micStream = null, mic = null;   // the microphone, once asked for
  let micNote = '';                                      // shown after the audio state, so it is not overwritten
  const report = (m) => {
    channel.postMessage(m);
    state.textContent = 'audio on (' + engine + ') · ' + (m.frames / context.sampleRate).toFixed(1) + ' s played · underflows: ' + m.underflows + micNote;
  };
  // The same queue logic as the worklet, on the main thread: the fallback.
  function scriptPlayer() {
    const node = context.createScriptProcessor(1024, 1, 2);
    let queue = [], offset = 0, channels = 1, played = 0, underflows = 0, active = false, tick = 0, listening = false;
    node.onaudioprocess = (e) => {
      if (listening) channel.postMessage({ type: 'input', data: new Float32Array(e.inputBuffer.getChannelData(0)) });
      const out = [e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1)], n = out[0].length;
      let starved = false;
      for (let i = 0; i < n; i++) {
        if (!queue.length) { out[0][i] = out[1][i] = 0; if (active) starved = true; continue; }
        const b = queue[0];
        for (let c = 0; c < 2; c++) out[c][i] = b[offset * channels + Math.min(c, channels - 1)];
        offset++; played++;
        if (offset * channels >= b.length) { queue.shift(); offset = 0; }
      }
      if (starved && played > 0) underflows++;
      if (++tick % 2 === 0) report({ type: 'played', frames: played, underflows });
    };
    node.connect(context.destination);
    return { post(m) {
      if (m.type === 'block') queue.push(m.data);
      else if (m.type === 'start') { queue = []; offset = 0; channels = m.channels; active = true; }
      else if (m.type === 'stop') { queue = []; offset = 0; active = false; }
      else if (m.type === 'end') active = false;
      else if (m.type === 'listen') listening = m.on;
    }, node };
  }
  async function workletPlayer() {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    const loaded = context.audioWorklet.addModule(url);
    const late = new Promise((_, reject) => setTimeout(() => reject(new Error('worklet did not load')), 2000));
    await Promise.race([loaded, late]);
    const node = new AudioWorkletNode(context, 'actam-player', { outputChannelCount: [2] });
    node.connect(context.destination);
    node.port.onmessage = (e) => e.data.type === 'input' ? channel.postMessage(e.data) : report(e.data);
    return { post(m) { node.port.postMessage(m, m.data ? [m.data.buffer] : []); }, node };
  }
  async function open(r) {
    if (context && context.sampleRate === r) return;
    if (context) await context.close();
    mic = null;
    context = new AudioContext({ sampleRate: r, latencyHint: 'interactive' });
    try { player = await workletPlayer(); engine = 'AudioWorklet'; }
    catch (error) { player = scriptPlayer(); engine = 'ScriptProcessor'; }
    if (wantInput) await listen();
  }
  // The microphone as it is: no echo cancellation, no noise suppression, no automatic gain.
  // Once open it stays open, so the next recording starts at once.
  async function listen() {
    wantInput = true;
    if (!player) { state.textContent = 'microphone asked for: press the button to start it'; return; }
    try {
      if (!micStream) micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (error) {
      micNote = ' · microphone blocked (' + error.name + '): allow it from the icon in the address bar';
      state.textContent = 'audio on (' + engine + ')' + micNote; return;
    }
    micNote = '';
    if (!mic) { mic = context.createMediaStreamSource(micStream); mic.connect(player.node); }
    const device = (micStream.getAudioTracks()[0] || {}).label || 'microphone';   // which input: a virtual one records silence
    if (wantInput) { player.post({ type: 'listen', on: true }); micNote = ' · recording from: ' + device; }
  }
  let lastStart = null, pending = [];
  async function turnOn() {
    if (button.disabled) return;
    button.disabled = true;
    try {
      await open(rate); await context.resume();
      if (lastStart) player.post(lastStart);
      for (const m of pending) player.post(m);
      pending = [];
      channel.postMessage({ type: 'ready' });
      button.textContent = 'audio on'; state.textContent = 'audio on (' + engine + ')';
    } catch (error) { button.disabled = false; state.textContent = 'audio failed: ' + error; }
  }
  button.onclick = turnOn;
  // Any click or key in the page is a gesture that allows sound: Shift+Enter on the next cell is enough.
  const once = () => {
    removeEventListener('pointerdown', once, true); removeEventListener('keydown', once, true);
    if (document.body.contains(root)) turnOn();          // not for a panel the notebook has replaced
  };
  addEventListener('pointerdown', once, true); addEventListener('keydown', once, true);
  channel.onmessage = async (e) => {
    const m = e.data; received++;
    if (m.type === 'listen') {
      if (m.on) { if (!context) rate = m.rate || rate; await listen(); }
      else { wantInput = false; if (player) player.post({ type: 'listen', on: false }); if (micNote.startsWith(' · recording from')) micNote = ''; }
      return;
    }
    if (m.type === 'input') return;
    if (m.type === 'start') { rate = m.rate; lastStart = m; if (context) await open(rate); }
    if (m.type === 'stop') lastStart = null;
    if (m.type === 'played' || m.type === 'ready') return;
    if (player) player.post(m); else if (m.type === 'block') pending.push(m);
  };
  window['actamAudio_ID'] = { get context() { return context; }, get received() { return received; }, get engine() { return engine; } };
})();
</script>
"""

display(HTML(_PANEL.replace("ID", _ID).replace("WORKLET", json.dumps(_WORKLET))))
