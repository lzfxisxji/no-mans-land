import os, sys, glob
from PIL import Image, ImageDraw
src = sys.argv[1] if len(sys.argv)>1 else 'tools/film/preview'
dst = sys.argv[2] if len(sys.argv)>2 else 'tools/film/sheets'
per = int(sys.argv[3]) if len(sys.argv)>3 else 6
os.makedirs(dst, exist_ok=True)
files = sorted(glob.glob(os.path.join(src, 's*_*.jpg')))
cols = 3; tw, th = 640, 360
for si in range(0, len(files), per):
    chunk = files[si:si+per]
    sheet = Image.new('RGB', (cols*tw, ((len(chunk)+cols-1)//cols)*th), (10,12,16))
    for k, f in enumerate(chunk):
        im = Image.open(f).convert('RGB').resize((tw, th), Image.LANCZOS)
        d = ImageDraw.Draw(im); d.text((8, 6), os.path.basename(f)[:-4], fill=(255, 220, 120))
        sheet.paste(im, ((k % cols)*tw, (k//cols)*th))
    sheet.save(os.path.join(dst, 'sheet_%02d.jpg' % (si//per)), quality=88)
print('sheets', (len(files)+per-1)//per, 'files', len(files))
