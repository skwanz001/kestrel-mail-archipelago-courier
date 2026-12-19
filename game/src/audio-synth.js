// All sound is synthesised with Web Audio: a puttering radial engine whose
// note follows the throttle, wind rush that grows with airspeed, a chime
// for a threaded ring, a stall horn, and thuds/splashes for arrivals.
// Nothing starts until the pilot first touches a key or the mouse, as
// browsers require.

export function createAudioRig() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let master = null;

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);

    // Engine: sawtooth through a lowpass, with a slower putter LFO on gain.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const putter = ctx.createOscillator();
    putter.frequency.value = 11;
    const putterDepth = ctx.createGain();
    putterDepth.gain.value = 0.035;
    putter.connect(putterDepth);
    putterDepth.connect(engineGain.gain);
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    putter.start();

    // Wind: looping filtered noise, gain follows airspeed.
    const noise = makeNoiseSource(ctx);
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    noise.start();
    return true;
  }

  function makeNoiseSource(audioCtx) {
    const buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    return source;
  }

  function updateEngine(throttle, speed, flying) {
    if (!ctx) return;
    const rpm = 46 + throttle * 88;
    engineOsc.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
    engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.11 : 0, ctx.currentTime, 0.1);
    windGain.gain.setTargetAtTime(flying ? Math.min(0.14, speed / 620) : 0, ctx.currentTime, 0.15);
  }

  function tone(freq, seconds, type, volume, slideTo) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + seconds + 0.02);
  }

  function noiseBurst(seconds, volume, filterFreq) {
    if (!ctx) return;
    const source = makeNoiseSource(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    source.stop(ctx.currentTime + seconds + 0.02);
  }

  return {
    ensureStarted,
    updateEngine,
    ringChime() { tone(880, 0.35, 'sine', 0.16); tone(1318, 0.5, 'sine', 0.12); },
    parcelAway() { tone(520, 0.4, 'triangle', 0.12, 240); },
    parcelLanded() { tone(660, 0.3, 'sine', 0.14); tone(990, 0.45, 'sine', 0.12); },
    stallHorn() { tone(392, 0.28, 'square', 0.05); },
    touchdown() { noiseBurst(0.22, 0.2, 300); },
    hardThump() { noiseBurst(0.45, 0.34, 180); tone(70, 0.4, 'sine', 0.22, 42); },
    splash() { noiseBurst(0.9, 0.3, 1400); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.14), i * 140)); },
  };
}
