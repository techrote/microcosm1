"""Optional research tool: Pillow is required; the laboratory itself has no dependencies."""
import argparse, json, math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
p=argparse.ArgumentParser();p.add_argument('directory',type=Path);p.add_argument('output',type=Path);p.add_argument('--columns',type=int,default=6);p.add_argument('--ids',help='Comma-separated specimen ids, in display order');a=p.parse_args()
items=json.loads((a.directory/'manifest.json').read_text())
if a.ids:
 by_id={item['id']:item for item in items};items=[by_id[key] for key in a.ids.split(',')]
if not items: raise ValueError('Contact sheet requires at least one specimen')
cols=max(1,min(8,a.columns));tw,th=236,288
canvas=Image.new('RGB',(tw*cols,th*math.ceil(len(items)/cols)),(11,18,24));draw=ImageDraw.Draw(canvas)
try: font=ImageFont.truetype('DejaVuSans.ttf',13);small=ImageFont.truetype('DejaVuSans.ttf',11)
except OSError: font=small=ImageFont.load_default()
for j,item in enumerate(items):
 im=Image.open(a.directory/item['file']).convert('RGB');scale=min(220/im.width,220/im.height);im=im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.NEAREST);x=j%cols*tw;y=j//cols*th
 canvas.paste(im,(x+8+(220-im.width)//2,y+6+(220-im.height)//2))
 draw.text((x+8,y+234),item.get('name',item['id'])[:29],font=font,fill=(225,235,221))
 draw.text((x+8,y+253),item['family']+' / tick '+str(item['tick']),font=small,fill=(130,170,171))
 draw.text((x+8,y+269),item['id'][:34],font=small,fill=(92,127,139))
a.output.parent.mkdir(parents=True,exist_ok=True);canvas.save(a.output)
