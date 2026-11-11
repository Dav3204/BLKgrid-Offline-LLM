"""Keep Apple's original icon package; flatten its artwork for non-Apple fallbacks."""
import json
import shutil
from pathlib import Path

from PIL import Image

source = Path('/tmp/blkgrid-icon/Untitled.icon')
assets = Path('/app/frontend/assets')
shutil.copytree(source, assets / 'BLKgrid.icon', dirs_exist_ok=True)
config = json.loads((source / 'icon.json').read_text())
stops = [[float(v) for v in value.split(':', 1)[1].split(',')] for value in config['fill']['linear-gradient']]
background = Image.new('RGBA', (1024, 1024))
for y in range(1024):
    fraction = min(1, y / (1024 * .7))
    color = tuple(round(255 * (a + (b - a) * fraction)) for a, b in zip(stops[0][:3], stops[1][:3])) + (255,)
    background.paste(color, (0, y, 1024, y + 1))
layer_config = config['groups'][0]['layers'][0]
layer = Image.open(source / 'Assets' / layer_config['image-name']).convert('RGBA')
size = round(1024 * layer_config['position']['scale'])
layer = layer.resize((size, size), Image.Resampling.LANCZOS)
opacity = layer_config['opacity-specializations'][0]['value']
layer.putalpha(layer.getchannel('A').point(lambda alpha: round(alpha * opacity)))
foreground = Image.new('RGBA', (1024, 1024))
foreground.alpha_composite(layer, ((1024 - size) // 2, (1024 - size) // 2))
background.alpha_composite(foreground)
background.convert('RGB').save(assets / 'images' / 'icon.png')
background.convert('RGB').save(assets / 'images' / 'splash-image.png')
foreground.save(assets / 'images' / 'adaptive-icon.png')
background.resize((64, 64), Image.Resampling.LANCZOS).save(assets / 'images' / 'favicon.png')
print('Original iOS icon package and PNG fallbacks prepared.')