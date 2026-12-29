"""Make a GIF of the frames of shoot.mjs: python media/gif.py FRAMES_DIR OUT.gif (needs Pillow)."""
import sys
from pathlib import Path

from PIL import Image

frames, out = Path(sys.argv[1]), sys.argv[2]
files = sorted(frames.glob("frame-*.png"))
images = [Image.open(f).convert("RGB") for f in files]
size = (1000, round(images[0].height * 1000 / images[0].width))
images = [i.resize(size, Image.LANCZOS) for i in images]
# One palette for all, or colours flicker from frame to frame.
strip = Image.new("RGB", (size[0], size[1] * len(images)))
for n, image in enumerate(images):
    strip.paste(image, (0, n * size[1]))
palette = strip.quantize(128, method=Image.Quantize.MEDIANCUT)
images = [i.quantize(palette=palette, dither=Image.Dither.NONE) for i in images]
images[0].save(out, save_all=True, append_images=images[1:], loop=0, optimize=True,
               duration=[int(f.stem.rsplit("-", 1)[1]) for f in files])
print(out, Path(out).stat().st_size // 1024, "KB,", len(files), "frames")
