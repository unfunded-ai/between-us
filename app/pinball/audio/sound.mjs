// Original sounds. One-shot samples are synthesized once per table and reused.
// A small mono bank keeps the cost of a busy game independent of screen size.
const RATE = 24000
const TAU = 2 * Math.PI
const clamp = (n, max = 1) => Math.max(0, Math.min(max, n || 0))
const pan = x => (clamp(x / 512, 2) - 1) * 0.69

// Model the short contact, the resonant part and the cabinet separately.
// All times are seconds. Each resonator fades to 1/500 of its starting level.
function sample(ctx, type, space, bar = 0) {
  const duration = {
    roll: 1.17, flip: .095, release: .08, wall: .064, flipper: .072,
    bumper: 1.8, sling: .128, spinner: .095, target: .315, lane: 1.22,
    launch: .26, ramp: .41, drain: .34, bell: .45
  }[type]
  if (!duration) return
  const buffer = ctx.createBuffer(1, Math.ceil(RATE * duration), RATE)
  const data = buffer.getChannelData(0)
  function ring(hz, amp, length, delay = 0, end = hz) {
    let phase = 0
    let step = TAU * hz / RATE
    const size = Math.round(RATE * length)
    const increase = TAU * (end - hz) / (RATE * size)
    const decay = Math.exp(-6.22 / size)
    const offset = Math.round(RATE * delay)
    for (let i = 0; i < size && i + offset < data.length; i++) {
      data[i + offset] += Math.sin(phase) * amp * Math.min(1, i / 13)
      phase += step
      step += increase
      amp *= decay
    }
  }
  function click(delay, amp, width, damping = .76) {
    const count = Math.ceil(RATE * width)
    const offset = Math.round(RATE * delay)
    const decay = Math.exp(-6 / count)
    let n = 0
    for (let i = 0; i < count && i + offset < data.length; i++) {
      n += damping * (Math.random() * 2 - 1 - n)
      data[i + offset] += n * amp * Math.min(1, i / 6)
      amp *= decay
    }
  }
  function knock(start, pitch, volume) {
    click(start, volume * .79, .014)
    ring(pitch, volume * .48, .054, start, pitch * .64)
    ring(pitch * 2.86, volume * .27, .029, start)
    ring(177, volume * .21, .063, start)
  }
  function chime(f, volume) {
    if (space) {
      // Two detuned oscillators and a quick upward sweep on Orbital.
      ring(f, volume * .65, duration, 0, f * 1.033)
      ring(f * 1.009, volume * .38, duration * .81)
      ring(f / 2, volume * .34, .104, 0, f * 1.98)
    } else {
      // A struck bell bar with inharmonic overtones on Rocket Club.
      ring(f, volume * .79, duration)
      ring(f * 2.76, volume * .22, duration * .55)
      ring(f * 5.28, volume * .11, duration * .2)
      click(0, volume * .24, .008)
    }
  }
  function strikeBar(f, level, sustain) {
    // The scoring coil strikes just after the bumper snaps. A close pair
    // of resonances beats gently as the brighter metal partials die away.
    const at = .012
    click(at, level * .61, .006)
    ring(f, level * .74, sustain, at)
    ring(f + 2.35, level * .19, sustain * .84, at)
    ring(f * 2.756, level * .31, sustain * .46, at)
    ring(f * 5.385, level * .14, sustain * .19, at)
    ring(f * 8.83, level * .055, .105, at)
    // A short wooden-box resonance and the reflected strike.
    ring(312, level * .21, .12, at)
    ring(f, level * .077, sustain * .61, at + .024)
    if (space) ring(f * 2.004, level * .115, sustain * .57, at)
  }
  switch (type) {
    case 'roll': {
      // Two scales of noise for contact grain, plus irregular quiet seam taps.
      let fine = 0, body = 0, floor = 0
      for (let i = 0; i < data.length; i++) {
        fine += .39 * (Math.random() * 2 - 1 - fine)
        body += .124 * (fine - body)
        floor += .046 * (body - floor)
        const fade = Math.min(1, i / 100, (data.length - i) / 100)
        data[i] = ((body - floor) * 1.45 + (fine - body) * .13) * fade
      }
      for (let t = .01; t < duration - .046; t += .008 + Math.random() * .065) {
        ring(460 + Math.random() * 170, .11 * Math.random(), .040, t)
      }
      break
    }
    case 'flip':
      knock(0, 360, .71)
      knock(.021, 235, .91)
      ring(1264, .089, .065, .021)
      break
    case 'release':
      knock(0, 490, .24)
      knock(.016, 320, .51)
      break
    case 'wall':
      knock(0, 694, .51)
      ring(3521, .14, .056)
      break
    case 'flipper':
      knock(0, 295, .59)
      ring(1420, .08, .031)
      break
    case 'sling':
      knock(0, 865, .51)
      knock(.009, 252, .71)
      ring(481, .28, .105, .009, 120)
      break
    case 'bumper':
      knock(0, 635, .41)
      knock(.009, 226, .56)
      click(.047, .19, .013, .32)
      strikeBar((space ? [784, 1174.66, 987.77] : [698.46, 1046.5, 880])[bar],
        [.43, .37, .40][bar], [1.72, 1.46, 1.59][bar])
      break
    case 'spinner':
      for (let t of [0, .023, .061]) {
        click(t, .41, .008)
        ring(1450, .24, .033, t)
      }
      break
    case 'target':
      knock(0, 940, .52)
      chime(space ? 739.99 : 880, .34)
      break
    case 'lane':
      click(0, .25, .01)
      strikeBar([698.46, 880, 1046.5, 880][bar], .31, 1.17)
      break
    case 'ramp':
      for (let t of [0, .059, .143, .245, .313]) {
        click(t, .38, .024)
        ring(1790 - t * 1350, .146, .089, t)
        ring(744, .15, .091, t)
      }
      ring(523.25, .21, .39, 0, 1568)
      break
    case 'launch':
      knock(0, 271, 1)
      ring(810, .21, .204, 0, 268)
      for (let t of [.011, .027, .047, .072, .109]) click(t, .38, .017)
      knock(.177, 560, .33)
      break
    case 'drain':
      knock(0, 220, .81)
      knock(.127, 301, .52)
      knock(.215, 489, .39)
      knock(.269, 452, .2)
      break
    case 'bell':
      chime(523.25, .31)
      break
  }
  return buffer
}

const melodies = {
  save: [0, 7],
  bonus: [0, 4, 7, 12],
  multiball: [0, 7, 12, 11, 14, 16, 19],
  over: [7, 4, 0, -5, -12]
}
// Repeated contacts from consecutive physics steps are one audible impact.
const cooldown = { wall: .027, flipper: .032, spinner: .058, sling: .037, bumper: .034, lane: .044, target: .042, ramp: .12 }

export class Sound {
  constructor(table) {
    this.space = table === 'orbital'
    this.muted = false
    this.sources = new Set()
    this.samples = new Map()
    this.last = new Map()
  }

  // Must be called synchronously from the tap, including after an interruption.
  unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Audio || this.done || this.muted) return
    try {
      if (!this.ctx) {
        const ctx = this.ctx = new Audio({ latencyHint: 'interactive' })
        this.master = ctx.createGain()
        this.master.gain.value = .82
        const soft = ctx.createWaveShaper()
        soft.curve = Float32Array.from({length: 1025}, (_, i) => .93 * Math.tanh((i - 512) / 445))
        this.master.connect(soft).connect(ctx.destination)
        this.rolling = ctx.createBufferSource()
        this.rolling.loop = true
        this.rolling.buffer = sample(ctx, 'roll', this.space)
        this.level = ctx.createGain()
        this.level.gain.value = 0
        this.position = ctx.createStereoPanner()
        this.rolling.connect(this.level).connect(this.position).connect(this.master)
        // Precompute before the first bumper contact, including after a muted start.
        for (let i = 0; i < 3; i++) {
          this.samples.set('bumper'+i, sample(ctx, 'bumper', this.space, i))
        }
        this.rolling.start()
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
    } catch {
      // A browser can deny audio. Play remains available.
      this.destroy()
    }
  }

  mute(on) {
    this.muted = Boolean(on)
    if (!this.ctx) return
    const now = this.ctx.currentTime
    this.master.gain.setTargetAtTime(this.muted ? 0 : .82, now, .004)
    if (this.muted) {
      this.update(0)
      for (const s of this.sources) s.stop(now + .015)
      this.last.clear()
    }
  }

  play(type, x = 512, strength = 1, index = 0) {
    const ctx = this.ctx
    if (!ctx || this.muted || !(strength > 0)) return
    const now = ctx.currentTime
    const sequence = melodies[type]
    // Use the switch identity, not impact position. All three Orbital
    // bumpers are on the right and adjacent hits can land in one frame.
    const tuned = type === 'bumper' || type === 'lane'
    const key = tuned ? type + index : sequence ? 'bell' : type
    const trigger = tuned ? key : type
    if (now - this.last.get(trigger) < (cooldown[type] || 0)) return
    if (!this.samples.has(key)) this.samples.set(key, sample(ctx, type === 'lane' ? type : key, this.space, index))
    const buffer = this.samples.get(key)
    if (!buffer) return
    this.last.set(trigger, now)
    const hit = (rate, when) => {
      if (this.sources.size >= 36) return
      const s = ctx.createBufferSource()
      const p = ctx.createStereoPanner()
      const gain = ctx.createGain()
      s.buffer = buffer
      s.playbackRate.value = rate
      p.pan.value = pan(x)
      gain.gain.value = Math.sqrt(clamp(strength))
      s.connect(gain).connect(p).connect(this.master)
      this.sources.add(s)
      s.onended = () => {
        s.disconnect()
        gain.disconnect()
        p.disconnect()
        this.sources.delete(s)
      }
      s.start(when)
    }
    if (sequence) {
      const spacing = type === 'over' ? .17 : .092
      sequence.forEach((note, i) => hit(2 ** ((note + (this.space ? 2 : 0)) / 12), now + spacing * i))
    } else {
      // Every strike has its own voice so ringing bars overlap.
      hit(tuned ? 1 : .98 + Math.random() * .04, now)
    }
  }

  update(speed, x = 512) {
    if (!this.ctx) return
    const v = this.muted ? 0 : clamp(speed, 5)
    if (v < .04 && !this.moving) return
    this.moving = v >= .04
    const now = this.ctx.currentTime
    this.level.gain.setTargetAtTime(this.moving ? .088 * Math.sqrt(v) : 0, now, .023)
    this.rolling.playbackRate.setTargetAtTime(.43 + v * .46, now, .034)
    this.position.pan.setTargetAtTime(pan(x), now, .022)
  }

  destroy() {
    this.done = true
    if (!this.ctx) return
    this.master?.disconnect()
    this.ctx.close().catch(() => {})
    this.ctx = null
    this.samples.clear()
    this.sources.clear()
  }
}

