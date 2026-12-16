import re, sys
p = r'C:\Users\Administrator\WorkBuddy\2026-12-16-15-06-58\tools\film\timeline.js'
s = open(p, encoding='utf-8').read()
out = []
t = 0.0
for name, dur in re.findall(r"id: '([a-z0-9-]+)', dur: ([0-9.]+)", s):
    if name.startswith('sc-'):
        break
    d = float(dur)
    out.append('%2d %-12s %7.2f %7.2f' % (len(out), name, t, t + d))
    t += d
sys.stdout.write('\n'.join(out) + '\nTOTAL %.3f\n' % t)
