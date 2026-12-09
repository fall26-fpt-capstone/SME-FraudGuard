"""Render controlled SRS layouts as PNG, SVG and editable draw.io.

Flow connectors are orthogonal; use-case associations use short direct segments.
The authoritative shapes, labels and relationships are defined in layouts.json.
"""
from pathlib import Path
from html import escape
import json
import math
import heapq
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'exports'
SCALE = 2
FONT_DIR = Path('C:/Windows/Fonts')


def font(size, bold=False):
    return ImageFont.truetype(str(FONT_DIR / ('calibrib.ttf' if bold else 'calibri.ttf')), size*SCALE)


def intersects(a, b, inset=0):
    return max(a[0]+inset,b[0]+inset) < min(a[2]-inset,b[2]-inset) and max(a[1]+inset,b[1]+inset) < min(a[3]-inset,b[3]-inset)


def segment_hits(p, q, box):
    x,y,z,w = box
    if p[0] == q[0]:
        return x < p[0] < z and max(min(p[1],q[1]),y) < min(max(p[1],q[1]),w)
    if p[1] == q[1]:
        return y < p[1] < w and max(min(p[0],q[0]),x) < min(max(p[0],q[0]),z)
    lo,hi=0.0,1.0
    for start,delta,minimum,maximum in [(p[0],q[0]-p[0],x,z),(p[1],q[1]-p[1],y,w)]:
        enter,leave=sorted(((minimum-start)/delta,(maximum-start)/delta))
        lo,hi=max(lo,enter),min(hi,leave)
    return lo < hi and hi > 0 and lo < 1


def bounds(n):
    return n['x'],n['y'],n['x']+n['w'],n['y']+n['h']


def ports(n):
    x,y,z,w = bounds(n)
    if n['kind'] == 'actor':
        return [(x+n['w']/2-22,y+35),(x+n['w']/2+22,y+35)]
    return [(x,(y+w)/2),(z,(y+w)/2),((x+z)/2,y),((x+z)/2,w)]


def route(a, b, nodes, width, height, used, obstacles=()):
    """A small rectilinear visibility grid; reuse/crossing costs separate associations."""
    choices = [(abs(p[0]-q[0])+abs(p[1]-q[1]),p,q) for p in ports(a) for q in ports(b)]
    # A goal reached from the actor's side avoids passing through other use cases.
    _, start, end = min(choices)
    actor_stub = None
    if a['kind'] == 'actor':
        actor_stub = start
        start = (a['x']+a['w']+18 if end[0]>a['x']+a['w']/2 else a['x']-18, start[1])
    blocked = [(x-8,y-8,z+8,w+8) for n in nodes if n['id'] != b['id'] and (n['id'] != a['id'] or actor_stub) for x,y,z,w in [bounds(n)]] + list(obstacles)
    xs = sorted({20,width-20,start[0],end[0],*[v for n in nodes for v in (n['x']-18,n['x']+n['w']+18)],*[v for box in obstacles for v in (box[0]-12,box[2]+12)]})
    ys = sorted({80,height-30,start[1],end[1],*[v for n in nodes for v in (n['y']-18,n['y']+n['h']+18)],*[v for box in obstacles for v in (box[1]-12,box[3]+12)]})
    xs = [v for v in xs if 15 <= v <= width-15]
    ys = [v for v in ys if 60 <= v <= height-15]
    xi,yi = {v:i for i,v in enumerate(xs)},{v:i for i,v in enumerate(ys)}
    queue = [(0,0,start,0)]
    costs,prev = {(start,0):0},{}
    final = None
    clear_cache = {}
    while queue:
        _,cost,p,direction = heapq.heappop(queue)
        if cost != costs.get((p,direction)):
            continue
        if p == end:
            final = (p,direction)
            break
        i,j = xi[p[0]],yi[p[1]]
        options = []
        if i: options.append(((xs[i-1],p[1]),1))
        if i+1<len(xs): options.append(((xs[i+1],p[1]),1))
        if j: options.append(((p[0],ys[j-1]),2))
        if j+1<len(ys): options.append(((p[0],ys[j+1]),2))
        for q,d in options:
            key = tuple(sorted((p,q)))
            if key not in clear_cache:
                clear_cache[key] = not any(segment_hits(p,q,box) for box in blocked)
            if not clear_cache[key]: continue
            shared = sum(1 for v,w in used if (p[0]==q[0]==v[0]==w[0] and max(min(p[1],q[1]),min(v[1],w[1])) < min(max(p[1],q[1]),max(v[1],w[1]))) or (p[1]==q[1]==v[1]==w[1] and max(min(p[0],q[0]),min(v[0],w[0])) < min(max(p[0],q[0]),max(v[0],w[0]))))
            new = cost+abs(p[0]-q[0])+abs(p[1]-q[1])+(28 if direction and d!=direction else 0)+shared*100
            state = (q,d)
            if new < costs.get(state,float('inf')):
                costs[state],prev[state] = new,(p,direction)
                heapq.heappush(queue,(new+abs(q[0]-end[0])+abs(q[1]-end[1]),new,q,d))
    assert final, (a['id'],b['id'],'no clear orthogonal route')
    pts=[]
    while final:
        pts.append(final[0]); final=prev.get(final)
    pts.reverse()
    result=[pts[0]]
    for i in range(1,len(pts)-1):
        if (pts[i-1][0]==pts[i][0]==pts[i+1][0]) or (pts[i-1][1]==pts[i][1]==pts[i+1][1]): continue
        result.append(pts[i])
    result.append(pts[-1])
    if actor_stub:
        result.insert(0,actor_stub)
    return result


def text_size(text, size):
    lines=text.split('\n')
    return max(font(size).getlength(s)/SCALE for s in lines)+12, len(lines)*(size+4)+8


def render(model):
    key,width,height = model['key'],model['width'],model['height']
    nodes=model['nodes']; by_id={n['id']:n for n in nodes}
    assert len(by_id)==len(nodes)
    if key.startswith('activity-'):
        flow_nodes={n['id']:n for n in nodes if n['kind']!='note'}
        outgoing={id:[e for e in model['edges'] if e['from']==id] for id in flow_nodes}
        incoming={id:[e for e in model['edges'] if e['to']==id] for id in flow_nodes}
        initial=[id for id,n in flow_nodes.items() if n['kind']=='initial']
        assert len(initial)==1, (key,'one initial node required')
        for id,n in flow_nodes.items():
            if n['kind']=='final': assert not outgoing[id], (key,id,'final node has an outgoing edge')
            elif n['kind']=='diamond':
                assert len(outgoing[id])>=2 and all(e.get('label') for e in outgoing[id]), (key,id,'decision guards missing')
            else: assert len(outgoing[id])==1, (key,id,'activity control flow must have one successor')
            if len(incoming[id])>1: assert n['kind']=='merge', (key,id,'alternative inputs require an explicit merge')
        reached=set(); pending=initial[:]
        while pending:
            id=pending.pop()
            if id in reached: continue
            reached.add(id); pending.extend(e['to'] for e in outgoing[id])
        assert reached==set(flow_nodes), (key,'unreachable activity nodes',set(flow_nodes)-reached)
        endings={id for id,n in flow_nodes.items() if n['kind']=='final'}
        can_finish=set(endings)
        while True:
            expanded=can_finish|{id for id in flow_nodes if any(e['to'] in can_finish for e in outgoing[id])}
            if expanded==can_finish: break
            can_finish=expanded
        assert can_finish==set(flow_nodes), (key,'activity path cannot reach an ending')
    for i,a in enumerate(nodes):
        assert 0<=a['x'] and 60<=a['y'] and a['x']+a['w']<=width and a['y']+a['h']<=height, a
        for b in nodes[i+1:]: assert not intersects(bounds(a),bounds(b)), (key,a['id'],b['id'],'overlap')
        if a['kind'] not in ('actor','initial','final','merge'):
            tw,th=text_size(a['text'],a.get('font',20))
            allowance=.78 if a['kind']=='ellipse' else .60 if a['kind']=='diamond' else .9
            assert tw <= a['w']*allowance and th<=a['h']*.85, (key,a['id'],'text does not fit',tw,th)
    edges=[]; used=[]
    for e in model['edges']:
        assert e['from'] in by_id and e['to'] in by_id
        if model.get('directAssociations'):
            a,b=by_id[e['from']],by_id[e['to']]
            left=a['x']<b['x']
            chest=a['y']+35
            start=(a['x']+a['w']/2+(22 if left else -22),chest)
            outside=(a['x']+a['w']+18 if left else a['x']-18,chest)
            end=(b['x'] if left else b['x']+b['w'],b['y']+b['h']/2)
            pts=[start,outside,end]
        else:
            pts=e.get('points') or route(by_id[e['from']],by_id[e['to']],nodes,width,height,used)
        for segment_index,(p,q) in enumerate(zip(pts,pts[1:])):
            assert model.get('directAssociations') or p[0]==q[0] or p[1]==q[1], (key,'non-orthogonal connector',e)
            assert not any(segment_hits(p,q,bounds(n)) for n in nodes if n['id'] not in (e['from'],e['to'])), (key,'connector crosses node',e)
            source=by_id[e['from']]
            if source['kind']=='actor' and segment_index>0:
                assert not segment_hits(p,q,bounds(source)), (key,'connector crosses its actor label',e)
        edges.append(dict(e,points=pts)); used.extend(zip(pts,pts[1:]))
    labels=[]
    for e in edges:
        if not e.get('label'): continue
        size=e.get('labelFont',16); tw,th=text_size(e['label'],size)
        candidates=[]
        if 'labelAt' in e: candidates=[e['labelAt']]
        else:
            for p,q in sorted(zip(e['points'],e['points'][1:]),key=lambda pq:-abs(pq[0][0]-pq[1][0])-abs(pq[0][1]-pq[1][1])):
                for ratio in (.5,.3,.7,.15,.85):
                    x=p[0]+(q[0]-p[0])*ratio; y=p[1]+(q[1]-p[1])*ratio
                    if p[0]==q[0]: candidates.extend([(x+tw/2+10,y),(x-tw/2-10,y)])
                    else: candidates.extend([(x,y-th/2-9),(x,y+th/2+9)])
            if not candidates:
                raise AssertionError((key,'label has no connector',e))
            nearby=[]
            for x in range(20,int(width)-20,10):
                for y in range(80,int(height)-20,10):
                    distance=min(math.hypot(x-max(min(x,max(p[0],q[0])),min(p[0],q[0])),y-max(min(y,max(p[1],q[1])),min(p[1],q[1]))) for p,q in zip(e['points'],e['points'][1:]))
                    if distance<=70: nearby.append((distance,x,y))
            candidates.extend((x,y) for _,x,y in sorted(nearby))
        for x,y in candidates:
            box=(x-tw/2,y-th/2,x+tw/2,y+th/2)
            if box[0]<5 or box[1]<62 or box[2]>width-5 or box[3]>height-5: continue
            if any(intersects(box,bounds(n)) for n in nodes): continue
            if any(intersects(box,l['box']) for l in labels): continue
            if any(segment_hits(p,q,box) for other in edges if other is not e for p,q in zip(other['points'],other['points'][1:])): continue
            labels.append(dict(text=e['label'],x=x,y=y,size=size,box=box)); break
        else: raise AssertionError((key,'no collision-free label position',e))
    im=Image.new('RGB',(width*SCALE,height*SCALE),'white'); draw=ImageDraw.Draw(im)
    svg=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}"><rect width="100%" height="100%" fill="white"/>']
    mx=ET.Element('mxfile',host='app.diagrams.net'); dg=ET.SubElement(mx,'diagram',name=model['title']); graph=ET.SubElement(dg,'mxGraphModel',page='1',pageWidth=str(width),pageHeight=str(height)); rt=ET.SubElement(graph,'root'); ET.SubElement(rt,'mxCell',id='0'); ET.SubElement(rt,'mxCell',id='1',parent='0')
    def cell(cid,value,x,y,w,h,style,size=20):
        c=ET.SubElement(rt,'mxCell',id=cid,value=value,vertex='1',parent='1',style=style+f'fontFamily=Calibri;fontSize={size};whiteSpace=wrap;html=0;'); ET.SubElement(c,'mxGeometry',x=str(x),y=str(y),width=str(w),height=str(h),**{'as':'geometry'})
    def text(cx,cy,value,size=20,bold=False):
        lines=value.split('\n'); gap=size+4; top=cy-len(lines)*gap/2
        for i,line in enumerate(lines):
            draw.text((cx*SCALE,(top+i*gap)*SCALE),line,font=font(size,bold),fill='#222222',anchor='mt')
            svg.append(f'<text x="{cx}" y="{top+i*gap+size*.82}" text-anchor="middle" font-family="Calibri,Arial,sans-serif" font-size="{size}" font-weight="{700 if bold else 400}">{escape(line)}</text>')
    text(width/2,30,model['title'],24,True)
    cell('title',model['title'],0,10,width,42,'text;align=center;fontStyle=1;')
    for i,box in enumerate(model.get('frames',[])):
        x,y,w,h=box['x'],box['y'],box['w'],box['h']; draw.rectangle((x*SCALE,y*SCALE,(x+w)*SCALE,(y+h)*SCALE),outline='#777777',width=2)
        svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="none" stroke="#777"/>'); text(x+w/2,y+22,box['text'],20,True)
        cell('frame'+str(i),box['text'],x,y,w,h,'rounded=0;fillColor=none;verticalAlign=top;spacingTop=10;')
    for i,e in enumerate(edges):
        pts=e['points']; xy=[(int(x*SCALE),int(y*SCALE)) for x,y in pts]; draw.line(xy,fill='#444444',width=3)
        svg.append('<polyline points="'+' '.join(f'{x},{y}' for x,y in pts)+'" fill="none" stroke="#444" stroke-width="1.5"/>')
        if e.get('arrow',True):
            a,b=pts[-2:]; dx,dy=b[0]-a[0],b[1]-a[1]; length=math.hypot(dx,dy); ux,uy=dx/length,dy/length
            tri=[b,(b[0]-ux*10-uy*4,b[1]-uy*10+ux*4),(b[0]-ux*10+uy*4,b[1]-uy*10-ux*4)]; draw.polygon([(x*SCALE,y*SCALE) for x,y in tri],fill='#444444'); svg.append('<polygon points="'+' '.join(f'{x},{y}' for x,y in tri)+'" fill="#444"/>')
        a,b=by_id[e['from']],by_id[e['to']]
        anchors=f"exitX={(pts[0][0]-a['x'])/a['w']};exitY={(pts[0][1]-a['y'])/a['h']};entryX={(pts[-1][0]-b['x'])/b['w']};entryY={(pts[-1][1]-b['y'])/b['h']};exitPerimeter=0;entryPerimeter=0;"
        c=ET.SubElement(rt,'mxCell',id='edge'+str(i),edge='1',parent='1',source=e['from'],target=e['to'],style='endArrow='+('block;' if e.get('arrow',True) else 'none;')+'rounded=0;curved=0;strokeColor=#444444;'+anchors); geo=ET.SubElement(c,'mxGeometry',relative='1',**{'as':'geometry'}); ET.SubElement(geo,'mxPoint',x=str(pts[0][0]),y=str(pts[0][1]),**{'as':'sourcePoint'}); ET.SubElement(geo,'mxPoint',x=str(pts[-1][0]),y=str(pts[-1][1]),**{'as':'targetPoint'}); arr=ET.SubElement(geo,'Array',**{'as':'points'}); [ET.SubElement(arr,'mxPoint',x=str(x),y=str(y)) for x,y in pts[1:-1]]
    for n in nodes:
        x,y,w,h=n['x'],n['y'],n['w'],n['h']; box=(x*SCALE,y*SCALE,(x+w)*SCALE,(y+h)*SCALE); kind=n['kind']; style='fillColor=#FFFFFF;strokeColor=#333333;strokeWidth=1.5;'
        if kind=='actor':
            cx=x+w/2; draw.ellipse(((cx-9)*SCALE,(y+1)*SCALE,(cx+9)*SCALE,(y+19)*SCALE),outline='#333333',width=3); svg.append(f'<circle cx="{cx}" cy="{y+10}" r="9" fill="white" stroke="#333" stroke-width="1.5"/>')
            for p,q in [((cx,y+19),(cx,y+50)),((cx-22,y+35),(cx+22,y+35)),((cx,y+50),(cx-18,y+72)),((cx,y+50),(cx+18,y+72))]: draw.line([(p[0]*SCALE,p[1]*SCALE),(q[0]*SCALE,q[1]*SCALE)],fill='#333333',width=3); svg.append(f'<line x1="{p[0]}" y1="{p[1]}" x2="{q[0]}" y2="{q[1]}" stroke="#333" stroke-width="1.5"/>')
            text(cx,y+91+(len(n['text'].split('\n'))-1)*11,n['text'],n.get('font',18)); style+='shape=umlActor;'
        elif kind in ('initial','final'):
            draw.ellipse(box,fill='white' if kind=='final' else '#222222',outline='#222222',width=3); svg.append(f'<ellipse cx="{x+w/2}" cy="{y+h/2}" rx="{w/2}" ry="{h/2}" fill="'+('white' if kind=='final' else '#222')+'" stroke="#222" stroke-width="1.5"/>')
            if kind=='final': draw.ellipse(((x+5)*SCALE,(y+5)*SCALE,(x+w-5)*SCALE,(y+h-5)*SCALE),fill='#222222'); svg.append(f'<circle cx="{x+w/2}" cy="{y+h/2}" r="{w/2-5}" fill="#222"/>')
            style+='ellipse;fillColor='+('#FFFFFF;' if kind=='final' else '#222222;')
        else:
            if kind=='ellipse': draw.ellipse(box,fill='white',outline='#333333',width=3); svg.append(f'<ellipse cx="{x+w/2}" cy="{y+h/2}" rx="{w/2}" ry="{h/2}" fill="white" stroke="#333" stroke-width="1.5"/>'); style+='ellipse;'
            elif kind in ('diamond','merge'):
                poly=[(x+w/2,y),(x+w,y+h/2),(x+w/2,y+h),(x,y+h/2)]; draw.polygon([(a*SCALE,b*SCALE) for a,b in poly],fill='white',outline='#333333',width=3); svg.append('<polygon points="'+' '.join(f'{a},{b}' for a,b in poly)+'" fill="white" stroke="#333" stroke-width="1.5"/>'); style+='rhombus;'
            else: draw.rounded_rectangle(box,radius=10*SCALE,fill='white',outline='#333333',width=3); svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="white" stroke="#333" stroke-width="1.5"/>'); style+='rounded=1;'
            text(x+w/2,y+h/2,n['text'],n.get('font',20))
        cell(n['id'],n.get('text',''),x,y,w,h,style,n.get('font',20))
        if kind=='final': cell(n['id']+'-inner','',x+5,y+5,w-10,h-10,'ellipse;fillColor=#222222;strokeColor=#222222;')
    for i,l in enumerate(labels):
        x,y,z,w=l['box']; draw.rectangle((x*SCALE,y*SCALE,z*SCALE,w*SCALE),fill='white'); svg.append(f'<rect x="{x}" y="{y}" width="{z-x}" height="{w-y}" fill="white"/>'); text(l['x'],l['y'],l['text'],l['size']); cell('label'+str(i),l['text'],x,y,z-x,w-y,'text;align=center;fillColor=#FFFFFF;strokeColor=none;',l['size'])
    svg.append('</svg>'); OUT.mkdir(exist_ok=True)
    im.save(OUT/(key+'.png'),dpi=(180,180)); (OUT/(key+'.svg')).write_text('\n'.join(svg),encoding='utf-8'); ET.ElementTree(mx).write(ROOT/(key+'.drawio'),encoding='utf-8',xml_declaration=True)
    print(f'{key}: {len(nodes)} nodes, {len(edges)} straight connectors, {len(labels)} clear labels')



if __name__=='__main__':
    for model in json.loads((ROOT/'layouts.json').read_text(encoding='utf-8')):
        render(model)
