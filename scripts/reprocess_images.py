#!/usr/bin/env python3
"""
v49：把 _orig 中的原图与现有配图比较，按需替换为更高清版本，并重建缩略图。
- 主图最长边 1080px、JPEG quality 82、progressive
- 仅当原图分辨率更高（或同宽但面积明显更大）时才替换
- 缩略图统一 320px 宽
用法：python scripts/reprocess_images.py [--dry]
"""
import io
import json
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'recipes_data.json')
ORIG = os.path.join(ROOT, 'assets', 'dishes', '_orig')
THUMBS = os.path.join(ROOT, 'assets', 'dishes', 'thumbs')
MAX_W = 1080
DRY = '--dry' in sys.argv

data = json.load(open(DATA, encoding='utf-8'))
by_id = {str(x['id']): x for x in data}
os.makedirs(THUMBS, exist_ok=True)

upgraded = same = worse = broken = 0
grew_bytes = 0
for f in sorted(os.listdir(ORIG)):
    base, ext = os.path.splitext(f)
    if base not in by_id or ext.lower() not in ('.jpg', '.jpeg', '.png', '.webp', '.gif'):
        continue
    d = by_id[base]
    cur = os.path.join(ROOT, d['image'].replace('/', os.sep))
    try:
        im = Image.open(os.path.join(ORIG, f))
        im.load()
    except Exception:
        broken += 1
        continue
    W, H = im.size
    try:
        old = Image.open(cur)
        oW, oH = old.size
        old.close()
    except Exception:
        oW, oH = 0, 0
    better = W > oW or (W == oW and W * H > oW * oH * 1.20)
    if not better:
        worse += 1
        continue
    nW = min(MAX_W, W)
    nH = max(1, round(H * nW / W))
    if im.mode not in ('RGB', 'L'):
        bg = Image.new('RGB', im.size, (255, 255, 255))
        im = im.convert('RGBA')
        bg.paste(im, mask=im.split()[-1])
        im = bg
    else:
        im = im.convert('RGB')
    if nW != W:
        im = im.resize((nW, nH), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=82, optimize=True, progressive=True)
    new_bytes = buf.getvalue()
    old_size = os.path.getsize(cur) if os.path.exists(cur) else 0
    if DRY:
        upgraded += 1
        grew_bytes += len(new_bytes) - old_size
        continue
    out_path = os.path.join(ROOT, 'assets', 'dishes', base + '.jpg')
    with open(out_path, 'wb') as fh:
        fh.write(new_bytes)
    old_path = os.path.join(ROOT, d['image'].replace('/', os.sep))
    if os.path.abspath(old_path) != os.path.abspath(out_path) and os.path.dirname(os.path.abspath(old_path)) == os.path.join(ROOT, 'assets', 'dishes'):
        try:
            os.remove(old_path)
        except OSError:
            pass
    d['image'] = 'assets/dishes/%s.jpg' % base
    # thumb
    t = im.copy()
    tw = 320
    t = t.resize((tw, max(1, round(t.height * tw / t.width))), Image.LANCZOS)
    t.save(os.path.join(THUMBS, base + '.jpg'), 'JPEG', quality=78, optimize=True)
    d['thumb'] = 'assets/dishes/thumbs/%s.jpg' % base
    d.setdefault('sourceMeta', {})['imageUpgradedAt'] = '2026-12-23'
    upgraded += 1
    grew_bytes += len(new_bytes) - old_size

if not DRY:
    open(DATA, 'w', encoding='utf-8').write(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
print(json.dumps({'upgraded': upgraded, 'kept': worse, 'broken': broken, 'dry': DRY, 'deltaMB': round(grew_bytes / 1024 / 1024, 1)}, ensure_ascii=False))
