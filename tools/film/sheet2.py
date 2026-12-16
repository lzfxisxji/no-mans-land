import sys, glob, os
from PIL import Image
d = sys.argv[1]; out = sys.argv[2]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 3
files = sorted(glob.glob(os.path.join(d, '*.jpg')))
ims = [Image.open(f).convert('RGB') for f in files]
w = 640; h = int(w * 9 / 16)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * w, rows * h), (10, 10, 10))
for i, im in enumerate(ims):
    im = im.resize((w, h), Image.LANCZOS)
    sheet.paste(im, ((i % cols) * w, (i // cols) * h))
os.makedirs(os.path.dirname(out), exist_ok=True)
sheet.save(out, quality=88)
print('sheet', out, len(ims))
