import wave, sys
import numpy as np
p = sys.argv[1]
w = wave.open(p, 'rb')
sr = w.getframerate(); n = w.getnframes()
d = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768.0
L = d[0::2]; R = d[1::2]
win = 2.0
print('sr', sr, 'dur %.2f' % (n / sr))
for i in range(int(n / sr / win)):
    a = int(i * win * sr); b = int((i + 1) * win * sr)
    rl = np.sqrt(np.mean(L[a:b] ** 2)); rr = np.sqrt(np.mean(R[a:b] ** 2))
    pk = max(np.max(np.abs(L[a:b])), np.max(np.abs(R[a:b])))
    db = 20 * np.log10(max(rl, 1e-6)); pkdb = 20 * np.log10(max(pk, 1e-6))
    bar = '#' * int(max(0, (db + 50) / 1.2))
    print('%5.1f-%5.1f  rms %6.1f dB  pk %5.1f dB  %s' % (i * win, (i + 1) * win, db, pkdb, bar))
print('nan', np.isnan(d).sum(), 'max', np.max(np.abs(d)))
