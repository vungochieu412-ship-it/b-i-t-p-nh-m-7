"""Ghép ảnh tham chiếu của một mẫu thành bảng xem nhanh có đánh số (để chọn góc chụp cho views.json).

Chạy:  .venv/Scripts/python -I tools/contact_sheet.py <thư-mục-trong-assets/references> [cột] [cỡ-ô]
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    folder = ROOT / 'assets' / 'references' / sys.argv[1]
    cols = int(sys.argv[2]) if len(sys.argv) > 2 else 5
    cell = int(sys.argv[3]) if len(sys.argv) > 3 else 300
    files = sorted(p for p in (folder / 'raw').iterdir() if p.suffix.lower() in ('.jpg', '.jpeg', '.png', '.webp'))
    if not files:
        sys.exit('không có ảnh trong ' + str(folder / 'raw'))
    rows = (len(files) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * cell, rows * cell), 'white')
    draw = ImageDraw.Draw(sheet)
    for i, f in enumerate(files):
        im = Image.open(f)
        size = im.size
        im = im.convert('RGB')
        im.thumbnail((cell - 8, cell - 24))
        x, y = (i % cols) * cell, (i // cols) * cell
        sheet.paste(im, (x + 4, y + 20))
        draw.text((x + 6, y + 4), f'{f.stem}  {size[0]}x{size[1]}', fill='red')
    sheet.save(folder / 'contact.jpg', quality=85)
    print(folder / 'contact.jpg')


if __name__ == '__main__':
    main()
