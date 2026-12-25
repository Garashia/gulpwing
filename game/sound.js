// Gulpwing • a tiny sixteenth-note tracker. A digit is a scale degree
// (0 = tonic, 7 = octave), a dash holds, and a dot leaves space.
const parts = {
  A: ['45362511', [
    '5--. 7-89 --7. 5-4.', '4-.1 --4. 6--- .84.',
    '6--. 4-26 ---4 8-6.', '7--- .54. 2--- ..2.',
    '3-.5 --7. 9--8 --7.', '6-.4 --1. 3-46 -84.',
    '2--. 4-57 ---- ..8.', '9--- 7-5. 4--- .24.',
  ]],
  B: ['63412345', [
    '.24. 5--7 --5. ..4.', '2--- ..14 --2. .42.',
    '3-5. 7--9 --8. 7-5.', '4--- 2-1. 0--- ..2.',
    '1--3 --5. 78-. 5---', '2--4 --6. 89-. 6---',
    '5-7. .5-4 --3. 2-3.', '4-.6 --8. 6--- .84.',
  ]],
  C: ['15642345', [
    '7-.4 2-4. 7-89 --7.', '8--6 --4. .14. 6-8.',
    '9-.7 5-7. 9--- b-9.', '7--5 --3. .35. 7-5.',
    '8-75 --3. 1-35 --7.', '6-42 --4. 6-48 --6.',
    '5-.5 7-89 --7. 5-3.', '4-.6 8--6 --4. ..46',
  ]],
  D: ['64534255', [
    '9--- --7. .54. 2---', '5--- .7-5 --3. ..5.',
    '6--- --4. .14. 6---', '8--- .6-4 --2. ..4.',
    '5--7 --9. b--9 --7.', '8--5 --3. .15. 7-5.',
    '4--- .6-8 ---- .64.', '1-34 --6. 8--- ....',
  ]]
}
for (const [, lines] of Object.values(parts))
  lines.forEach((s, i) => { lines[i] = s.replaceAll(' ', '') })

// Bass, then close four-note keyboard voicings relative to the tonic.
const chords = [null, [0,0,4,7,11], [2,0,2,5,9], [4,-1,2,4,7],
  [5,0,4,5,9], [-5,-1,2,5,9], [-3,0,4,7,9]]
const scale = [0,2,4,5,7,9,11,12,14,16,17,19]
const hz = n => 440 * 2 ** ((n - 69) / 12)

export class Sound {
  constructor() {
    this.mode = 'menu'
    this.world = this.step = this.next = 0
    this.last = {}
    this.levels = [1,1]
    this.hurry = false
  }

  unlock() {
    // No audio allocation until the first user gesture.
    if (!this.ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext
      if (!Audio) return
      try { this.ctx = new Audio() } catch { return }
      const c = this.ctx
      const master = this.master = c.createGain()
      master.gain.value = this.silent || this.paused ? 0 : .8
      master.connect(c.destination)
      // Music and effects have a bus, and a volume, of their own.
      this.bgm = c.createGain();this.se = c.createGain()
      this.bgm.connect(master);this.se.connect(master)
      this.volume()
      const bus = pan => {
        if (!c.createStereoPanner) return this.bgm
        const p = c.createStereoPanner()
        p.pan.value = pan
        p.connect(this.bgm)
        return p
      }
      this.left = bus(-.38)
      this.right = bus(.38)
      this.lead = bus(-.08)
      const delay = this.delay = c.createDelay()
      const mix = c.createGain()
      mix.gain.value = .18
      this.lead.connect(delay).connect(mix).connect(this.right)
      const wave = partials => c.createPeriodicWave(new Float32Array(partials.length), new Float32Array(partials))
      this.flute = wave([0,1,.28,.17,0,.08,.05])
      this.reed = wave([0,1,.40,-.18,-.24,-.06,.09,.11])
      this.bass = wave([0,1,.43,.34,.13,.08,.05])
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random()*2-1
      this.timer = setInterval(() => this.pump(), 35)
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
  }

  setMode(mode, world = 0) {
    if (mode === this.mode && world === this.world) return
    const playing = m => m === 'roll' || m === 'fly'
    const crossing = playing(this.mode) && playing(mode)
    this.mode = mode
    this.world = world
    // Change tempo and instruments on the next scheduled sixteenth note.
    if (crossing) return
    this.step = 0
    this.next = (this.ctx?.currentTime || 0) + (mode === 'win' ? 1.3 : .12)
  }

  // Steps from 0 to 10. A square curve sounds even to the ear; 7 and 8 are 1.
  volume(bgm, se) {
    if (bgm != null) this.levels = [(bgm/7)**2, (se/8)**2]
    if (!this.ctx) return
    this.bgm.gain.value = this.levels[0]
    this.se.gain.value = this.levels[1]
  }

  mute(value) { this.silent = !!value; this.sync() }
  pause(value) { this.paused = !!value; this.sync() }
  sync() {
    if (!this.ctx) return
    const gain = this.master.gain
    gain.setTargetAtTime(this.silent || this.paused ? 0 : .8, this.ctx.currentTime, .009)
  }

  // Negative frequencies select filtered noise.
  voice(t, type, f, seconds, amplitude, to = f, out = this.bgm, attack = .004) {
    const c = this.ctx, env = c.createGain(), end = t + seconds
    let src, pitch
    if (f > 0) {
      src = c.createOscillator()
      if (typeof type === 'string') src.type = type
      else src.setPeriodicWave(type)
      pitch = src.frequency
      src.connect(env)
    } else {
      src = c.createBufferSource()
      src.buffer = this.noise
      const filter = c.createBiquadFilter()
      filter.type = type
      pitch = filter.frequency
      src.connect(filter).connect(env)
    }
    pitch.setValueAtTime(Math.abs(f), t)
    if (f !== to) pitch.exponentialRampToValueAtTime(Math.abs(to), t + seconds * .84)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(amplitude, t + attack)
    if (seconds >= .20 || out === this.lead) {
      const sweep = f !== to
      env.gain.exponentialRampToValueAtTime(amplitude * (sweep ? .23 : .25), t + seconds * (sweep ? .64 : .42))
    }
    env.gain.exponentialRampToValueAtTime(.00008, end)
    env.connect(out)
    src.start(t)
    src.stop(end + .002)
  }

  pump() {
    if (this.silent || this.paused || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    this.next = Math.max(now + .005, this.next)
    const fast = this.mode === 'fly', calm = this.mode === 'menu' || this.mode === 'win'
    const w = this.world % 3
    // Running out of time, or facing the robot, pushes the tempo.
    const dt = 15 / (((fast ? 144 : calm ? 103 : 118) + w*4) * (this.hurry && !calm ? 1.22 : 1))
    const order = (fast ? ['CDCA','DCAC','CBDA'] : ['ABAD','BADA','DABC'])[w]
    this.delay.delayTime.value = dt * 3
    while (this.next < now + .12) {
      const beat = this.step % 16, bar = this.step >> 4, section = bar >> 3
      const [harmony, lines] = parts[order[section]]
      const chord = chords[harmony[bar%8]], notes = lines[bar%8]
      const root = [62,59,64][w], t = this.next + (beat % 2 && !fast ? dt*.09 : 0)
      const tone = (wave, n, len, vol, bus, att) => this.voice(t,wave,hz(root+n),dt*len,vol,hz(root+n),bus,att)
      const n = scale[parseInt(notes[beat], 12)]
      if (n != null && !calm) {
        let hold = 1
        while (notes[beat+hold] === '-') hold++
        tone(fast ? this.reed : this.flute, n, hold*1.08+1.4, .091, this.lead, .012)
      }
      if (calm || fast || section === 2) {
        if (beat % 2 === 0) {
          const a = chord[[1,3,4,2,3,2,4,3][beat/2]] + 12
          tone('triangle', a, 3.8, calm ? .07 : .037, this.right)
        }
      }
      if ((calm ? [0,10] : fast ? [2,6,10,14] : [0,6,11]).includes(beat))
        for (const v of chord.slice(1)) tone(this.flute,v,calm?9:4,.025,this.left,.015)
      const bass = chord[0] - 24
      if ((calm ? [0,8] : fast ? [0,3,6,8,10,12,14] : [0,3,6,8,11,14]).includes(beat))
        tone(this.bass, bass + (beat === 6 || beat === 14 ? 12 : beat === 11 ? 7 : 0), calm?8:4.9,.145)
      if (!calm) {
        if (beat === 0 || beat === 8 || beat === (fast ? 6 : 10) || (beat === 14 && bar%4 === 3))
          this.voice(t,'sine',142,.19,.205,36)
        if (beat%8 === 4 || (beat === 15 && bar%8 === 7)) {
          this.voice(t,'sine',220,.1,.074,133)
          this.voice(t,'bandpass',-3250,.17,.082,-1300)
        }
        if (!(beat%2) || (beat === 15 && bar%2))
          this.voice(t,'highpass',-7200,beat===14 ? .105 : .046,beat%4 ? .033 : .014,-7200,this.right)
      }
      this.next += dt
      this.step = (this.step + 1) % 512
    }
  }

  fx(name, count = 0) {
    if (!this.ctx || this.silent || this.paused) return
    const now = this.ctx.currentTime
    if (now - this.last[name] < ({shoot:.078,clang:.07,enemyShot:.09,stamp:.12}[name] || .035)) return
    this.last[name] = now
    const v = (f,to,d,a,offset=0,type=this.reed) => this.voice(now+offset,type,f,d,a,to,this.se)
    const chime = (notes, gap=.07, len=.34, volume=.14) =>
      notes.forEach((n,i) => v(hz(n),hz(n),len,volume,i*gap,this.flute))
    switch (name) {
      case 'tick': v(700,960,.067,.087); break
      case 'start': chime([62,69,74,78,81],.053); break
      case 'gem': {
        const note = [74,76,78,81,83][Math.abs(count|0)%5]
        chime([note,note+12],.043,.23,.105); break
      }
      case 'ready': chime([74,81,86,81,88],.061,.38,.12); break
      case 'chomp': v(-4800,-450,.19,.20,0,'bandpass'); v(560,68,.18,.2); break
      case 'gulp': v(172,790,.135,.18,0,'sine'); v(510,58,.25,.24,.077,'sine'); chime([81,86],.12,.32,.09); break
      case 'jump': v(275,920,.205,.135,0,this.flute); break
      case 'land': v(153,56,.135,.17,0,'sine'); v(-960,-320,.09,.084,0,'lowpass'); break
      case 'bump': v(290,75,.14,.16); break
      case 'hurt': v(332,64,.36,.17); v(249,61,.29,.13,.07); break
      case 'fall': v(719,62,.71,.15,0,this.flute); v(535,46,.65,.088,.1); break
      case 'boost': v(-650,-5100,.32,.15,0,'bandpass'); v(135,880,.32,.125); break
      case 'check': chime([69,74,78,81],.062); break
      case 'goal': chime([62,66,69,74,78,81,86],.086,.59); break
      case 'launch': v(-500,-5200,.91,.28,0,'bandpass'); v(82,700,.78,.15); break
      case 'shoot': v(850,196,.096,.066,0,'triangle'); break
      case 'boom': v(-2950,-110,.35,.26,0,'lowpass'); v(120,33,.32,.19,0,'sine'); break
      case 'ring': chime([81,86,93],.052,.3,.10); break
      case 'pipe': v(220,1250,.5,.13,0,'sine'); v(-900,-4200,.5,.12,0,'bandpass'); break
      case 'charge': v(120,520,.5,.13); v(180,780,.5,.08,.04,'square'); break
      case 'clack': v(1900,900,.05,.16,0,'triangle'); v(-2600,-700,.07,.14,0,'bandpass'); break
      case 'stamp': v(96,34,.24,.24,0,'sine'); v(-700,-90,.2,.2,0,'lowpass'); v(1400,700,.05,.05,.01,'square'); break
      case 'enemyShot': v(430,150,.14,.075,0,'square'); break
      case 'clang': v(1250,1180,.09,.06,0,'square'); v(1810,1700,.12,.05,0,'triangle'); break
      case 'alarm': for (const i of [0,1,2]) { v(620,930,.2,.11,i*.3,'square'); v(310,465,.2,.08,i*.3) } break
      case 'missile': v(-600,-3600,.42,.13,0,'bandpass'); v(210,640,.36,.07); break
      case 'fuel': chime([67,74,79,86],.045,.2,.1); break
      case 'clock': chime([79,84,88,91],.05,.3,.12); break
      case 'tock': v(1500,1400,.045,.09,0,'triangle'); v(750,700,.06,.06,0,'triangle'); break
      case 'win': chime([62,69,74,78,81,78,81,86],.132,.72); chime([50,57,62,66,69,66,69,74],.132,.78,.105); break
    }
  }
}
