# ============================================================
#  music_bili.py — original soundtrack for the Bilibili cut of NO MAN'S LAND
#  100% synthesized with numpy (no samples).  D minor -> F major, 125 BPM, 79 beats = 37.92 s.
#  usage: python tools/film/music_bili.py out.wav
# ============================================================
import sys, wave, time, math
import numpy as np

SR = 48000
BEAT = 0.48            # 125 BPM
TOTAL_BEATS = 79
DUR = 38.0
N = int(DUR * SR)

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

def reverse_swell(t0, dur, gain=0.25, seed=81, lo=300, hi=5200):
    # reversed-noise style swell that rises into t0+dur
    n = int(dur * SR); u = np.arange(n) / n
    s = band_noise(dur, lo, hi, seed, slope=2.4) * (u ** 2.6)
    add(s, t0, gain, 0.0, 0.5)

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
    s = band_noise(dur, 32, 240, seed, slope=2.0)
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
#  HARMONY / HELPERS
# ============================================================
CH = {
    'Dm': dict(root=38, pad=[50, 57, 62, 65], arp=[62, 65, 69, 74, 77]),
    'Bb': dict(root=34, pad=[46, 53, 58, 62], arp=[58, 62, 65, 70, 74]),
    'F':  dict(root=41, pad=[53, 60, 65, 69], arp=[60, 65, 69, 72, 77]),
    'C':  dict(root=36, pad=[48, 55, 60, 64], arp=[60, 64, 67, 72, 76]),
    'Gm': dict(root=31, pad=[43, 50, 55, 58], arp=[55, 58, 62, 67, 70]),
    'A':  dict(root=33, pad=[45, 52, 57, 61], arp=[57, 61, 64, 69, 73]),
}
def bt(b): return b * BEAT

def span_chords(spans, gain=0.26, bright=0.48, a=0.35, r=0.7, wet=0.55, top=True):
    for (ba, bb, name) in spans:
        ta, tb = bt(ba), bt(bb)
        c = CH[name]
        dur = tb - ta + 0.2
        for m in c['pad']:
            pad(m, ta, dur, gain * 0.55, bright=bright, wet=wet, a=a, r=r)
        if top:
            pad(c['pad'][-1] + 12, ta, dur, gain * 0.28, bright=bright + 0.1, wet=wet, a=a * 1.2, r=r, dets=(-10.0, 10.0))

def span_bass(ba, bb, name, pattern='drive', gain=0.42):
    r = CH[name]['root']
    b = ba
    while b < bb - 1e-6:
        tb = bt(b)
        if pattern == 'pulse':
            bass(r, tb, 0.22, gain, wet=0.03)
            if int(round(b)) % 2 == 1:
                bass(r + 12, tb + BEAT * 0.5, 0.16, gain * 0.5, wet=0.03)
        elif pattern == 'drive':
            bass(r, tb, 0.22, gain, wet=0.03)
            bass(r, tb + BEAT * 0.5, 0.17, gain * 0.70, wet=0.03)
            if int(round(b)) % 2 == 1:
                bass(r + 12, tb + BEAT * 0.75, 0.10, gain * 0.5, wet=0.03)
        elif pattern == 'whole':
            bass(r, tb, BEAT * 0.95, gain * 0.85, wet=0.03)
        b += 1

def groove(ba, bb, level=1.0, style='full', arp=None, arp_gain=0.115, kick_pat='four'):
    b0 = ba
    b = ba
    while b < bb - 1e-6:
        tb = bt(b)
        rel = b - b0
        ri = int(round(rel))
        # kick
        if kick_pat == 'four':
            kick(tb, 0.72 * level)
        elif kick_pat == 'half':
            if ri % 2 == 0: kick(tb, 0.64 * level)
        # snare on backbeats
        if style in ('full', 'big') and ri % 2 == 1:
            snare(tb, 0.40 * level, seed=int(b * 4) + 3)
        # hats
        if style in ('full', 'big', 'lite'):
            step = 0.25 if style == 'big' else 0.5
            n = int(round(1 / step))
            for e in range(n):
                g = (0.10 if e % 2 == 0 else 0.058) * level
                if style == 'lite': g *= 0.75
                hat(tb + e * BEAT * step, g, open_=(style == 'big' and e == n - 1 and ri % 4 == 3))
        # taiko accents
        if style == 'big':
            if ri % 4 == 0: taiko(tb, 0.34 * level, 1.0)
            if ri % 2 == 1: taiko(tb + BEAT * 0.5, 0.18 * level, 0.9)
        # 16th arp
        if arp is not None:
            c = CH[arp]
            for e in range(4):
                idx = (int(round(b * 4)) + e)
                m = c['arp'][idx % len(c['arp'])] + (12 if idx % 8 in (3, 6) else 0)
                pluck(m, tb + e * BEAT * 0.25, arp_gain * level * (1.0 if e == 0 else 0.7), decay=0.14, pan=(-0.35 if e % 2 == 0 else 0.35), wet=0.42)
        b += 1

def melody(t0b, notes, gain=0.24, bright=0.66, octave=0, wet=0.48, brass_gain=0.0, bell_gain=0.0):
    for (b, m, d) in notes:
        tt = bt(t0b + b)
        dd = d * BEAT * 0.94
        lead(m + octave * 12, tt, dd, gain, wet=wet, bright=bright)
        if brass_gain > 0 and d >= 1.0:
            brass(m + octave * 12, tt, min(dd, 1.1), brass_gain, wet=0.5)
        if bell_gain > 0:
            bell(m + octave * 12 + 12, tt, bell_gain, decay=1.0, pan=(-0.25 if int(b * 2) % 2 else 0.25), wet=0.75)

# ============================================================
#  SCORE  (absolute beat numbers; beat = 0.48 s)
#  cuts: 6 title | 11 rain | 15 canyon | 20 steppe | 25 HUD | 30 night | 34 sand
#        38 snowstorm | 42 scan | 48 crate | 52 map | 57 POV | 61 gobi | 65 front | 70 end
# ============================================================
log('score: intro')
# ---------------- 0 – 6  HOOK (lake dusk) ----------------
impact(0.0, 0.5, wet=0.7, seed=11)
# airy wash
n0 = int(3.4 * SR); t0_ = np.arange(n0) / SR
washL = band_noise(3.4, 240, 2600, 501, slope=2.2) * np.sin(np.pi * np.clip(t0_ / 3.2, 0, 1)) ** 1.5
add(washL, 0.0, 0.10, -0.3, 0.5)
add(band_noise(3.4, 400, 3600, 502, slope=2.2) * np.sin(np.pi * np.clip(t0_ / 3.2, 0, 1)) ** 1.5, 0.0, 0.085, 0.35, 0.5)
# pad Dm + bass
span_chords([(0, 6, 'Dm')], gain=0.34, bright=0.40, a=0.45, r=0.45, wet=0.6)
span_bass(0, 6, 'Dm', 'whole', gain=0.34)
# sparse bells
bell(74, bt(0.75), 0.12, decay=1.4, pan=-0.25, wet=0.8)
bell(81, bt(2.6), 0.10, decay=1.5, pan=0.3, wet=0.8)
# arp grows over 6 beats (16ths, Dm)
c = CH['Dm']
for k in range(24):
    tb_ = bt(1.0 + k * 0.25)
    if tb_ > bt(6) - 0.02: break
    g = 0.055 + 0.055 * (k / 24.0)
    m = c['arp'][k % len(c['arp'])]
    pluck(m, tb_, g, decay=0.14, pan=(-0.3 if k % 2 == 0 else 0.3), wet=0.45)
# soft pulse kicks
for b in (2, 3, 4, 5):
    kick(bt(b), 0.46, decay=0.22, f0=96, f1=40)
for k in range(8):
    hat(bt(3.5) + k * BEAT * 0.25, 0.035 + k * 0.004, open_=False)
# build: riser + roll into title
riser(bt(4.4), bt(1.6), 0.30, seed=21, f0=170, f1=1150)
reverse_swell(bt(4.6), bt(1.4), 0.20, seed=82)
k = 0
tt = bt(5.0)
while tt < bt(6) - 0.02:
    snare(tt, 0.2 + 0.03 * k, seed=40 + k, wet=0.3)
    tt += BEAT * 0.25; k += 1

log('score: title 6-11')
# ---------------- 6 – 11  TITLE (Dm) ----------------
impact(bt(6), 0.95, wet=0.75, seed=101)
crash(bt(6), 0.42, 1.3)
taiko(bt(6), 0.85, 0.85, wet=0.6)
span_chords([(6, 11, 'Dm')], gain=0.36, bright=0.52, a=0.12, r=0.5, wet=0.55)
span_bass(6, 11, 'Dm', 'drive', gain=0.44)
groove(6, 11, 1.0, 'big', arp='Dm', arp_gain=0.12)
# theme phrase A
melody(6, [(0, 74, 1), (1, 77, 0.5), (1.5, 81, 1.5), (3, 79, 0.5), (3.5, 77, 1.2)], gain=0.27, bright=0.68, brass_gain=0.20, bell_gain=0.07)

log('score: 11-30')
# ---------------- 11 – 15  RAIN (Bb) ----------------
impact(bt(11), 0.55, wet=0.6, seed=102)
crash(bt(11), 0.2, 0.8)
span_chords([(11, 15, 'Bb')], gain=0.30, bright=0.48, a=0.15, r=0.45, wet=0.55)
span_bass(11, 15, 'Bb', 'drive', gain=0.42)
groove(11, 15, 0.94, 'full', arp='Bb', arp_gain=0.11)
rain(bt(11) - 0.05, bt(4) + 0.15, 0.17, seed=61)
thunder(bt(11) + 0.62, 2.2, 0.42, seed=41, wet=0.55)
brass(70, bt(11), 0.5, 0.22, wet=0.5); brass(74, bt(11) + BEAT * 1.5, 0.8, 0.2, wet=0.5)

# ---------------- 15 – 20  CANYON (F) ----------------
impact(bt(15), 0.6, wet=0.55, seed=103)
crash(bt(15), 0.24, 0.9)
span_chords([(15, 20, 'F')], gain=0.32, bright=0.50, a=0.12, r=0.45, wet=0.55)
span_bass(15, 20, 'F', 'drive', gain=0.44)
groove(15, 20, 1.0, 'full', arp='F', arp_gain=0.115)
melody(15, [(0, 69, 0.5), (0.5, 72, 0.5), (1, 77, 1.0), (2.5, 81, 0.5), (3, 79, 1.0), (4, 77, 0.8)], gain=0.21, bright=0.64, bell_gain=0.05)

# ---------------- 20 – 25  STEPPE (C) ----------------
crash(bt(20), 0.22, 0.9)
span_chords([(20, 25, 'C')], gain=0.32, bright=0.52, a=0.12, r=0.45, wet=0.55)
span_bass(20, 25, 'C', 'drive', gain=0.44)
groove(20, 25, 1.0, 'big', arp='C', arp_gain=0.12)
brass(72, bt(20), 0.9, 0.24); brass(76, bt(21), 0.45, 0.2); brass(79, bt(21.5), 1.1, 0.22)

# ---------------- 25 – 30  HUD (Dm) ----------------
impact(bt(25), 0.5, wet=0.5, seed=104)
crash(bt(25), 0.2, 0.9)
span_chords([(25, 30, 'Dm')], gain=0.31, bright=0.5, a=0.12, r=0.45, wet=0.55)
span_bass(25, 30, 'Dm', 'drive', gain=0.44)
groove(25, 30, 1.0, 'full', arp='Dm', arp_gain=0.115)
melody(25, [(0, 74, 0.5), (0.5, 77, 0.5), (1, 81, 1.0), (2, 79, 0.5), (2.5, 77, 0.5), (3, 74, 1.0), (4, 77, 0.5), (4.5, 74, 0.5)], gain=0.22, bright=0.66, bell_gain=0.055)

# ---------------- 30 – 34  NIGHT (Bb) slow ----------------
span_chords([(30, 34, 'Bb')], gain=0.34, bright=0.46, a=0.3, r=0.6, wet=0.65)
span_bass(30, 34, 'Bb', 'whole', gain=0.36)
groove(30, 34, 0.85, 'lite', arp='Bb', arp_gain=0.085, kick_pat='half')
chime(bt(30.4), notes=(82, 86, 89), gain=0.115, step=0.11, wet=0.85)
chime(bt(32.2), notes=(86, 89, 94), gain=0.085, step=0.1, wet=0.85)
# sparse lead
melody(30, [(0.5, 77, 1.1), (1.75, 74, 1.2), (3.0, 82, 1.0)], gain=0.16, bright=0.55)

log('score: 34-48')
# ---------------- 34 – 38  SANDSTORM (Gm) ----------------
impact(bt(34), 0.62, wet=0.55, seed=105)
crash(bt(34), 0.24, 0.9)
span_chords([(34, 38, 'Gm')], gain=0.32, bright=0.46, a=0.12, r=0.45, wet=0.55)
span_bass(34, 38, 'Gm', 'drive', gain=0.45)
groove(34, 38, 1.0, 'big', arp='Gm', arp_gain=0.115)
sandstorm(bt(34) - 0.05, bt(4) + 0.1, 0.21, seed=71)
brass(67, bt(34), 1.0, 0.24); brass(70, bt(35.5), 0.5, 0.2); brass(74, bt(36), 1.5, 0.24)

# ---------------- 38 – 42  SNOWSTORM (A) ----------------
crash(bt(38), 0.24, 0.9)
span_chords([(38, 42, 'A')], gain=0.33, bright=0.50, a=0.12, r=0.45, wet=0.55)
span_bass(38, 42, 'A', 'drive', gain=0.45)
groove(38, 42, 1.0, 'big', arp='A', arp_gain=0.115)
wind(bt(38) - 0.05, bt(4) + 0.2, 0.2, seed=51, lo=300, hi=1700, lfo=0.5)
melody(38, [(0, 69, 1.0), (1, 73, 0.5), (1.5, 76, 1.0), (2.5, 79, 1.5)], gain=0.21, bright=0.66)
# roll into scan
tt = bt(41.0); k = 0
while tt < bt(42) - 0.02:
    snare(tt, 0.22 + 0.028 * k, seed=60 + k, wet=0.32)
    tt += BEAT * 0.25; k += 1

# ---------------- 42 – 48  SCAN / DISCOVERY (Dm -> Bb) ----------------
impact(bt(42), 0.72, wet=0.65, seed=106)
crash(bt(42), 0.26, 1.0)
span_chords([(42, 45, 'Dm'), (45, 48, 'Bb')], gain=0.34, bright=0.46, a=0.15, r=0.5, wet=0.6)
span_bass(42, 45, 'Dm', 'pulse', gain=0.36)
span_bass(45, 48, 'Bb', 'drive', gain=0.4)
groove(42, 45, 0.86, 'lite', arp='Dm', arp_gain=0.09, kick_pat='four')
groove(45, 48, 0.92, 'full', arp='Bb', arp_gain=0.105, kick_pat='four')
# discovery chime ~ t = 21.3 s (beat 44.4)
chime(21.30, notes=(81, 86, 89, 93), gain=0.22, step=0.075, wet=0.8)
bell(93, 21.62, 0.12, decay=1.5, pan=0.3, wet=0.85)
riser(bt(46.4), bt(1.6), 0.24, seed=22, f0=200, f1=1100)
reverse_swell(bt(46.6), bt(1.4), 0.18, seed=83)

log('score: 48-70')
# ---------------- 48 – 52  CRATE (C) ----------------
impact(bt(48), 0.55, wet=0.55, seed=107)
crash(bt(48), 0.22, 0.9)
span_chords([(48, 52, 'C')], gain=0.31, bright=0.5, a=0.12, r=0.45, wet=0.55)
span_bass(48, 52, 'C', 'drive', gain=0.43)
groove(48, 52, 0.96, 'full', arp='C', arp_gain=0.11)
# pickup sparkle ~ t = 24.4 s (beat 50.8)
chime(24.36, notes=(84, 88, 91), gain=0.17, step=0.065, wet=0.75)
brass(72, bt(48), 0.9, 0.22); brass(76, bt(49.5), 0.4, 0.19); brass(79, bt(50), 1.2, 0.22)

# ---------------- 52 – 57  MAP (Bb) ----------------
crash(bt(52), 0.2, 0.9)
span_chords([(52, 57, 'Bb')], gain=0.31, bright=0.5, a=0.12, r=0.45, wet=0.55)
span_bass(52, 57, 'Bb', 'drive', gain=0.43)
groove(52, 57, 0.97, 'full', arp='Bb', arp_gain=0.11)
melody(52, [(0, 74, 1.0), (1, 77, 0.5), (1.5, 82, 1.0), (2.75, 81, 0.5), (3.25, 77, 0.75), (4, 74, 0.8)], gain=0.21, bright=0.64, bell_gain=0.05)

# ---------------- 57 – 61  POV (F) ----------------
impact(bt(57), 0.55, wet=0.5, seed=108)
crash(bt(57), 0.24, 0.9)
whoosh(bt(57) - 0.35, 0.6, 0.22, 0.2, seed=52, lo=300, hi=3200)
span_chords([(57, 61, 'F')], gain=0.32, bright=0.52, a=0.12, r=0.45, wet=0.55)
span_bass(57, 61, 'F', 'drive', gain=0.45)
groove(57, 61, 1.0, 'big', arp='F', arp_gain=0.12)

# ---------------- 61 – 65  GOBI (C) ----------------
crash(bt(61), 0.22, 0.9)
span_chords([(61, 65, 'C')], gain=0.32, bright=0.52, a=0.12, r=0.45, wet=0.55)
span_bass(61, 65, 'C', 'drive', gain=0.45)
groove(61, 65, 1.0, 'big', arp='C', arp_gain=0.12)
brass(76, bt(61), 1.0, 0.24); brass(79, bt(62.5), 0.5, 0.2); brass(84, bt(63), 1.6, 0.24)

# ---------------- 65 – 70  FRONT HERO (Bb -> C) ----------------
impact(bt(65), 0.78, wet=0.6, seed=109)
crash(bt(65), 0.3, 1.1)
span_chords([(65, 68, 'Bb'), (68, 70, 'C')], gain=0.36, bright=0.54, a=0.12, r=0.45, wet=0.55)
span_bass(65, 68, 'Bb', 'drive', gain=0.46)
span_bass(68, 70, 'C', 'drive', gain=0.46)
groove(65, 68, 1.02, 'big', arp='Bb', arp_gain=0.12)
groove(68, 70, 1.05, 'big', arp='C', arp_gain=0.125)
melody(65, [(0, 74, 1.0), (1, 77, 1.0), (2, 82, 1.0), (3, 79, 1.0), (4, 84, 1.0)], gain=0.27, bright=0.68, brass_gain=0.22, bell_gain=0.07)
# rush into the end card
riser(bt(67.4), bt(2.6), 0.36, seed=23, f0=180, f1=1250)
reverse_swell(bt(67.8), bt(2.2), 0.26, seed=84)
k = 0; tt = bt(68.0)
while tt < bt(70) - 0.02:
    snare(tt, 0.22 + 0.024 * k, seed=70 + k, wet=0.35)
    tt += BEAT * 0.25; k += 1

log('score: 70-79')
# ---------------- 70 – 79  END CARD (F) ----------------
impact(bt(70), 1.0, wet=0.78, seed=110)
crash(bt(70), 0.42, 1.6)
taiko(bt(70), 0.9, 0.8, wet=0.6)
span_chords([(70, 79, 'F')], gain=0.36, bright=0.5, a=0.2, r=1.3, wet=0.7)
span_bass(70, 74, 'F', 'whole', gain=0.38)
bass(CH['F']['root'], bt(74), bt(2.2), 0.32, wet=0.04)
bass(CH['F']['root'] - 12 if False else CH['F']['root'], bt(76.5), bt(2.0), 0.26, wet=0.04)
# end melody (F major cadence)
END_MEL = [(0, 77, 1.0), (1, 81, 0.5), (1.5, 84, 1.5), (3, 83, 0.5), (3.5, 81, 0.5),
           (4, 79, 1.5), (5.5, 81, 0.5), (6, 84, 1.0), (7, 81, 2.2)]
for (b, m, d) in END_MEL:
    tt = bt(70.55 + b)
    dd = min(d * BEAT * 0.95, 37.6 - tt)
    if dd <= 0.05: continue
    lead(m, tt, dd, 0.21, wet=0.62, bright=0.58, vib=0.005)
    bell(m + 12, tt, 0.07, decay=1.5, pan=(-0.3 if int(b * 2) % 2 else 0.3), wet=0.8)
# gentle arp under the card
arp_notes = [65, 69, 72, 77, 72, 69, 70, 74, 77, 82, 77, 74]
for k in range(26):
    tt = bt(70.4) + k * 0.2
    if tt > 37.5: break
    m = arp_notes[k % 12]
    g = 0.085 * (1 - 0.55 * max(0, (tt - 35.6) / 2.2))
    pluck(m, tt, g, decay=0.22, pan=(-0.4 if k % 2 else 0.4), wet=0.55)
for b in (70, 72, 74, 76, 78):
    kick(bt(b), 0.4, decay=0.32, f0=82, f1=38)
    taiko(bt(b), 0.2, 0.85, wet=0.6)
# warm low F tail
n = int(3.2 * SR); t = np.arange(n) / SR
low = (np.sin(2 * np.pi * mtof(29) * t) + 0.4 * np.sin(2 * np.pi * mtof(41) * t)) * adsr(n, 0.05, 2.2)
add(low, bt(71.5), 0.22, 0.0, 0.3)
wind(bt(71), 6.2, 0.045, seed=341, lo=180, hi=700, lfo=0.07)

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

def hp(x, fc=26.0):
    n = len(x)
    X = np.fft.rfft(x); f = np.fft.rfftfreq(n, 1.0 / SR)
    X *= 1.0 / np.sqrt(1.0 + (fc / np.maximum(f, 1e-3)) ** 4)
    return np.fft.irfft(X, n)
mixL = hp(mixL); mixR = hp(mixR)

t = np.arange(N) / SR
mst = np.ones(N)
mst *= np.clip(t / 0.02, 0, 1)
mst *= np.clip((37.94 - t) / 0.75, 0, 1) ** 1.5
mixL *= mst; mixR *= mst

peak = max(np.max(np.abs(mixL)), np.max(np.abs(mixR))) + 1e-9
g = 0.92 / peak
d = 1.35
mixL = np.tanh(mixL * g * d) / np.tanh(d)
mixR = np.tanh(mixR * g * d) / np.tanh(d)
peak2 = max(np.max(np.abs(mixL)), np.max(np.abs(mixR))) + 1e-9
mixL *= 0.965 / peak2; mixR *= 0.965 / peak2
log('peak before %.3f  after %.3f  rms L %.4f R %.4f' % (peak, peak2, np.sqrt(np.mean(mixL ** 2)), np.sqrt(np.mean(mixR ** 2))))

out = sys.argv[1] if len(sys.argv) > 1 else 'music_bili.wav'
data = np.empty(2 * N, dtype=np.int16)
data[0::2] = np.clip(mixL * 32767.0, -32768, 32767).astype(np.int16)
data[1::2] = np.clip(mixR * 32767.0, -32768, 32767).astype(np.int16)
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(data.tobytes())
log('wrote', out, 'dur', DUR, 's  in %.1fs' % (time.time() - T0))
