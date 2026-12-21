#!/usr/bin/env python3
"""v28：为每张菜品图生成 320px 缩略图，卡片使用缩略图以加快首屏加载。幂等。"""
import json
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT / 'recipes_data.json'
THUMB_DIR = ROOT / 'assets' / 'dishes' / 'thumbs'
THUMB_DIR.mkdir(parents=True, exist_ok=True)
data = json.loads(DATA_FILE.read_text(encoding='utf-8'))
n = 0
for d in data:
    rel = str(d.get('image') or '')
    src = ROOT / rel
    if not src.exists():
        continue
    out_rel = f'assets/dishes/thumbs/{d["id"]}.jpg'
    out = ROOT / out_rel
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im).convert('RGB')
        im.thumbnail((320, 320), Image.Resampling.LANCZOS)
        im.save(out, 'JPEG', quality=72, optimize=True, progressive=True)
    d['thumb'] = out_rel
    n += 1
DATA_FILE.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
size = sum(f.stat().st_size for f in THUMB_DIR.iterdir() if f.is_file())
print(json.dumps({'thumbnails': n, 'thumbMB': round(size / 1024 / 1024, 1), 'avgKB': round(size / n / 1024, 1)}, ensure_ascii=False))
