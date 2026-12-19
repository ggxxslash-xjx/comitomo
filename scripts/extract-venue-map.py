"""Generate the factual floor plan for an edition from the official appeal enclosure.

Usage: python scripts/extract-venue-map.py C109 C109AppealEnclosure.pdf
Dependencies for regeneration: PyMuPDF and Pillow.
Sources: https://www.comiket.co.jp/info-c/C108/C108AppealEnclosure.pdf
         https://www.comiket.co.jp/info-c/C109/C109AppealEnclosure.pdf
"""
import base64
import collections
import json
import math
from pathlib import Path
import re
import sys

import fitz
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1] / 'web'
# Coordinates throughout use the printed page's point grid. The outlines delimit
# the hall and the visitor corridors represented on each detail map.
REGIONS = {
    'east': (2, (17, 49, 999, 433), 7.7, 5.47, [
        [(24, 89), (55, 89), (55, 52), (962, 52), (962, 89), (992, 89),
         (992, 426), (24, 426)]
    ]),
    'east7': (3, (17, 94, 828, 997), 11.4, 8.04, [
        [(75, 103), (818, 103), (818, 258), (430, 894), (375, 991),
         (23, 991), (23, 821), (75, 680)]
    ]),
    'west': (4, (117, 669, 746, 1157), 5.9, 4.15, [
        [(122, 710), (162, 680), (696, 680), (737, 710), (737, 1117),
         (701, 1150), (157, 1150), (122, 1117)]
    ]),
    'south': (4, (472, 53, 767, 555), 5.9, 4.16, [
        [(482, 59), (759, 59), (759, 525), (726, 543), (512, 543), (482, 526)]
    ])
}
# Use the same stable storage identifiers as web/venue-ids.js.
EAST = '东'
HALLS = {
    EAST + '1': ('east', (681, 50, 318, 383), (839, 420)),
    EAST + '2': ('east', (331, 50, 350, 383), (502, 420)),
    EAST + '3': ('east', (17, 50, 314, 383), (189, 420)),
    EAST + '7': ('east7', (17, 94, 811, 903), (69, 904)),
    '西1': ('west', (117, 669, 350, 488), (366, 914)),
    '西2': ('west', (433, 669, 313, 488), (492, 914)),
    '南1': ('south', (472, 298, 295, 257), (627, 531)),
    '南2': ('south', (472, 53, 295, 250), (646, 297)),
}
EAST_108 = {
    EAST + '1': ('east', (665, 50, 334, 383), (839, 420)),
    EAST + '2': ('east', (353, 50, 312, 383), (502, 420)),
    EAST + '3': ('east', (17, 50, 336, 383), (189, 420)),
}
STEP = 2


def read_tables(page, bounds, size, font):
    clip = fitz.Rect(bounds)
    digits = []
    labels = []
    for block in page.get_text('rawdict', clip=clip)['blocks']:
        for line in block.get('lines', []):
            for span in line['spans']:
                chars = span['chars']
                text = ''.join(char['c'] for char in chars).strip()
                for char in chars:
                    left, _, right, _ = char['bbox']
                    x = (left + right) / 2
                    y = char['origin'][1] - span['size'] * .35
                    if char['c'].isascii() and char['c'].isdigit() and abs(span['size']-font) < .035:
                        digits.append((x, y, char['c']))
                    if not char['c'].isspace() and re.fullmatch(r'[ァ-ンぁ-んa-z]|[A-Z　 ]{1,5}', text):
                        labels.append((x, y, char['c'], span['size']))
    tables = {}
    for shape in page.get_drawings():
        rect = shape['rect']
        if len(shape['items']) != 1 or shape['items'][0][0] != 're' or not clip.contains(rect):
            continue
        if abs(rect.width-size) > .2 or abs(rect.height-size) > .2:
            continue
        matching = sorted((x, char) for x,y,char in digits
                          if rect.x0-.13 < x < rect.x1+.13 and rect.y0-.13 < y < rect.y1+.13)
        number = ''.join(char for _,char in matching)
        assert len(number) == 2, (rect, number)
        tables[round((rect.x0+rect.x1)/2, 2), round((rect.y0+rect.y1)/2, 2)] = number
    return tables, labels


def block_labels(region, labels):
    if region == 'east':
        return [(x,y,b) for x,y,b,size in labels if size < 6 and b != 'ア']
    if region == 'east7':
        return [(x,y,b) for x,y,b,_ in labels if b in 'BCDEFGHIJKLMNOPQRSTUVW']
    if region == 'west':
        return [(x,y,b) for x,y,b,size in labels if b not in 'あめ' and size > 4.5 and re.fullmatch('[ぁ-ん]', b)]
    return [(x,y,b) for x,y,b,_ in labels if b in 'bcdefghijklmnopqrst']


def block_for(region, x, y, number, labels):
    if region == 'east':
        bx, _, block = min(labels, key=lambda l: abs(x-l[0]))
        return 'ア' if y < 100 or abs(bx-x) > 6 else block
    if region == 'east7':
        bx, _, block = min((l for l in labels if (l[1]<470)==(y<470)), key=lambda l: abs(x-l[0]))
        return 'A' if y < 146 or abs(bx-x) > 8 or (block=='N' and y>636) or (x>447 and y>685) else block
    if region == 'west':
        upper = y < 918
        bx, _, block = min((l for l in labels if (l[1]<830)==upper), key=lambda l: abs(x-l[0]))
        if y < 710 or y > 1120 or abs(bx-x) > 4 or (block in 'なせ' and number in ('59','60')):
            return 'め' if x < 430 else 'あ'
        return block
    _, by, block = min(labels, key=lambda l: abs(y-l[1]))
    return 'a' if abs(by-y) > 4 or x < 540 or x > 705 else block


def hall_for(event, region, block, number):
    if region == 'east':
        if block == 'ア':
            return EAST + '1' if number <= 39 else EAST + '2' if number <= 56 else EAST + '3'
        east1 = 'イウエオカキクケコサシ' + ('ス' if event == 'C108' else '')
        east3 = 'ヒフヘホマミムメモヤユヨ'
        return EAST + '1' if block in east1 else EAST + '3' if block in east3 else EAST + '2'
    if region == 'east7':
        return EAST + '7'
    if region == 'west':
        return '西1' if block in 'つてとなにぬねのはひふへほまみむめ' else '西2'
    return '南2' if block in 'bcdefghij' or (block=='a' and number<=32) else '南1'


def walls_from(page, bounds):
    walls = []
    clip = fitz.Rect(bounds)
    for shape in page.get_drawings():
        rect = shape['rect']
        fill = shape.get('fill')
        if not clip.contains(rect):
            continue
        if not fill or max(fill) > .28 or min(rect.width,rect.height) < 1.3:
            continue
        if rect.width < 4 and rect.height < 4:
            continue
        points = []
        for item in shape['items']:
            if item[0] == 're':
                r = item[1]
                walls.append([(r.x0,r.y0),(r.x1,r.y0),(r.x1,r.y1),(r.x0,r.y1)])
            elif item[0] == 'l':
                if points and points[-1] != tuple(item[1]):
                    if len(points)>2:
                        walls.append(points)
                    points = []
                if not points:
                    points.append(tuple(item[1]))
                points.append(tuple(item[2]))
        if len(points)>2:
            walls.append(points)
    return walls


def write_region(event, page, region, bounds, size, font, floor, stalls):
    left,top,right,bottom = bounds
    table, labels = read_tables(page,bounds,size,font)
    labels = block_labels(region, labels)
    walls = walls_from(page,bounds)
    placed = {}
    for (x,y), number in table.items():
        block = block_for(region,x,y,number,labels)
        hall = hall_for(event,region,block,int(number))
        key = hall, block+number
        if key in placed:
            old_x,old_y = placed[key]
            assert abs(x-old_x) < .35 and abs(y-old_y) < .35, (key, (x,y), (old_x,old_y))
            continue
        placed[key] = x,y

    expected = {'east':2397 if event=='C108' else 2187,'east7':1014,'west':1506,'south':900}
    assert len(placed) == expected[region], (region,len(placed))
    width,height = (right-left)//STEP+1,(bottom-top)//STEP+1
    image = Image.new('1',(width,height))
    grid = ImageDraw.Draw(image)
    relative = lambda pts: [((x-left)/STEP,(y-top)/STEP) for x,y in pts]
    for polygon in floor:
        grid.polygon(relative(polygon),fill=1)
    for polygon in walls:
        grid.polygon(relative(polygon),fill=0)
    margin = size/2 + 1
    for (x,y) in placed.values():
        start,end = relative([(x-margin,y-margin),(x+margin,y+margin)])
        if region == 'east':
            # In East 1–3 the narrow aisles run between columns. Truncating
            # the left edge can block their only grid point. Keep the existing
            # row ends so small breaks within a column do not become crossings.
            start = (math.ceil(start[0]), start[1])
        grid.rectangle([start,end],fill=0)
    raw = image.tobytes()
    path_data = base64.b64encode(raw).decode('ascii')

    polygon_path = lambda shapes: ''.join('M'+' '.join(f'{x:.2f},{y:.2f}' for x,y in poly)+'Z' for poly in shapes)
    table_path = ''.join(f'M{x-size/2:.2f},{y-size/2:.2f}h{size:.2f}v{size:.2f}h-{size:.2f}Z' for x,y in placed.values())
    small_text = ''.join(f'<text x="{x:g}" y="{y+font*.28:.2f}">{code[1:]}</text>'
                         for (_,code),(x,y) in placed.items())
    blocks = ''.join(f'<text x="{x:.2f}" y="{y+font*.40:.2f}">{block}</text>' for x,y,block in labels)
    division = {'east': 'M353,113V367M665,113V367' if event=='C108' else 'M331,113V367M681,113V367', 'east7':'M124,478H635', 'west':'', 'south':'M510,300H735'}[region]
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{left} {top} {right-left} {bottom-top}">
<path fill="#fffcf8" stroke="#b6abb7" stroke-width="1" d="{polygon_path(floor)}"/>
<path fill="#76677d" d="{polygon_path(walls)}"/>
<path fill="#eae4f0" stroke="#b3a1bf" stroke-width=".36" d="{table_path}"/>
<path stroke="#a78faa" stroke-dasharray="2 2" d="{division}"/>
<g font-family="system-ui,sans-serif" fill="#62526c" text-anchor="middle" font-size="{font*.66:.2f}">{small_text}</g>
<g font-family="system-ui,sans-serif" fill="#745a81" text-anchor="middle" font-weight="700" font-size="{font*1.45:.2f}">{blocks}</g>
</svg>
'''
    (ROOT / f'{event.lower()}-{region}.svg').write_text(svg, encoding='utf8')
    for (hall,code),(x,y) in sorted(placed.items()):
        if hall == '西2' and code[0]=='あ' and 62<=int(code[1:])<=65:
            continue
        if hall == '西1' and code[0]=='め' and 62<=int(code[1:])<=65:
            continue
        stalls[hall][code] = [x,y]
    return {'bounds':[left,top,right-left,bottom-top],'width':width,'height':height,'step':STEP,'walkable':path_data}


def main():
    event, pdf = sys.argv[1:3]
    if event not in {'C108', 'C109'}:
        raise SystemExit('Expected edition C108 or C109.')
    doc = fitz.open(pdf)
    stalls = collections.defaultdict(dict)
    regions = {key:write_region(event,doc[page],key,bounds,size,font,floor,stalls)
               for key,(page,bounds,size,font,floor) in REGIONS.items()}
    layouts = {**HALLS, **EAST_108} if event=='C108' else HALLS
    halls = {hall:{'region':region,'view':view,'entry':entry,'stalls':stalls[hall]}
             for hall,(region,view,entry) in layouts.items()}
    obj = {'regions':regions, 'halls':halls}
    header = f'// Generated by scripts/extract-venue-map.py from {event}AppealEnclosure.pdf.\n'
    (ROOT / f'{event.lower()}-data.js').write_text(header+'export const floorPlans = '+json.dumps(obj,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')


if __name__ == '__main__':
    main()
