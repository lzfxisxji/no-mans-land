# ============================================================
#  music.py — original soundtrack + SFX for NO MAN'S LAND trailer
#  100% synthesized with numpy (no samples).  D minor, 100 BPM.
#  usage: python tools/film/music.py out.wav
# ============================================================
import sys, wave, time
import numpy as np

SR = 48000
DUR = 108.0
N = int(DUR * SR)
rng_master = np.random.default_rng(20261216)

dryL = np.zeros(N); dryR = np.zeros(N)
wetL = np.zeros(N); wetR = np.zeros(N)

T0 = time.time()
def log(*a):
    sys.stdout.write(' '.join(str(x) for x in a) + '\n'); sys.stdout.flush()

def mtof(m): return 440.0 * 2.0 ** ((m - 69) / 12.0)

def add(sig, t0, gain=1.0, pan=0.0, wet=0.0):
    i = int(round(t0 * SR))
    if i < 0:
        sig = sig[-i:]; i = 0
    n = len(sig)
    if i >= N or n <= 0: return
    n = min(n, N - i)
    s = sig[:n] * gain
    a = (pan + 1.0) * np.pi / 4.0
    gl = np.cos(a); gr = np.sin(a)
    dryL[i:i + n] += s * gl; dryR[i:i + n] += s * gr
    if wet > 0:
        wetL[i:i + n] += s * gl * wet; wetR[i:i + n] += s * gr * wet

def adsr(n, a=0.01, r=0.1, hold=1.0):
    e = np.full(n, hold)
    na = min(n, max(1, int(a * SR)))
    nr = min(n, max(1, int(r * SR)))
    e[:na] *= np.linspace(0.0, 1.0, na) ** 1.0
    e[n - nr:] *= np.linspace(1.0, 0.0, nr) ** 1.2
    return e

def band_noise(dur, lo, hi, seed, slope=4.0):
    n = int(dur * SR)
    r = np.random.default_rng(seed)
    x = r.standard_normal(n)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    f[0] = 1e-3
    if lo > 0:
        w = 1.0 / np.sqrt(1.0 + (lo / f) ** (2 * slope))
    else:
        w = np.ones_like(f)
    if hi < SR * 0.49:
        w = w / np.sqrt(1.0 + (f / hi) ** (2 * slope))
    y = np.fft.irfft(X * w, n)
    m = np.max(np.abs(y)) + 1e-9
    return y / m

# ------------------------------------------------------------
#  oscillators
# ------------------------------------------------------------
def saw(freq, dur, p=1.4, nh=20, det=0.0, bright=1.0, vib=0.0, vibf=5.2, vibd=0.3, phase=0.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = freq * 2.0 ** (det / 1200.0)
    if vib > 0:
        f = f * (1.0 + vib * np.sin(2 * np.pi * vibf * t + phase) * np.minimum(1.0, t / max(vibd, 1e-3)))
    ph = 2 * np.pi * np.cumsum(np.full(n, f) if np.isscalar(f) else f) / SR
    out = np.zeros(n)
    kmax = int(min(nh, (SR * 0.42) / max(freq, 20.0)))
    for k in range(1, kmax + 1):
        a = 1.0 / (k ** p)
        if bright < 1.0:
            a *= np.exp(-k * (1.0 - bright) * 0.38)
        out += a * np.sin(k * ph + (k * 0.73 + phase) % 6.283)
    return out

def pad(midi, t0, dur, gain=0.3, bright=0.45, wet=0.55, a=0.8, r=1.3, spread=0.55, dets=(-8.0, 0.0, 8.0)):
    f = mtof(midi)
    for i, d in enumerate(dets):
        s = saw(f, dur, p=1.35, nh=16, det=d, bright=bright, phase=i * 1.7)
        e = adsr(len(s), a, r)
        pan = 0.0 if len(dets) == 1 else (i / (len(dets) - 1) * 2 - 1) * spread
        add(s * e, t0, gain / len(dets), pan, wet)
    # sub body
    n = int(dur * SR); t = np.arange(n) / SR
    sub = np.sin(2 * np.pi * f * 0.5 * t) * adsr(n, a * 1.2, r)
    add(sub, t0, gain * 0.22, 0.0, wet * 0.4)

def lead(midi, t0, dur, gain=0.25, wet=0.45, bright=0.66, vib=0.0045):
    f = mtof(midi)
    for d, pan in ((-6.0, -0.3), (6.0, 0.3)):
        s = saw(f, dur + 0.12, p=1.15, nh=18, det=d, bright=bright, vib=vib, vibf=5.4, vibd=0.22, phase=d)
        s *= adsr(len(s), 0.03, 0.16)
        add(s, t0, gain * 0.5, pan, wet)
    n = int((dur + 0.1) * SR); t = np.arange(n) / SR
    add(np.sin(2 * np.pi * f * 0.5 * t) * adsr(n, 0.03, 0.15), t0, gain * 0.28, 0.0, wet * 0.3)

def brass(midi, t0, dur, gain=0.3, wet=0.45):
    f = mtof(midi)
    for d, pan in ((-5.0, -0.35), (5.0, 0.35)):
        s = saw(f, dur + 0.2, p=1.12, nh=22, det=d, bright=0.9, phase=d * 0.3)
        s *= adsr(len(s), 0.04, 0.2)
        add(s, t0, gain * 0.5, pan, wet)

def pluck(midi, t0, gain=0.2, decay=0.16, pan=0.0, wet=0.4):
    f = mtof(midi); dur = decay * 5 + 0.12
    n = int(dur * SR); t = np.arange(n) / SR
    ph = 2 * np.pi * f * t
    s = np.sin(ph) + 0.5 * np.sin(2 * ph + 0.4) * np.exp(-t / (decay * 0.55)) + 0.22 * np.sin(3 * ph + 1.1) * np.exp(-t / (decay * 0.32))
    s *= np.exp(-t / decay) * np.minimum(1.0, t / 0.004)
    add(s, t0, gain, pan, wet)

def bell(midi, t0, gain=0.2, decay=1.1, pan=0.0, wet=0.65):
    f = mtof(midi); dur = decay * 4.2 + 0.2
    n = int(dur * SR); t = np.arange(n) / SR
    ph = 2 * np.pi * f * t
    s = np.sin(ph) * np.exp(-t / decay)
    for k, a, dk in ((2.0, 0.45, 0.62), (3.01, 0.22, 0.42), (4.2, 0.12, 0.3), (5.4, 0.07, 0.2)):
        s += a * np.sin(k * ph + k) * np.exp(-t / (decay * dk))
    s *= np.minimum(1.0, t / 0.004)
    add(s, t0, gain, pan, wet)

def bass(midi, t0, dur, gain=0.5, wet=0.04, p=1.9):
    f = mtof(midi)
    n = int((dur + 0.08) * SR); t = np.arange(n) / SR
    ph = 2 * np.pi * f * t
    s = np.sin(ph) + 0.35 * np.tanh(2.0 * np.sin(ph)) + 0.28 * (np.sin(2 * ph) * 0.5 + np.sin(3 * ph) * 0.28 + np.sin(4 * ph) * 0.14)
    e = adsr(n, 0.006, 0.09, 0.85)
    e[:min(n, int(dur * SR))] *= np.exp(-t[:min(n, int(dur * SR))] / 1.6)
    add(s * e, t0, gain, 0.0, wet)

# ------------------------------------------------------------
#  drums / fx
# ------------------------------------------------------------
_ks = [np.random.default_rng(100 + i) for i in range(8)]
def kick(t0, gain=0.8, decay=0.19, f0=112.0, f1=42.0):
    n = int(0.55 * SR); t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t / 0.03)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / decay)
    s = np.tanh(s * 2.3) * 0.85
    s += _ks[0].standard_normal(n) * np.exp(-t / 0.004) * 0.25
    add(s, t0, gain, 0.0, 0.05)

def taiko(t0, gain=0.8, pitch=1.0, wet=0.45):
    n = int(1.1 * SR); t = np.arange(n) / SR
    f = (46 + 78 * np.exp(-t / 0.055)) * pitch
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.36)
    s = np.tanh(s * 1.8)
    nz = band_noise(0.35, 60, 420, 300 + int(t0 * 10) % 50) * np.exp(-np.arange(int(0.35 * SR)) / SR / 0.09)
    add(s, t0, gain, 0.0, wet)
    add(nz, t0, gain * 0.45, 0.0, wet)

def snare(t0, gain=0.45, wet=0.22, seed=0):
    r = _ks[(seed % 7) + 1]
    n = int(0.32 * SR); t = np.arange(n) / SR
    w = r.standard_normal(n)
    hp = np.concatenate([[0.0], np.diff(w)])
    hp = np.concatenate([[0.0], np.diff(hp)]) * -0.5
    s = hp * np.exp(-t / 0.11) * 0.6
    s += np.sin(2 * np.pi * 188 * t) * np.exp(-t / 0.055) * 0.55
    s += np.sin(2 * np.pi * 331 * t) * np.exp(-t / 0.04) * 0.25
    add(s, t0, gain, (r.random() - 0.5) * 0.2, wet)

def hat(t0, gain=0.12, open_=False, pan=0.15):
    r = _ks[int(t0 * 100) % 7 + 1]
    d = 0.22 if open_ else 0.035
    n = int((d * 5) * SR); t = np.arange(n) / SR
    w = r.standard_normal(n)
    hp = np.concatenate([[0.0], np.diff(w)]) * 0.5
    add(hp * np.exp(-t / d), t0, gain, pan if not open_ else -pan, 0.1)

def crash(t0, gain=0.3, decay=0.7, wet=0.4):
    n = int(decay * 4 * SR); t = np.arange(n) / SR
    w = band_noise(decay * 4, 2600, 11000, 900 + int(t0 * 7) % 40, slope=3.0)
    add(w * np.exp(-t / decay), t0, gain, 0.0, wet)

def whoosh(t0, dur=0.55, gain=0.3, pan=0.0, seed=11, lo=220, hi=2400):
    n = int(dur * SR); u = np.arange(n) / n
    s = band_noise(dur, lo, hi, seed, slope=3.0)
    e = (u ** 1.6) * ((1 - u) ** 1.2); e /= (np.max(e) + 1e-9)
    add(s * e, t0, gain, pan, 0.25)

def riser(t0, dur, gain=0.3, seed=21, f0=160.0, f1=900.0):
    n = int(dur * SR); u = np.arange(n) / n; t = np.arange(n) / SR
    s = band_noise(dur, 350, 5200, seed, slope=2.5) * (u ** 2.4)
    f = f0 * (f1 / f0) ** u
    s += 0.35 * np.sin(2 * np.pi * np.cumsum(f) / SR + 2.5 * np.sin(2 * np.pi * 7.0 * t)) * (u ** 2.0)
    add(s * 0.9, t0, gain, 0.0, 0.35)

def impact(t0, gain=0.9, wet=0.6, seed=31):
    n = int(2.8 * SR); t = np.arange(n) / SR
    f = 36 + 62 * np.exp(-t / 0.09)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.75)
    s = np.tanh(s * 1.9)
    nz = band_noise(1.6, 50, 1600, seed, slope=2.0) * np.exp(-t[:int(1.6 * SR)] / 0.22)
    hi = band_noise(0.5, 2200, 9000, seed + 1, slope=2.0) * np.exp(-np.arange(int(0.5 * SR)) / SR / 0.06)
    add(s, t0, gain, 0.0, wet)
    add(nz, t0, gain * 0.55, 0.0, wet)
    add(hi, t0, gain * 0.18, 0.0, wet)

def thunder(t0, dur=3.6, gain=0.5, seed=41, wet=0.5):
    n = int(dur * SR); t = np.arange(n) / SR
    r = np.random.default_rng(seed)
    s = band_noise(dur, 32, 240, seed, slope=2.0)
    # rolling amplitude: main burst + two echoes + crackle
    e = np.exp(-t / 0.55)
    for dt, a in ((0.25, 0.65), (0.75, 0.45), (1.35, 0.3)):
        e += a * np.exp(-np.maximum(t - dt, 0) / 0.4) * (t > dt)
    cr = np.abs(band_noise(dur, 8, 40, seed + 5, slope=1.5))
    cr = cr / (np.max(cr) + 1e-9)
    e *= 0.55 + 0.75 * cr
    e *= np.minimum(1.0, t / 0.02)
    add(s * e, t0, gain, 0.0, wet)
    crack = band_noise(0.35, 500, 4800, seed + 9, slope=2.0) * np.exp(-np.arange(int(0.35 * SR)) / SR / 0.05)
    add(crack, t0, gain * 0.22, 0.0, wet)

def wind(t0, dur, gain=0.2, seed=51, lo=260, hi=1400, lfo=0.13):
    n = int(dur * SR); t = np.arange(n) / SR
    for k, (lo2, hi2, pan) in enumerate(((lo, hi, -0.65), (lo * 1.25, hi * 1.35, 0.65))):
        s = band_noise(dur, lo2, hi2, seed + k * 13, slope=2.5)
        l = 0.55 + 0.45 * np.sin(2 * np.pi * lfo * (1 + 0.31 * k) * t + seed * 0.7 + k * 2.1)
        s *= l * adsr(n, 0.45, 0.6)
        add(s, t0, gain, pan, 0.2)

def rain(t0, dur, gain=0.26, seed=61):
    n = int(dur * SR); t = np.arange(n) / SR
    for k, pan in enumerate((-0.5, 0.5)):
        s = band_noise(dur, 1600 + k * 400, 9500, seed + k * 7, slope=2.2)
        l = 0.72 + 0.28 * np.abs(np.sin(2 * np.pi * (0.9 + 0.4 * k) * t + k))
        s += 0.35 * band_noise(dur, 120, 700, seed + 20 + k, slope=2.0) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.5 * t + k))
        add(s * l * adsr(n, 0.25, 0.45), t0, gain, pan, 0.15)

def sandstorm(t0, dur, gain=0.3, seed=71):
    n = int(dur * SR); t = np.arange(n) / SR
    for k, pan in enumerate((-0.6, 0.6)):
        s = band_noise(dur, 90 + k * 40, 1000, seed + k * 5, slope=2.2)
        l = 0.5 + 0.5 * np.abs(np.sin(2 * np.pi * (0.55 + 0.2 * k) * t + k * 1.3 + 0.7 * np.sin(2 * np.pi * 1.3 * t)))
        s += 0.4 * band_noise(dur, 900, 3200, seed + 30 + k, slope=2.5) * l
        add(s * l * adsr(n, 0.3, 0.5), t0, gain, pan, 0.2)

def chime(t0, notes=(81, 86, 89), gain=0.22, step=0.09, wet=0.7):
    for i, m in enumerate(notes):
        bell(m, t0 + i * step, gain, 0.9, pan=(-0.3 + 0.3 * i), wet=wet)

# ============================================================
#  SCORE
# ============================================================
CH = {
    'Dm': dict(root=38, pad=[50, 57, 62, 65], arp=[62, 65, 69, 74, 77]),
    'Bb': dict(root=34, pad=[46, 53, 58, 62], arp=[58, 62, 65, 70, 74]),
    'F':  dict(root=41, pad=[53, 60, 65, 69], arp=[60, 65, 69, 72, 77]),
    'C':  dict(root=36, pad=[48, 55, 60, 64], arp=[60, 64, 67, 72, 76]),
    'Gm': dict(root=31, pad=[43, 50, 55, 58], arp=[55, 58, 62, 67, 70]),
    'A':  dict(root=33, pad=[45, 52, 57, 61], arp=[57, 61, 64, 69, 73]),
}

MOTIF = [(0, 74, 1.0), (1, 77, 0.5), (1.5, 81, 1.5), (3, 79, 0.5), (3.5, 77, 0.5),
         (4, 74, 1.5), (5.5, 77, 0.5), (6, 74, 1.0), (7, 72, 1.0),
         (8, 77, 1.0), (9, 81, 0.5), (9.5, 77, 0.5), (10, 79, 1.0), (11, 77, 1.0),
         (12, 76, 2.0), (14, 74, 0.5), (14.5, 72, 0.5), (15, 67, 1.0)]

BEAT = 0.6

def play_chords(chords, gain=0.22, bright=0.45, a=0.5, r=0.9, wet=0.5, top=True):
    for (ta, tb, name) in chords:
        c = CH[name]
        for m in c['pad']:
            pad(m, ta, tb - ta + 0.25, gain * 0.55, bright=bright, wet=wet, a=a, r=r)
        if top:
            pad(c['pad'][-1] + 12, ta, tb - ta + 0.25, gain * 0.3, bright=bright + 0.1, wet=wet, a=a * 1.2, r=r, dets=(-10.0, 10.0))

def bass_bar(t0, name, bars=1, gain=0.42, pattern='pulse', start_beat=0, end_beat=4):
    r = CH[name]['root']
    for b in range(start_beat, end_beat):
        tb = t0 + b * BEAT
        if tb + 0.05 < t0 + bars * 4 * BEAT - 0.05:
            pass
    # caller ensures range
    for b in range(start_beat, end_beat):
        tb = t0 + b * BEAT
        if tb >= t0 + bars * 4 * BEAT - 0.02: break
        if pattern == 'pulse':
            bass(r, tb, 0.26, gain, wet=0.03)
            if b % 2 == 1:
                bass(r + 12, tb + BEAT * 0.5, 0.2, gain * 0.55, wet=0.03)
        elif pattern == 'drive':
            bass(r, tb, 0.24, gain, wet=0.03)
            bass(r, tb + BEAT * 0.5, 0.2, gain * 0.72, wet=0.03)
            if b % 2 == 1:
                bass(r + 12, tb + BEAT * 0.75, 0.12, gain * 0.5, wet=0.03)
        elif pattern == 'whole':
            bass(r, tb, BEAT * 0.95, gain * 0.9, wet=0.03)

def drum_groove(t0, bars, level=1.0, style='full', start=0, arp=None, arp_gain=0.13, arp_decay=0.15):
    """t0 = bar start; each bar 2.4 s."""
    for bi in range(bars):
        tb = t0 + bi * BEAT * 4
        for b in range(start, 4):
            tt = tb + b * BEAT
            if style in ('full', 'big'):
                kick(tt, 0.72 * level)
                if b in (1, 3):
                    kick(tt + BEAT * 0.5, 0.5 * level) if style == 'big' else None
            elif style == 'lite':
                if b in (0, 2): kick(tt, 0.66 * level)
            if style != 'none':
                # hats 8ths
                for e in range(2 if style != 'big' else 4):
                    hat(tt + e * BEAT * (0.5 if style != 'big' else 0.25), (0.1 if e % 2 == 0 else 0.06) * level * (1.0 if style != 'big' else 0.85), open_=(style == 'big' and e == 2 and b == 3))
            if style in ('full', 'big') and b in (1, 3):
                snare(tt, 0.42 * level, seed=bi * 4 + b)
        if style == 'big':
            taiko(tb, 0.38 * level, 1.0)
            taiko(tb + BEAT * 2.5, 0.26 * level, 0.9)
        if arp is not None:
            c = CH[arp]
            for e in range(16):
                if bi == 0 and e < 0: continue
                m = c['arp'][(e * 2 + bi) % len(c['arp'])] + (12 if (e % 8) in (3, 6) else 0)
                pluck(m, tb + e * BEAT * 0.25, arp_gain * level * (1.0 if e % 4 == 0 else 0.72), decay=arp_decay, pan=(-0.35 if e % 2 == 0 else 0.35), wet=0.42)

def play_melody(t0, notes, beat=BEAT, gain=0.24, octave=0, wet=0.45, bright=0.66):
    for (b, m, d) in notes:
        lead(m + octave * 12, t0 + b * beat, d * beat * 0.92, gain, wet=wet, bright=bright)

# ------------------------------------------------------------
#  0.00 - 7.90  COLD OPEN TEASE
# ------------------------------------------------------------
log('tease')
CUTS = [1.35, 2.20, 3.00, 3.80, 4.60, 5.40, 6.10, 6.85, 7.90]
# drone
n = int(8.1 * SR); t = np.arange(n) / SR
drone = (np.sin(2 * np.pi * mtof(26) * t) + 0.5 * np.sin(2 * np.pi * mtof(38) * t + 0.5) + 0.25 * np.sin(2 * np.pi * mtof(45) * t)) * np.minimum(1.0, t / 2.5) * np.minimum(1.0, (8.05 - t) / 0.25)
drone *= 0.8 + 0.2 * np.sin(2 * np.pi * 0.5 * t)
add(drone, 0.0, 0.16, 0.0, 0.3)
# pulsing ostinato from 1.35
for k, tb in enumerate(np.arange(1.35, 7.85, 0.3)):
    g = 0.24 + 0.02 * k
    pluck(50 if (k % 4) not in (3,) else 53, tb, g * 0.55, decay=0.13, pan=-0.2, wet=0.3)
    pluck(62, tb, g, decay=0.1, pan=0.2, wet=0.35)
# hits & whooshes on each cut
for i, c in enumerate(CUTS):
    k = i / (len(CUTS) - 1)
    whoosh(c - 0.42, 0.5, 0.26 + 0.2 * k, pan=(-0.4 if i % 2 == 0 else 0.4), seed=500 + i, lo=180, hi=1400 + 2600 * k)
    if i < len(CUTS) - 1:
        taiko(c, 0.3 + 0.45 * k, 1.0 + 0.15 * k)
        impact(c, 0.16 + 0.22 * k, wet=0.4, seed=600 + i)
    else:
        crash(c, 0.34, 0.9)
# rising tension tones (D pedal glide)
n = int(7.9 * SR); t = np.arange(n) / SR
gl = saw(mtof(50), 7.9, p=1.5, nh=14, bright=0.3 + 0.0) * 0.25
# filter-open feel via 3 crossfading layers
for j, br in enumerate((0.2, 0.42, 0.66, 0.85)):
    a = 1.35 + j * 1.45; b = 7.9
    n2 = int((b - a) * SR); tt = np.arange(n2) / SR
    s = saw(mtof(50), b - a, p=1.25, nh=18, bright=br, det=-7.0) + saw(mtof(50), b - a, p=1.25, nh=18, bright=br, det=7.0)
    s *= (tt / (b - a)) ** 1.5 * np.minimum(1.0, (b - a - tt) / 0.15)
    add(s, a, 0.13, -0.3 + 0.2 * j, 0.4)
# snare roll accelerando 6.85 -> 7.9
tt = 6.85; gap = 0.16
i = 0
while tt < 7.88:
    snare(tt, 0.16 + 0.3 * ((tt - 6.85) / 1.05), seed=i, wet=0.3)
    gap = max(0.045, 0.16 * (1 - (tt - 6.85) / 1.05 * 0.72))
    tt += gap; i += 1
riser(6.72, 1.18, 0.42, seed=77, f0=150, f1=980)

# ------------------------------------------------------------
#  7.90 - 14.90  TITLE CARD
# ------------------------------------------------------------
log('title')
impact(7.90, 1.0, wet=0.7, seed=81)
crash(7.90, 0.3, 1.3)
taiko(7.90, 0.8, 0.85, wet=0.6)
play_chords([(7.9, 10.3, 'Dm'), (10.3, 12.7, 'Bb'), (12.7, 15.0, 'F')], gain=0.34, bright=0.42, a=0.9, r=1.2, wet=0.6)
# sub swells
for tb, m in ((7.9, 26), (10.3, 22), (12.7, 29)):
    n = int(2.6 * SR); t = np.arange(n) / SR
    add(np.sin(2 * np.pi * mtof(m) * t) * adsr(n, 0.5, 1.0), tb, 0.22, 0.0, 0.2)
# title bells
for tb, m, g in ((8.55, 74, 0.2), (9.1, 69, 0.15), (9.65, 77, 0.19), (10.35, 74, 0.2), (10.9, 77, 0.16),
                 (11.45, 81, 0.19), (12.15, 79, 0.17), (12.75, 77, 0.2), (13.3, 72, 0.15), (13.85, 76, 0.18)):
    bell(m, tb, g, decay=1.25, pan=(-0.25 if int(tb * 10) % 2 else 0.25), wet=0.7)
# soft high string shimmer
for m in (81, 86, 89):
    pad(m, 12.6, 2.5, 0.075, bright=0.5, wet=0.7, a=0.9, r=0.8, dets=(-11.0, 11.0))
# build into chapter 1
whoosh(14.25, 0.72, 0.34, 0.0, seed=88, lo=200, hi=2600)
riser(14.15, 0.78, 0.3, seed=89, f0=160, f1=760)
tt = 14.15; gap = 0.085; i = 0
while tt < 14.86:
    snare(tt, 0.12 + 0.2 * ((tt - 14.15) / 0.72), seed=40 + i, wet=0.3)
    tt += gap; i += 1

# ------------------------------------------------------------
#  14.90 - 28.90  CHAPTER 01 — THE DEPARTURE
# ------------------------------------------------------------
log('ch1')
CH1 = [(14.9, 17.3, 'Dm'), (17.3, 19.7, 'Bb'), (19.7, 22.1, 'F'), (22.1, 24.5, 'C'), (24.5, 26.9, 'Dm'), (26.9, 29.3, 'Bb')]
impact(14.90, 0.78, wet=0.5, seed=91)
crash(14.90, 0.22, 0.8)
play_chords(CH1, gain=0.26, bright=0.42, a=0.25, r=0.5, wet=0.45)
# bar grid anchored 14.9
for bi in range(6):
    tb = 14.9 + bi * 2.4
    name = CH1[bi][2]
    if bi == 0:
        bass_bar(tb, name, pattern='whole', gain=0.34, start_beat=0, end_beat=4)
        drum_groove(tb, 1, level=0.75, style='lite')
    elif bi == 1:
        bass_bar(tb, name, pattern='pulse', gain=0.4)
        drum_groove(tb, 1, level=0.8, style='lite')
        for e in range(8):
            hat(tb + e * 0.3, 0.07 if e % 2 else 0.1)
    elif bi == 2:
        bass_bar(tb, name, pattern='pulse', gain=0.44)
        drum_groove(tb, 1, level=0.86, style='full', arp=name, arp_gain=0.085)
    elif bi == 3:
        bass_bar(tb, name, pattern='drive', gain=0.44)
        drum_groove(tb, 1, level=0.9, style='full', arp=name, arp_gain=0.095)
        play_melody(tb, [x for x in MOTIF if x[0] < 4], gain=0.17, bright=0.6)
    elif bi == 4:
        bass_bar(tb, name, pattern='drive', gain=0.46)
        drum_groove(tb, 1, level=0.94, style='full', arp=name, arp_gain=0.1)
        play_melody(tb, [x for x in MOTIF if 4 <= x[0] < 8], gain=0.2, bright=0.64)
    else:
        bass_bar(tb, name, pattern='pulse', gain=0.4, start_beat=0, end_beat=3)
        drum_groove(tb, 1, level=0.8, style='lite', arp=name, arp_gain=0.085)
# cut accents
for c, g in ((19.30, 0.42), (23.20, 0.34), (26.50, 0.5)):
    whoosh(c - 0.4, 0.48, 0.22, pan=0.25 if c > 23 else -0.25, seed=int(c * 10), lo=240, hi=2600)
    impact(c, g, wet=0.45, seed=int(c * 3) + 5)

# ------------------------------------------------------------
#  28.90 - 54.30  CHAPTER 02 — LANDFORMS
# ------------------------------------------------------------
log('ch2')
impact(28.90, 0.86, wet=0.55, seed=101)
crash(28.90, 0.26, 1.0)
CH2 = [(28.9, 31.3, 'Dm'), (31.3, 33.7, 'Bb'), (33.7, 36.1, 'F'), (36.1, 38.5, 'C'),
       (38.5, 40.9, 'Dm'), (40.9, 43.3, 'Bb'), (43.3, 45.7, 'F'), (45.7, 48.1, 'C'),
       (48.1, 50.5, 'Dm'), (50.5, 52.9, 'Bb'), (52.9, 54.4, 'F')]
play_chords(CH2, gain=0.3, bright=0.5, a=0.2, r=0.45, wet=0.5)
for bi, (ta, tb2, name) in enumerate(CH2):
    dur = tb2 - ta
    # bass: bars aligned to the 2.4 s grid but force re-root at chord change
    if ta < 38.5 or ta >= 48.1:
        bass_bar(ta, name, bars=1, pattern='drive', gain=0.46, start_beat=0, end_beat=4)
    else:
        bass_bar(ta, name, bars=1, pattern='drive', gain=0.46, start_beat=0, end_beat=4)
# drums on 2.4 grid from 28.9
for bi in range(10):
    tb = 28.9 + bi * 2.4
    if tb >= 54.0: break
    name = 'Dm'
    for (ta, tb2, nm) in CH2:
        if ta <= tb < tb2: name = nm
    lvl = 0.92 if bi < 8 else 0.96
    drum_groove(tb, 1, level=lvl, style='full', arp=name, arp_gain=0.1, arp_decay=0.14)
# melody: reps at 28.9, 38.5, 48.1
for rep, tstart in enumerate((28.9, 38.5, 48.1)):
    notes = MOTIF if rep < 2 else [x for x in MOTIF if x[0] < 10]
    play_melody(tstart, notes, gain=0.235, bright=0.66)
    # octave shimmer in reps 2/3
    if rep >= 1:
        play_melody(tstart, notes, gain=0.09, octave=1, bright=0.72, wet=0.6)
# counter melody (high sustained line) 44.5 - 54.3 (snow + mirror)
for (ta, tb, m, g) in ((44.5, 47.0, 81, 0.14), (46.9, 49.4, 84, 0.14), (49.4, 52.0, 86, 0.13), (51.9, 54.3, 81, 0.15)):
    lead(m, ta, tb - ta, g, wet=0.6, bright=0.55, vib=0.005)
# cut accents & fills
for c, g in ((34.10, 0.4), (39.10, 0.46), (44.50, 0.5), (49.50, 0.46)):
    whoosh(c - 0.42, 0.5, 0.24, pan=0.3 if int(c * 10) % 2 else -0.3, seed=int(c * 11), lo=240, hi=3200)
    impact(c, g, wet=0.45, seed=int(c * 4) + 3)
    crash(c, 0.16, 0.7)

# ------------------------------------------------------------
#  54.30 - 71.30  CHAPTER 03a — WEATHER
# ------------------------------------------------------------
log('ch3a')
impact(54.30, 0.85, wet=0.55, seed=111)
crash(54.30, 0.24, 0.9)
CH3A = [(54.3, 56.7, 'Dm'), (56.7, 59.1, 'Dm'), (59.1, 61.5, 'Bb'), (61.5, 63.9, 'Gm'), (63.9, 66.3, 'Bb'), (66.3, 68.7, 'A'), (68.7, 71.4, 'Dm')]
play_chords(CH3A, gain=0.32, bright=0.44, a=0.2, r=0.5, wet=0.55)
for i, (ta, tb, name) in enumerate(CH3A):
    lvl = 0.9 + 0.03 * i
    drum_groove(ta, 1, level=lvl, style='big', arp=name, arp_gain=0.105, arp_decay=0.13)
    # 2-bar style: only 4 beats per chord -> bass 4 beats
    bass_bar(ta, name, bars=1, pattern='drive', gain=0.48, start_beat=0, end_beat=4)
    # ominous low brass/pad stabs
    brass(CH[name]['root'] + 24, ta, 0.5, 0.2, wet=0.5)
    brass(CH[name]['pad'][1] + 12, ta, 0.5, 0.13, wet=0.5)
# dark arpeggio high 16ths
for i in range(28):
    tb = 54.3 + i * 0.3
    if tb > 71.2: break
    nm = 'Dm'
    for (ta, tb2, nm2) in CH3A:
        if ta <= tb < tb2: nm = nm2
    m = CH[nm]['arp'][(i * 3) % len(CH[nm]['arp'])] + 12
    pluck(m, tb, 0.085 if i % 4 else 0.11, decay=0.11, pan=(-0.5 if i % 2 else 0.5), wet=0.5)
# cut accents
for c, g in ((58.60, 0.4), (61.50, 0.42), (65.00, 0.42), (68.30, 0.45)):
    whoosh(c - 0.38, 0.46, 0.24, pan=-0.25 if int(c * 10) % 2 else 0.25, seed=int(c * 13), lo=220, hi=2800)
    impact(c, g, wet=0.45, seed=int(c * 6) + 1)
# --- weather sound design
rain(54.30, 4.35, 0.115, seed=201)
rain(58.60, 2.95, 0.115, seed=211)
thunder(57.35, 3.4, 0.34, seed=221)     # flash at wx-rain1 t=3.3 -> 57.60
thunder(59.62, 3.2, 0.28, seed=231)     # flash at wx-rain2 t=1.15 -> 59.75
sandstorm(61.50, 3.55, 0.16, seed=241)
wind(65.00, 3.35, 0.16, seed=251, lo=280, hi=1900, lfo=0.5)
sandstorm(65.00, 3.3, 0.085, seed=255)  # snow hiss layer
wind(68.30, 3.05, 0.1, seed=261, lo=180, hi=700, lfo=0.11)
# snare roll + riser into sunset
riser(69.8, 1.5, 0.22, seed=271, f0=140, f1=680)

# ------------------------------------------------------------
#  71.30 - 80.50  CHAPTER 03b — GOLDEN HOUR & NIGHT
# ------------------------------------------------------------
log('ch3b')
impact(71.30, 0.7, wet=0.65, seed=121)
CH3B = [(71.3, 73.7, 'F'), (73.7, 76.1, 'C'), (76.1, 78.4, 'Dm'), (78.4, 80.7, 'Bb')]
play_chords(CH3B, gain=0.34, bright=0.42, a=0.7, r=1.1, wet=0.65)
for (ta, tb, name) in CH3B:
    bass(CH[name]['root'], ta, tb - ta - 0.15, 0.36, wet=0.05)
    bass(CH[name]['root'] + 12, ta + 0.02, tb - ta - 0.15, 0.14, wet=0.05)
# warm lead line (sunset) then sparse bells (night)
for (tb, m, d, g) in ((71.75, 69, 1.0, 0.19), (72.35, 72, 0.5, 0.17), (72.65, 77, 1.6, 0.2), (73.85, 76, 1.0, 0.19),
                      (74.45, 72, 0.5, 0.16), (74.75, 69, 1.5, 0.18), (76.2, 74, 1.6, 0.2), (77.0, 72, 0.8, 0.17), (77.6, 69, 1.3, 0.18), (78.6, 70, 1.6, 0.17)):
    lead(m, tb, d, g, wet=0.6, bright=0.52, vib=0.006)
# night bells & sparkles
for k in range(10):
    tb = 75.95 + k * 0.42
    m = [86, 81, 89, 84, 93, 88, 86, 81, 93, 90][k]
    bell(m, tb, 0.09 + 0.03 * (k % 3 == 0), decay=1.6, pan=(-0.5 if k % 2 else 0.5), wet=0.8)
# soft heartbeat sub pulse in night
for k in range(6):
    tb = 76.1 + k * 0.6
    kick(tb, 0.32, decay=0.3, f0=70, f1=36)
# airy wind / night ambience
wind(71.3, 4.6, 0.075, seed=281, lo=220, hi=900, lfo=0.09)
wind(75.9, 4.7, 0.055, seed=291, lo=160, hi=640, lfo=0.07)
# chime at quote (75.9 + ~0.9)
chime(76.85, (88, 93, 96), 0.035, 0.12)

# ------------------------------------------------------------
#  80.50 - 93.10  CHAPTER 04 — EXPLORATION
# ------------------------------------------------------------
log('ch4')
impact(80.50, 0.6, wet=0.5, seed=131)
CH4 = [(80.5, 82.9, 'Dm'), (82.9, 85.3, 'Bb'), (85.3, 87.7, 'F'), (87.7, 90.1, 'C'), (90.1, 92.5, 'Gm'), (92.5, 93.3, 'Dm')]
play_chords(CH4, gain=0.28, bright=0.46, a=0.25, r=0.45, wet=0.5)
for i, (ta, tb, name) in enumerate(CH4):
    lv = 0.82 + 0.03 * i
    style = 'lite' if i == 0 else ('full' if i < 4 else 'big')
    drum_groove(ta, 1, level=lv, style=style, arp=name, arp_gain=0.1, arp_decay=0.12)
    bass_bar(ta, name, bars=1, pattern='pulse' if i < 2 else 'drive', gain=0.44, start_beat=0, end_beat=4)
# techy pluck motif (exploration signature)
tech = [(0, 0, 74), (0, 2, 77), (0, 3, 76), (0, 4, 72), (0, 6, 74), (0, 7, 72),
        (1, 0, 70), (1, 2, 74), (1, 3, 77), (1, 4, 74), (1, 6, 72), (1, 7, 70),
        (2, 0, 72), (2, 2, 77), (2, 3, 81), (2, 4, 79), (2, 6, 77), (2, 7, 72),
        (3, 0, 76), (3, 2, 79), (3, 3, 76), (3, 4, 72), (3, 6, 74), (3, 7, 79)]
for rep in range(2):
    base = 80.5 + rep * 4.8
    if base > 92.0: break
    for (bar, e8, m) in tech:
        tt = base + bar * 2.4 + e8 * 0.3
        if tt < 92.3:
            pluck(m + 12, tt, 0.11, decay=0.09, pan=(-0.45 if (e8 % 4) < 2 else 0.45), wet=0.5)
# discovery chime at ex-scan (~ t=2.25 -> 82.75)
chime(82.75, (81, 88, 93, 98), 0.1, 0.08, wet=0.75)
bell(86.0, 90, 0.05, 1.3, wet=0.8)
# build-up 90.1 -> 93.1
riser(91.1, 2.02, 0.4, seed=301, f0=150, f1=1050)
tt = 90.7; i = 0
while tt < 93.04:
    u = (tt - 90.7) / 2.35
    snare(tt, 0.1 + 0.34 * u * u, seed=60 + i, wet=0.3)
    tt += max(0.05, 0.2 * (1 - 0.75 * u)); i += 1
for k in range(8):
    tt = 92.0 + k * 0.13
    taiko(tt, 0.16 + 0.05 * k, 0.9 + 0.02 * k)
whoosh(92.62, 0.5, 0.34, 0.0, seed=311, lo=240, hi=3600)

# ------------------------------------------------------------
#  93.10 - 100.85  FINALE MONTAGE
# ------------------------------------------------------------
log('finale')
impact(93.10, 1.0, wet=0.6, seed=141)
crash(93.10, 0.34, 1.1)
CHF = [(93.10, 94.30, 'Dm'), (94.30, 95.50, 'Bb'), (95.50, 96.70, 'F'), (96.70, 97.90, 'C'),
       (97.90, 99.10, 'Dm'), (99.10, 100.30, 'Bb'), (100.30, 100.85, 'C')]
for (ta, tb, name) in CHF:
    dur = tb - ta
    for m in CH[name]['pad']:
        brass(m + 12, ta, dur * 0.92, 0.2, wet=0.45)
    bass(CH[name]['root'], ta, dur * 0.86, 0.5, wet=0.04)
    bass(CH[name]['root'] + 12, ta, dur * 0.86, 0.2, wet=0.04)
    # 8th-note pulsing root inside chord
    for e in range(int(dur / 0.15)):
        if e % 2 == 1:
            bass(CH[name]['root'] + 12, ta + e * 0.15, 0.1, 0.26, wet=0.03)
FIN_CUTS = [93.95, 94.80, 95.65, 96.40, 97.35, 98.15, 99.00, 99.95, 100.85]
for i, c in enumerate(FIN_CUTS):
    is_last = (i == len(FIN_CUTS) - 1)
    g = 0.82 + 0.02 * i
    taiko(c, 0.78 if not is_last else 0.95, 0.95 + 0.02 * i, wet=0.5)
    impact(c, 0.62 if not is_last else 1.0, wet=0.55, seed=700 + i)
    crash(c, 0.24 if not is_last else 0.36, 0.8)
    kick(c, 0.8)
    # snare roll into each cut
    if i > 0:
        prev = FIN_CUTS[i - 1]
        tt = c - 0.3; k = 0
        while tt < c - 0.03:
            snare(tt, 0.22 + 0.12 * k / 3, seed=80 + i * 5 + k, wet=0.3)
            tt += 0.075; k += 1
    whoosh(c - 0.32, 0.36, 0.3, pan=(-0.3 if i % 2 else 0.3), seed=720 + i, lo=260, hi=4200)
# driving 16th hats + toms through montage
for k in range(int((100.85 - 93.1) / 0.15)):
    tt = 93.1 + k * 0.15
    hat(tt, 0.075 if k % 2 else 0.1, pan=0.2)
    if k % 8 == 4:
        taiko(tt, 0.3, 1.25, wet=0.4); taiko(tt + 0.075, 0.22, 1.1, wet=0.4)
# motif in octaves on brass/lead for the finale (truncated to 12 beats -> 7.2s)
for (b, m, d) in MOTIF:
    if b * BEAT < (100.6 - 93.1):
        tt = 93.1 + b * BEAT
        brass(m, tt, min(d * BEAT * 0.9, 100.75 - tt), 0.2, wet=0.5)
        lead(m + 12, tt, min(d * BEAT * 0.9, 100.75 - tt), 0.13, wet=0.55, bright=0.7)
# big riser + roll into the end card
riser(98.9, 1.93, 0.36, seed=331, f0=170, f1=1150)
tt = 99.95; k = 0
while tt < 100.83:
    snare(tt, 0.3 + 0.02 * k, seed=90 + k, wet=0.35)
    tt += 0.055; k += 1

# ------------------------------------------------------------
#  100.85 - 108  END CARD
# ------------------------------------------------------------
log('end')
impact(100.85, 1.0, wet=0.75, seed=151)
crash(100.85, 0.4, 1.5)
taiko(100.85, 0.9, 0.8, wet=0.6)
CHE = [(100.85, 103.9, 'F'), (103.9, 105.7, 'Bb'), (105.7, 108.0, 'F')]
play_chords(CHE, gain=0.34, bright=0.5, a=0.25, r=1.8, wet=0.7)
for (ta, tb, name) in CHE[:2]:
    bass(CH[name]['root'], ta, tb - ta - 0.3, 0.4, wet=0.05)
# reprise of the motif: first half, then the cadence
END_MEL = [(0, 77, 1.0), (1, 81, 0.5), (1.5, 84, 1.5), (3, 83, 0.5), (3.5, 81, 0.5),
           (4, 79, 1.5), (5.5, 81, 0.5), (6, 84, 1.0), (7, 81, 0.5), (7.5, 84, 1.5), (9, 89, 2.6)]
for (b, m, d) in END_MEL:
    tt = 101.35 + b * BEAT
    if tt > 106.6: break
    dd = min(d * BEAT * 0.95, 107.3 - tt)
    lead(m, tt, dd, 0.2, wet=0.65, bright=0.58, vib=0.005)
    bell(m + 12, tt, 0.07, decay=1.6, pan=(-0.3 if int(b * 2) % 2 else 0.3), wet=0.8)
# gentle arpeggio under the end card
for k in range(30):
    tt = 101.05 + k * 0.19
    if tt > 106.6: break
    m = [65, 69, 72, 77, 72, 69, 70, 74, 77, 82, 77, 74][k % 12]
    pluck(m, tt, 0.075 * (1 - 0.5 * max(0, (tt - 104.5) / 2.5)), decay=0.22, pan=(-0.4 if k % 2 else 0.4), wet=0.55)
for k in range(4):
    tt = 101.3 + k * 1.2
    kick(tt, 0.4, decay=0.32, f0=80, f1=38)
    taiko(tt, 0.2, 0.85, wet=0.6)
# final low F note & fade tail
n = int(5.5 * SR); t = np.arange(n) / SR
low = (np.sin(2 * np.pi * mtof(29) * t) + 0.4 * np.sin(2 * np.pi * mtof(41) * t)) * adsr(n, 0.05, 3.2)
add(low, 102.0, 0.22, 0.0, 0.3)
# night ambience tail
wind(101.0, 7.0, 0.05, seed=341, lo=180, hi=700, lfo=0.07)

log('synth done in %.1fs, rendering reverb...' % (time.time() - T0))

# ============================================================
#  REVERB + MASTER
# ============================================================
def make_ir(length=3.0, decay=1.05, seed=1, lp=5200.0, pre=0.022):
    n = int(length * SR); t = np.arange(n) / SR
    r = np.random.default_rng(seed)
    ir = r.standard_normal(n) * np.exp(-t / decay)
    X = np.fft.rfft(ir); f = np.fft.rfftfreq(n, 1.0 / SR)
    X *= 1.0 / np.sqrt(1.0 + (f / lp) ** 4)
    X[f < 90] *= (f[f < 90] / 90.0) ** 1.5
    ir = np.fft.irfft(X, n)
    np_ = int(pre * SR)
    ir = np.concatenate([np.zeros(np_), ir])[:n]
    ir[:np_] = 0.0
    ir /= np.sqrt(np.sum(ir ** 2))
    return ir

def conv(x, ir):
    n = len(x) + len(ir) - 1
    nfft = 1 << int(np.ceil(np.log2(n)))
    y = np.fft.irfft(np.fft.rfft(x, nfft) * np.fft.rfft(ir, nfft), nfft)
    return y[:len(x)]

irL = make_ir(seed=7, lp=4800.0, decay=1.0)
irR = make_ir(seed=8, lp=5200.0, decay=1.0)
rvL = conv(wetL, irL); rvR = conv(wetR, irR)
mixL = dryL + 0.72 * rvL
mixR = dryR + 0.72 * rvR
log('reverb done %.1fs' % (time.time() - T0))

# highpass 26 Hz & gentle air shelf via FFT
def hp(x, fc=26.0):
    n = len(x)
    X = np.fft.rfft(x); f = np.fft.rfftfreq(n, 1.0 / SR)
    X *= 1.0 / np.sqrt(1.0 + (fc / np.maximum(f, 1e-3)) ** 4)
    return np.fft.irfft(X, n)
mixL = hp(mixL); mixR = hp(mixR)

# master envelope: intro fade & final fade
t = np.arange(N) / SR
mst = np.ones(N)
mst *= np.clip(t / 0.03, 0, 1)
mst *= np.clip((107.55 - t) / 2.2, 0, 1) ** 1.6
mixL *= mst; mixR *= mst

# soft-knee glue: normalize to peak 0.9 with tanh drive
peak = max(np.max(np.abs(mixL)), np.max(np.abs(mixR))) + 1e-9
g = 0.92 / peak
d = 1.35
mixL = np.tanh(mixL * g * d) / np.tanh(d)
mixR = np.tanh(mixR * g * d) / np.tanh(d)
peak2 = max(np.max(np.abs(mixL)), np.max(np.abs(mixR))) + 1e-9
mixL *= 0.965 / peak2; mixR *= 0.965 / peak2
log('peak before %.3f  after %.3f  rms L %.4f R %.4f' % (peak, peak2, np.sqrt(np.mean(mixL ** 2)), np.sqrt(np.mean(mixR ** 2))))

out = sys.argv[1] if len(sys.argv) > 1 else 'music.wav'
data = np.empty(2 * N, dtype=np.int16)
data[0::2] = np.clip(mixL * 32767.0, -32768, 32767).astype(np.int16)
data[1::2] = np.clip(mixR * 32767.0, -32768, 32767).astype(np.int16)
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(data.tobytes())
log('wrote', out, 'dur', DUR, 's  in %.1fs' % (time.time() - T0))
