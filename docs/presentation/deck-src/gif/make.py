# frames/*.png + plan.txt -> cover.gif
# 검정·흰색·초록뿐이라 32색 팔레트에 디더링 없이도 원본과 구분이 안 된다.
# disposal=1이면 Pillow가 바뀐 영역만 기록해 용량이 절반 아래로 떨어진다.
from PIL import Image
import os, sys
V = sys.argv[1] if len(sys.argv)>1 else 'a'
D = os.path.dirname(os.path.abspath(__file__))
dur = [int(x) for x in open(os.path.join(D, f'plan_{V}.txt')).read().split()]
ims = [Image.open(os.path.join(D, f"frames_{V}", f)).convert('RGB')
       for f in sorted(os.listdir(os.path.join(D, f"frames_{V}")))]
assert len(ims) == len(dur)
pal = ims[0].quantize(colors=32, method=Image.MEDIANCUT)
qs = [im.quantize(palette=pal, dither=Image.NONE) for im in ims]
out = os.path.join(D, f'cover_{V}.gif')
qs[0].save(out, save_all=True, append_images=qs[1:],
           duration=dur, disposal=1, optimize=True)   # loop 생략 = 1회 재생
print(f'cover_{V}.gif', round(os.path.getsize(out)/1024), 'KB /', len(qs), f"frames_{V}")
