from PIL import Image, ImageOps, ImageDraw
from pathlib import Path
root = Path('.work/screenshots')
pages = ['overview', 'mail', 'review', 'detail', 'courses']
for layout in ['desktop', 'mobile']:
    widths = {'desktop': 410, 'mobile': 300}
    width = widths[layout]
    tiles = []
    for page in pages:
        im = Image.open(root / f'{layout}-{page}.png').convert('RGB')
        print(layout, page, im.size)
        height = min(im.height, 1250 if layout == 'desktop' else 1060)
        im = im.crop((0,0,im.width,height))
        tiles.append(ImageOps.contain(im,(width,815)))
    sheet = Image.new('RGB',(len(tiles)*(width+8),max(i.height for i in tiles)+28),'#dae5e1')
    draw = ImageDraw.Draw(sheet)
    for idx,(name,im) in enumerate(zip(pages,tiles)):
        x=idx*(width+8)+4
        draw.text((x,4),name,fill='#153c3c')
        sheet.paste(im,(x,22))
    sheet.save(Path('.work') / f'{layout}-review-sheet.png')
