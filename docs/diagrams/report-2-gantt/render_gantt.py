"""Render the R2 planning baseline as synchronized SVG, PNG and Mermaid."""
import json
from datetime import date,timedelta
from html import escape
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont

ROOT=Path(__file__).resolve().parent
model=json.loads((ROOT/'schedule.json').read_text(encoding='utf8'))
parse=date.fromisoformat
start,end=parse(model['start']),parse(model['end'])
W,H,SCALE=1240,1210,2
LEFT,RIGHT,TOP,BOTTOM=410,1206,182,1090
span=(end-start).days+1
im=Image.new('RGB',(W*SCALE,H*SCALE),'white');draw=ImageDraw.Draw(im)
svg=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">', '<title>SME-FraudGuard — planned iterations and report milestones</title>', '<rect width="100%" height="100%" fill="white"/>']
INK,BLUE,RED,GRID='#17212B','#315E78','#C00000','#D9DFE5'
def x(day,mid=False):return LEFT+((parse(day)-start).days+(0.5 if mid else 0))/span*(RIGHT-LEFT)
def text(xx,yy,s,size=24,bold=False,anchor='start',fill=INK):
    font=ImageFont.truetype('C:/Windows/Fonts/'+('calibrib.ttf' if bold else 'calibri.ttf'),size*SCALE)
    width=draw.textlength(s,font=font)/SCALE
    left=xx-(width/2 if anchor=='middle' else width if anchor=='end' else 0)
    assert left>=0 and left+width<=W,(s,left,width)
    draw.text((xx*SCALE,yy*SCALE),s,font=font,fill=fill,anchor={'start':'lt','middle':'mt','end':'rt'}[anchor])
    svg.append(f'<text x="{xx:.2f}" y="{yy+size*.81:.2f}" font-family="Calibri,Arial,sans-serif" font-size="{size}" font-weight="{700 if bold else 400}" text-anchor="{anchor}" fill="{fill}">{escape(s)}</text>')
def line(x1,y1,x2,y2,color=GRID,width=1,dashed=False):
    if dashed:
        length=y2-y1
        for delta in range(0,int(length),10):draw.line((x1*SCALE,(y1+delta)*SCALE,x2*SCALE,min(y1+delta+5,y2)*SCALE),fill=color,width=width*SCALE)
    else:draw.line((x1*SCALE,y1*SCALE,x2*SCALE,y2*SCALE),fill=color,width=width*SCALE)
    dash=' stroke-dasharray="5 5"' if dashed else ''
    svg.append(f'<line x1="{x1:.2f}" y1="{y1:.2f}" x2="{x2:.2f}" y2="{y2:.2f}" stroke="{color}" stroke-width="{width}"{dash}/>')
def rect(xx,yy,ww,hh,fill):
    draw.rectangle((xx*SCALE,yy*SCALE,(xx+ww)*SCALE,(yy+hh)*SCALE),fill=fill)
    svg.append(f'<rect x="{xx:.2f}" y="{yy:.2f}" width="{ww:.2f}" height="{hh:.2f}" fill="{fill}"/>')
def diamond(xx,yy,r=10,fill=RED):
    pts=[(xx,yy-r),(xx+r,yy),(xx,yy+r),(xx-r,yy)]
    draw.polygon([(a*SCALE,b*SCALE)for a,b in pts],fill=fill)
    svg.append('<polygon points="'+' '.join(f'{a:.2f},{b:.2f}'for a,b in pts)+f'" fill="{fill}"/>')
def dates(a,b=None):return parse(a).strftime('%d %b')+('–'+parse(b).strftime('%d %b') if b else '')
def label(yy,title,detail):
    for value,size in [(title,24),(detail,21)]:
        font=ImageFont.truetype('C:/Windows/Fonts/'+('calibrib.ttf' if size==24 else 'calibri.ttf'),size*SCALE)
        assert draw.textlength(value,font=font)/SCALE<LEFT-36,value
    text(22,yy-23,title,24,True)
    text(22,yy+3,detail,21,fill='#465360')
def bar(yy,a,b,fill=BLUE,tag=None):
    xx=x(a);ww=x((parse(b)+timedelta(days=1)).isoformat())-xx
    rect(xx,yy-12,ww,24,fill)
    if tag:text(xx+ww/2,yy-10,tag,21,True,'middle','white')

text(22,24,'SME-FraudGuard — Iterations and delivery milestones',34,True)
text(22,70,'Planning baseline · 25 September–6 December 2026',25)
text(22,137,'Iteration / delivery gate',24,True)
for name,a,b in [('SEP','2026-09-25','2026-10-01'),('OCT','2026-10-01','2026-11-01'),('NOV','2026-11-01','2026-12-01'),('DEC','2026-12-01','2026-12-07')]:
    text((x(a)+x(b))/2,113,name,24,True,'middle')
for offset in range(0,span,7):
    day=start+timedelta(days=offset);xx=x(day.isoformat())
    text(xx,151,day.strftime('%d/%m'),21,anchor='middle')
    line(xx,TOP,xx,BOTTOM)
line(RIGHT,TOP,RIGHT,BOTTOM)
coding=x(model['codingStart']);line(coding,TOP,coding,661,'#8895A2',1,True)
label(218,'Preparation (before Review 1)',dates(model['preparation']['start'],model['preparation']['end']))
bar(218,model['preparation']['start'],model['preparation']['end'],'#78838E')
label(272,'Review 1 — construction entry',dates(model['review1']))
diamond(x(model['review1'],True),272)
text(22,311,'CONSTRUCTION · CODING FROM 01 OCT',22,True)
for i,it in enumerate(model['iterations']):
    assert start<=parse(it['start'])<=parse(it['end'])<=end
    if i:assert parse(it['start'])==parse(model['iterations'][i-1]['end'])+timedelta(days=1)
    yy=370+i*55
    if i:
        previous=model['iterations'][i-1]
        xx=x(it['start']);line(xx,yy-55+13,xx,yy-13,BLUE,2)
    label(yy,it['id']+' · '+it['label'],dates(it['start'],it['end'])+' · '+it['workflow'])
    bar(yy,it['start'],it['end'],tag=it['id'])
    diamond(x(it['end'],True),yy,8)
text(22,686,'REPORTS AND RELEASE GATES',22,True)
for i,m in enumerate(model['milestones']):
    assert start<=parse(m['date'])<=end
    yy=738+i*47
    label(yy,m['label'],dates(m['date']))
    diamond(x(m['date'],True),yy)
for yy in [298,670,1090]:line(20,yy,RIGHT,yy)
rect(22,1111,34,15,BLUE);text(66,1107,'Iteration',22)
diamond(231,1119,8);text(250,1107,'Planned demo / deadline',22)
text(580,1107,'Bars include their stated end date.',22)
text(22,1145,'Dates are planning targets, not completion or approval evidence.',22)
text(22,1174,'AI checkpoint: 29 Nov. Supervisor research sign-off date remains unconfirmed.',21)
svg.append('</svg>')
(ROOT/'gantt.svg').write_text('\n'.join(svg),encoding='utf8');im.save(ROOT/'gantt.png',dpi=(180,180))
mmd=['gantt','    title SME-FraudGuard — planned iterations and milestones','    dateFormat YYYY-MM-DD','    axisFormat %d/%m','    tickInterval 1week','    section Preparation',f"    Preparation (no coding) :prep, {model['preparation']['start']}, {(parse(model['preparation']['end'])-parse(model['preparation']['start'])).days+1}d",f"    Review 1 :milestone, review1, {model['review1']}, 0d",'    section Demonstrable increments']
for it in model['iterations']:mmd.append(f"    {it['id']} {it['label']} ({it['workflow']}) :{it['id'].lower()}, {it['start']}, {(parse(it['end'])-parse(it['start'])).days+1}d")
mmd.append('    section Iteration demos')
for it in model['iterations']:mmd.append(f"    Demo {it['id']} :milestone, demo{it['id']}, {it['end']}, 0d")
mmd.append('    section Report and release targets')
for m in model['milestones']:mmd.append(f"    {m['label']} :milestone, {m['id']}, {m['date']}, 0d")
mmd.append('    %% Supervisor research sign-off date is unconfirmed; no dated approval milestone is invented.')
(ROOT/'gantt.mmd').write_text('\n'.join(mmd)+'\n',encoding='utf8')
assert parse(model['codingStart'])>parse(model['review1'])
assert model['iterations'][-1]['end']==model['end']
print('Rendered 6 iterations, 6 demo gates, Review 1 and 8 report/release milestones; all dates end by 6 December.')
