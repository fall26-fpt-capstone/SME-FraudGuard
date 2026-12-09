"""Render the Report 1 black-box context as PNG, SVG and editable draw.io XML."""
from pathlib import Path
from html import escape
from math import sqrt, hypot
from xml.etree.ElementTree import Element, SubElement, ElementTree
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
W, H, SCALE = 1680, 1280, 2
im = Image.new('RGB', (W*SCALE, H*SCALE), 'white')
d = ImageDraw.Draw(im)
svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">', '<rect width="100%" height="100%" fill="white"/>']
model = Element('mxGraphModel', page='1', pageWidth=str(W), pageHeight=str(H))
root = SubElement(model, 'root')
SubElement(root, 'mxCell', id='0')
SubElement(root, 'mxCell', id='1', parent='0')

def cell(cid, text, x, y, w, h, style):
    c = SubElement(root, 'mxCell', id=cid, value=text, style=style, vertex='1', parent='1')
    SubElement(c, 'mxGeometry', x=str(x), y=str(y), width=str(w), height=str(h), **{'as':'geometry'})

def text(x, y, lines, size=22, bold=False):
    font = ImageFont.truetype('C:/Windows/Fonts/'+('calibrib.ttf' if bold else 'calibri.ttf'), size*SCALE)
    for j, line in enumerate(lines.split('\n')):
        yy=y+j*27
        assert d.textlength(line, font=font) / SCALE < 295, line
        d.text((x*SCALE, yy*SCALE), line, fill='#202020', font=font, anchor='mt')
        svg.append(f'<text x="{x}" y="{yy+size*.8}" text-anchor="middle" font-family="Calibri,Arial,sans-serif" font-size="{size}" font-weight="{700 if bold else 400}">{escape(line)}</text>')

def rect(cid, label, x, y):
    d.rectangle((x*SCALE,y*SCALE,(x+220)*SCALE,(y+120)*SCALE), fill='white', outline='#333333', width=2)
    svg.append(f'<rect x="{x}" y="{y}" width="220" height="120" fill="white" stroke="#333"/>')
    text(x+110, y+60-(len(label.split('\n'))*27)/2, label, 24, True)
    cell(cid,label,x,y,220,120,'rounded=0;whiteSpace=wrap;html=0;fontFamily=Calibri;fontSize=24;fillColor=#FFFFFF;strokeColor=#333333;')

cx,cy,rx,ry=840,640,210,210
d.ellipse(((cx-rx)*SCALE,(cy-ry)*SCALE,(cx+rx)*SCALE,(cy+ry)*SCALE),fill='white',outline='#333333',width=4)
svg.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="white" stroke="#333" stroke-width="1.3"/>')
text(cx, cy-40, 'SME-\nFraudGuard', 28, True)
cell('system','SME-FraudGuard',cx-rx,cy-ry,rx*2,ry*2,'ellipse;whiteSpace=wrap;html=0;fontFamily=Calibri;fontSize=28;fillColor=#FFFFFF;strokeColor=#333333;')

flows=[]
def flow(cid, label, y, side, incoming):
    count=len(flows) if side=='left' else len(flows)-10
    port_y=cy-180+count*(360/9 if side=='left' else 360/7)
    boundary=cx + (-1 if side=='left' else 1)*rx*sqrt(1-((port_y-cy)/ry)**2)
    outer=235 if side=='left' else 1445
    rail=600 if side=='left' else 1080
    points=[(outer,y),(rail,y),(boundary,port_y)]
    if not incoming:
        points.reverse()
    d.line([(x*SCALE,yy*SCALE) for x,yy in points],fill='#333333',width=3)
    (a,ay),(b,by)=points[-2:]
    length=hypot(b-a,by-ay); ux=(b-a)/length;uy=(by-ay)/length
    head=[(b,by),(b-ux*10-uy*5,by-uy*10+ux*5),(b-ux*10+uy*5,by-uy*10-ux*5)]
    d.polygon([(x*SCALE,yy*SCALE) for x,yy in head],fill='#333333')
    path='M'+' L'.join(f'{x} {yy}' for x,yy in points)
    svg.append(f'<path d="{path}" fill="none" stroke="#333"/><polygon points="'+ ' '.join(f'{x},{yy}' for x,yy in head)+'" fill="#333"/>')
    tx=412 if side=='left' else 1268
    ty=y-8-len(label.split('\n'))*27
    text(tx,ty,label,21)
    fid=f'flow{len(flows)+1:02}'
    edge=SubElement(root,'mxCell',id=fid,value='',edge='1',parent='1',style='endArrow=block;endFill=1;strokeColor=#333333;')
    g=SubElement(edge,'mxGeometry',relative='1',**{'as':'geometry'})
    SubElement(g,'mxPoint',x=str(points[0][0]),y=str(points[0][1]),**{'as':'sourcePoint'})
    SubElement(g,'mxPoint',x=str(b),y=str(by),**{'as':'targetPoint'})
    bends=SubElement(g,'Array',**{'as':'points'})
    SubElement(bends,'mxPoint',x=str(rail),y=str(y))
    cell(fid+'label',label,tx-145,ty,290,len(label.split('\n'))*27,'text;html=0;whiteSpace=wrap;align=center;verticalAlign=top;fontFamily=Calibri;fontSize=21;')
    flows.append((fid,cid,'IN' if incoming else 'OUT',label.replace('\n',' ')))

left=[
 ('platform','Platform\nAdmin',160,'Customer / plan data,\nrole assignments,\napproval decisions','Platform status,\ncustomer / plan records,\napproval information'),
 ('staff','Implementation\nStaff',390,'Requirements, data\nspecifications, rules,\nsamples, readiness records','Assigned customers,\nconfiguration and\nsample-test results'),
 ('admin','SME Admin',620,'Requirements, handover\nand access decisions,\nsubscription selections','Onboarding status,\nplan / access records,\ndashboards and reports'),
 ('operator','Operator',850,'CSV / Excel records,\nreview findings, case\nassignments, conclusions','Input / detection results,\nalerts, series history,\ncases and reports'),
 ('investigator','Investigator',1080,'Investigation findings,\ncase updates and\ninvestigation reports','Assigned cases, alerts,\nrelevant data and\nrecorded history'),
]
for cid,label,y,inn,out in left:
    rect(cid,label,15,y-60)
    flow(cid,inn,y-50,'left',True)
    flow(cid,out,y+50,'left',False)

right=[
 ('data','Customer\nData Systems',200,'Time-stamped electricity\nor order records\n(API / Webhook)','Validation results\nand receipt status'),
 ('mail','Email Service',490,'Dispatch acceptance\nor failure','Account-setup and\nnotification messages'),
 ('payment','Payment\nGateway\n(VNPay)',780,'Payment confirmations\nand payment status','Subscription payment\nrequests and references'),
 ('storage','Document\nStorage\n(Cloudinary)',1070,'Stored files, file\nreferences and status','Protected documents\nand retrieval requests'),
]
for cid,label,y,inn,out in right:
    rect(cid,label,1445,y-60)
    flow(cid,out,y-50,'right',False)
    flow(cid,inn,y+50,'right',True)

svg.append('</svg>')
(ROOT/'context-diagram.svg').write_text('\n'.join(svg),encoding='utf-8')
im.save(ROOT/'context-diagram.png',dpi=(300,300))
ElementTree(model).write(ROOT/'context-diagram.drawio',encoding='utf-8',xml_declaration=True)
(ROOT/'data-flows.tsv').write_text('ID\tExternal entity\tDirection relative to SME-FraudGuard\tData\n'+'\n'.join('\t'.join(f) for f in flows)+'\n',encoding='utf-8')
print(f'Rendered {len(left)+len(right)} external entities and {len(flows)} one-way data flows.')
