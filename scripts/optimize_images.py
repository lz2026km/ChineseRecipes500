#!/usr/bin/env python3
"""v24：压缩全部菜品配图为 900px JPEG，并清理未引用素材。幂等。"""
import json
import os
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT / 'recipes_data.json'
ASSET_DIR = ROOT / 'assets' / 'dishes'
MAX_SIDE = 720
QUALITY = 78

data = json.loads(DATA_FILE.read_text(encoding='utf-8'))
referenced = set()
converted = 0
failed = []

for d in data:
    rel = str(d.get('image') or '')
    if not rel:
        continue
    src = ROOT / rel
    if not src.exists():
        failed.append((d['id'], 'missing'))
        continue
    try:
        with Image.open(src) as im:
            im = ImageOps.exif_transpose(im)
            if im.mode in ('RGBA', 'LA', 'P'):
                bg = Image.new('RGB', im.size, (255, 255, 255))
                bg.paste(im.convert('RGBA'), mask=im.convert('RGBA').split()[-1])
                im = bg
            else:
                im = im.convert('RGB')
            im.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
            out_rel = f'assets/dishes/{d["id"]}.jpg'
            out = ROOT / out_rel
            im.save(out, 'JPEG', quality=QUALITY, optimize=True, progressive=True)
        if d.get('image') != out_rel:
            d['image'] = out_rel
        referenced.add(out.name)
        converted += 1
    except Exception as e:  # noqa: BLE001
        failed.append((d['id'], str(e)[:80]))
        # 保留原图引用
        referenced.add(src.name)

removed = 0
removed_bytes = 0
for f in ASSET_DIR.iterdir():
    if not f.is_file():
        continue
    if f.name not in referenced:
        removed_bytes += f.stat().st_size
        f.unlink()
        removed += 1

before = sum(f.stat().st_size for f in ASSET_DIR.iterdir() if f.is_file())
DATA_FILE.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print(json.dumps({
    'converted': converted,
    'failed': failed[:20],
    'removedUnused': removed,
    'removedMB': round(removed_bytes / 1024 / 1024, 1),
    'kept': len(referenced),
    'totalMB': round(before / 1024 / 1024, 1),
}, ensure_ascii=False))
