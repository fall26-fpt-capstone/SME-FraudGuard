"""Controlled class layouts and clearly labeled, synthetic UI design plates."""
import importlib.util,json,re,textwrap,math
from pathlib import Path
from html import escape
from PIL import Image,ImageDraw,ImageFont

HERE=Path(__file__).resolve().parent
OUT=HERE/'exports';S=2
route_path=HERE.parents[1]/'report-3-srs/v2/render_layouts.py'
spec=importlib.util.spec_from_file_location('srs_routes',route_path)
router=importlib.util.module_from_spec(spec);spec.loader.exec_module(router)
class Canvas:
    def __init__(self,w,h):
        self.w,self.h=w,h;self.im=Image.new('RGB',(w*S,h*S),'white');self.d=ImageDraw.Draw(self.im)
        self.svg=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">','<rect width="100%" height="100%" fill="white"/>']
    def rect(self,x,y,w,h,fill='white',stroke='#333333'):
        assert 0<=x and 0<=y and x+w<=self.w and y+h<=self.h
        self.d.rectangle((x*S,y*S,(x+w)*S,(y+h)*S),fill=fill,outline=stroke,width=2)
        self.svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}" stroke="{stroke}"/>')
    def text(self,x,y,s,size=20,bold=False,fill='#222222',max_width=None,center=False):
        font=ImageFont.truetype('C:/Windows/Fonts/'+('calibrib.ttf'if bold else'calibri.ttf'),size*S)
        width=self.d.textlength(s,font=font)/S
        assert max_width is None or width<=max_width,(s,width,max_width)
        assert x-(width/2 if center else 0)>=0 and x+(width/2 if center else width)<=self.w,(s,x,width)
        self.d.text((x*S,y*S),s,font=font,fill=fill,anchor='mt'if center else'lt')
        self.svg.append(f'<text x="{x}" y="{y+size*.81}" font-family="Calibri,Arial,sans-serif" font-size="{size}" font-weight="{700 if bold else 400}" text-anchor="{"middle"if center else"start"}" fill="{fill}">{escape(s)}</text>')
    def path(self,points,dashed=False,triangle=False,arrow=True,shape=False):
        assert shape or all(p[0]==q[0]or p[1]==q[1]for p,q in zip(points,points[1:])),points
        if dashed:
            for a,b in zip(points,points[1:]):
                length=abs(b[0]-a[0])+abs(b[1]-a[1]);ux=(b[0]-a[0])/length;uy=(b[1]-a[1])/length
                for at in range(0,int(length),12):
                    last=min(at+7,length);self.d.line(((a[0]+ux*at)*S,(a[1]+uy*at)*S,(a[0]+ux*last)*S,(a[1]+uy*last)*S),fill='#444444',width=3)
        else:self.d.line([(x*S,y*S)for x,y in points],fill='#444444',width=3)
        self.svg.append('<polyline points="'+' '.join(f'{x},{y}'for x,y in points)+'" fill="none" stroke="#444444" stroke-width="1.5"'+(' stroke-dasharray="7 5"'if dashed else'')+'/>')
        if arrow:
            a,b=points[-2:];dx,dy=b[0]-a[0],b[1]-a[1];le=math.hypot(dx,dy);u,v=dx/le,dy/le
            p=[b,(b[0]-u*13-v*6,b[1]-v*13+u*6),(b[0]-u*13+v*6,b[1]-v*13-u*6)]
            self.d.polygon([(x*S,y*S)for x,y in p],fill='white'if triangle else'#444444',outline='#444444',width=2)
            self.svg.append('<polygon points="'+' '.join(f'{x},{y}'for x,y in p)+'" fill="'+('white'if triangle else'#444444')+'" stroke="#444444"/>')
    def save(self,key):
        self.svg.append('</svg>');(OUT/(key+'.svg')).write_text('\n'.join(self.svg),encoding='utf8');self.im.save(OUT/(key+'.png'),dpi=(180,180))

def class_view(key,rows,notes):
    source=(HERE/(key+'.puml')).read_text(encoding='utf8');nodes=[];members={};yy=100
    for pair in rows:
        boxes=[]
        for name in pair:
            m=re.search(r'(class|interface)\s+'+name+r'(?:\s+<<([^>]+)>>)?\s*\{(.*?)\n}',source,re.S)
            if m:
                fields=[];ops=[]
                for line in m[3].splitlines():
                    line=line.strip()
                    if not line:continue
                    target=ops if line.startswith('+')else fields
                    for part in line.split('\\n'):target.extend(textwrap.wrap(part,width=41,break_long_words=False,break_on_hyphens=False))
                stereotype='interface'if m[1]=='interface'else m[2]or'class'
            else:
                assert re.search(r'(class|interface)\s+'+name+r'\b',source),name
                fields=[];ops=[];stereotype='Adapter'
            height=76+max(1,len(fields))*25+max(1,len(ops))*25
            boxes.append((name,fields,ops,stereotype,height))
        for col,(name,fields,ops,stereotype,height)in enumerate(boxes):
            n={'id':name,'kind':'rect','x':35+col*585,'y':yy,'w':485,'h':height}
            nodes.append(n);members[name]=(fields,ops,stereotype)
        yy+=max(b[-1]for b in boxes)+70
    H=yy+len(notes)*60+90;c=Canvas(1140,H)
    title='Core classes — '+('configuration and detection'if key.endswith('detection')else'cases, payment and delivery')
    c.text(570,24,title,27,True,center=True)
    c.text(570,60,'Selected source members; actor/session parameters omitted',21,center=True)
    byid={n['id']:n for n in nodes};used=[];edge_count=0
    for a,real,b in re.findall(r'^(\w+)\s+(\.\.\|>|\.\.>)\s+(\w+)',source,re.M):
        if a not in byid or b not in byid:continue
        pts=router.route(byid[a],byid[b],nodes,c.w,c.h,used)
        assert all(not router.segment_hits(p,q,router.bounds(n))for p,q in zip(pts,pts[1:])for n in nodes if n['id']not in[a,b])
        c.path(pts,True,real=='..|>');used.extend(zip(pts,pts[1:]));edge_count+=1
    for n in nodes:
        x,y,w,h=n['x'],n['y'],n['w'],n['h'];fields,ops,stereotype=members[n['id']]
        c.rect(x,y,w,h)
        c.text(x+w/2,y+9,'«'+stereotype+'»',18,center=True)
        c.text(x+w/2,y+33,n['id'],23,True,max_width=w-16,center=True)
        c.path([(x,y+70),(x+w,y+70)],arrow=False)
        at=y+78
        for line in fields:c.text(x+12,at,line,20,max_width=w-24);at+=25
        at=y+76+max(1,len(fields))*25
        c.path([(x,at-2),(x+w,at-2)],arrow=False)
        for line in ops:c.text(x+12,at+4,line,20,max_width=w-24);at+=25
    for i,note in enumerate(notes):
        y=yy+i*60;c.rect(35,y,1070,50,'#FFF5F0','#888888')
        c.text(49,y+12,note,20,max_width=1042)
    c.text(35,H-53,'Dashed dependency: uses a service/port; hollow triangle: implements an interface.',20)
    c.text(35,H-28,'Cross-module collaborations use the public service contract named in the source.',19)
    c.save(key);print(key,len(nodes),'source classes;',edge_count,'collision-checked straight dependencies')

class_view('class-detection',[
['ConfigurationService','ConfigurationServiceImpl'],['ConfigurationRelease','IngestionServiceImpl'],
['IngestedTransaction','DetectionServiceImpl'],['AiClassifier','HttpAiClassifier']],
['ConfigurationServiceImpl — BR-17–BR-25: typed candidates, isolated tests and exact-revision readiness.',
 'IngestionServiceImpl — BR-35–BR-43: tenant/source identity, validation and duplicate/conflict outcomes.',
 'DetectionServiceImpl — BR-44–BR-52: AI-primary routing, fallback and preserved recovery evidence.'])
class_view('class-cases',[
['InvestigationServiceImpl','InvestigationCase'],['SubscriptionServiceImpl','VnpayGateway'],
['NotificationServiceImpl','EmailDeliveryServiceImpl'],['EmailDispatchScheduler','BusinessMailSender']],
['InvestigationServiceImpl — BR-55–BR-66: eligible links, current assignment and immutable review history.',
 'SubscriptionServiceImpl — BR-26–BR-34: verified, locked and idempotent commercial effects.',
 'EmailDeliveryServiceImpl — BR-69–BR-71: delivery failure never replays the committed business action.'])

def deployment():
    c=Canvas(1240,1540)
    c.text(620,25,'Local deployment — Docker Compose profile',28,True,center=True)
    c.rect(300,82,900,1145,'#FFFFFF','#777777');c.text(750,100,'«device» Local Windows / Docker Desktop host',23,True,center=True)
    c.rect(328,155,842,1044,'#FFFFFF','#888888');c.text(749,170,'«executionEnvironment» Compose: fraudguard-local',22,True,center=True)
    data=[('browser','User workstation','«device»','Web browser',20,155,240,145),
      ('dashboard','dashboard :3000','«executionEnvironment»','Next.js dashboard',350,240,350,130),
      ('landing','landing :3001','«executionEnvironment»','Next.js landing',790,240,350,130),
      ('backend','backend :8080 / JVM','«executionEnvironment»','Spring Boot application',350,480,350,130),
      ('wordpress','wordpress :80','«executionEnvironment»','External: WooCommerce demo',790,480,350,130),
      ('postgres','postgres :5432','«executionEnvironment»','PostgreSQL 16 / V1–V29',350,720,350,130),
      ('ai','ai :8090 / CPU','«executionEnvironment»','Python + pinned model assets',790,720,350,130),
      ('mysql','mysql :3306','«executionEnvironment»','External: merchant database',350,960,350,130),
      ('worker','webhook-worker','«executionEnvironment»','External: WP-CLI helper',790,960,350,130),
      ('providers','Configured external providers','«external environment»','SMTP/TLS · VNPay sandbox · Cloudinary',25,1300,1170,130)]
    nodes=[dict(id=id,kind='rect',x=x,y=y,w=w,h=h)for id,title,kind,artifact,x,y,w,h in data]
    byid={n['id']:n for n in nodes};used=[];rendered=[]
    c.path([(140,300),(140,390),(300,390)],arrow=False)
    c.rect(26,320,225,53,'white','white')
    c.text(138,323,'HTTP loopback',20,center=True)
    c.text(138,348,'3000 / 3001 / 8088',20,center=True)
    edges=[('dashboard','backend','HTTP\nbackend:8080'),('landing','backend','HTTP\nbackend:8080'),('backend','postgres','JDBC\npostgres:5432'),
      ('backend','ai','Private HTTP\nai:8090'),('wordpress','mysql','MySQL :3306'),('worker','mysql','MySQL :3306'),
      ('worker','wordpress','Shared volume\nWP-CLI'),('worker','backend','Signed HTTP\nbackend:8080'),('wordpress','backend','HTTP\n:8080'),
      ('backend','providers','SMTP/TLS\nHTTPS :443')]
    for a,b,label in edges:
        fixed={('backend','ai'):[(700,575),(740,575),(740,655),(965,655),(965,720)],('worker','mysql'):[(965,1090),(965,1150),(525,1150),(525,1090)],('worker','backend'):[(1110,1090),(1110,1210),(280,1210),(280,545),(350,545)]}
        pts=fixed.get((a,b))or router.route(byid[a],byid[b],nodes,c.w,c.h,used)
        assert all(not router.segment_hits(p,q,router.bounds(n))for p,q in zip(pts,pts[1:])for n in nodes if n['id']not in[a,b])
        c.path(pts,arrow=False);used.extend(zip(pts,pts[1:]));rendered.append((a,b,label,pts))
    for id,title,kind,artifact,x,y,w,h in data:
        c.rect(x,y,w,h)
        # A node's offset top/right facets distinguish it from a component rectangle.
        c.path([(x,y),(x+9,y-9),(x+w+9,y-9),(x+w+9,y+h-9),(x+w,y+h)],arrow=False,shape=True)
        c.path([(x+w,y),(x+w+9,y-9)],arrow=False,shape=True)
        c.text(x+w/2,y+12,kind,17,center=True)
        c.text(x+w/2,y+39,title,23,True,center=True,max_width=w-16)
        c.rect(x+14,y+76,w-28,39,'#F7F8FA','#777777')
        c.text(x+w/2,y+77,'«artifact»',13,center=True)
        c.text(x+w/2,y+93,artifact,18,center=True,max_width=w-44)
    labels=[]
    for a,b,label,pts in rendered:
        font=ImageFont.truetype('C:/Windows/Fonts/calibri.ttf',20*S)
        lines=label.split('\n');tw=max(c.d.textlength(s,font=font)/S for s in lines)+12;th=len(lines)*23+8
        choices=[]
        for p,q in sorted(zip(pts,pts[1:]),key=lambda pq:-abs(pq[0][0]-pq[1][0])-abs(pq[0][1]-pq[1][1])):
            for ratio in [.5,.3,.7,.15,.85]:
                xx=p[0]+(q[0]-p[0])*ratio;yy=p[1]+(q[1]-p[1])*ratio
                choices.append((xx,yy))
                choices.extend([(xx,yy-th/2-8),(xx,yy+th/2+8)]if p[1]==q[1]else[(xx+tw/2+8,yy),(xx-tw/2-8,yy)])
        for xx,yy in choices:
            box=(xx-tw/2,yy-th/2,xx+tw/2,yy+th/2)
            if box[0]<10 or box[1]<210 or box[2]>1230 or box[3]>1450:continue
            if any(router.intersects(box,router.bounds(n))for n in nodes)or any(router.intersects(box,z)for z in labels):continue
            if any(router.segment_hits(p,q,box)for aa,bb,ll,other in rendered if other is not pts for p,q in zip(other,other[1:])):continue
            c.rect(box[0],box[1],tw,th,'white','white')
            for k,s in enumerate(lines):c.text(xx,box[1]+4+k*23,s,20,center=True)
            labels.append(box);break
        else:raise AssertionError(('deployment label needs space',a,b,label))
    c.text(28,1463,'Published loopback ports: 3000, 3001, 8080, 8088; DB inspection 5433 -> 5432.',22)
    c.text(28,1493,'AI and MySQL remain private. Public TLS/IPN and hosted production are separate deployment checks.',21)
    c.save('deployment');print('deployment:',len(nodes),'nodes and',len(labels),'collision-checked protocol labels')

deployment()

BG,PANEL,TEXT,MUTED,BLUE='#17181c','#1c1d22','#f5f5f7','#b8bac6','#0071e3'
def ui(key,figure,ids,title,role,rows,states,caption):
    c=Canvas(1400,1070)
    c.text(30,24,ids+' — '+title,30,True)
    c.text(30,66,'Schematic design illustration · synthetic data and states · not a runtime screenshot',23)
    c.rect(30,115,1340,620,BG,'#2c2f3a')
    c.rect(30,115,225,620,PANEL,'#2c2f3a')
    c.text(50,139,'SME-FraudGuard',25,True,TEXT,max_width=185)
    c.text(50,182,role,22,fill=MUTED,max_width=185)
    for i,s in enumerate(['Enterprise','Configuration','Observations','Alerts','Cases','Notifications']):c.text(50,240+i*57,s,24,fill=TEXT,max_width=185)
    c.text(282,143,title,29,True,TEXT,max_width=1050)
    c.text(282,187,'Example Enterprise A · isolated demonstration context',23,fill=MUTED,max_width=1050)
    c.rect(282,235,1060,65,'#172d47','#64b5ff')
    c.text(304,254,rows[0],25,True,TEXT,max_width=1015)
    for i,s in enumerate(rows[1:]):
        y=326+i*57;c.rect(282,y,1060,47,PANEL,'#2c2f3a');c.text(302,y+11,s,24,fill=TEXT,max_width=1015)
    c.rect(1000,654,340,53,BLUE,BLUE)
    c.text(1170,666,'Review current server state',24,True,TEXT,center=True)
    for i,(name,lines)in enumerate(states):
        x=30+i*340;c.rect(x,770,320,215,'#F5F6F8','#CBD0D8')
        c.text(x+16,786,name,25,True,max_width=288)
        at=830
        for line in textwrap.wrap(lines,width=27):c.text(x+16,at,line,23,max_width=288);at+=29
    c.text(30,1013,'Role/object checks are enforced by the backend; visible controls do not grant permission.',24)
    c.save(key)
    return dict(key=key,figure=figure,title=title,slot='3.5',caption=figure+'. '+caption,kind='ui')
ui_models=[
('ui-configuration','Figure 3.5-1','UI-05 / UI-06','Configuration and sample evidence','Assigned Staff',
['Candidate revision 4 · specification revision 2 · not operational',
 'Declared fields and mappings follow the confirmed specification.',
 'Rule: example threshold condition · enabled in this candidate.',
 'Sample run: 3 rows · test-only fixtures · no production records.',
 'Receipt: exact candidate revision and safe result counts.',
 'Next gate: Staff readiness, PA review, then SME acceptance.'],
 [('Empty','Explain required specification and configuration.'),('Loading','Disable duplicate test submission; preserve the revision.'),('Error','Show safe field/test reason; retain no sample plaintext.'),('Ready','Show tested revision; never activate automatically.')],
 'Configuration and sample evidence remain tied to an exact candidate before readiness and acceptance.'),
('ui-observations','Figure 3.5-2','UI-10 / UI-11','Import outcomes and detection','Operator',
['Example CSV: 4 readable rows · controlled synthetic scenario',
 'Accepted: 2  |  Duplicate: 1  |  Conflict: 0  |  Invalid: 1',
 'OBS-EX-01  |  accepted  |  Rule  |  matched condition retained',
 'OBS-EX-02  |  accepted  |  AI  |  Anomaly and model version',
 'OBS-EX-03  |  equivalent duplicate  |  prior outcome reused',
 'OBS-EX-04  |  invalid value  |  no fabricated Normal result'],
 [('Empty','Distinguish no observations from no alerts.'),('Loading','Show bounded import progress; invent no outcome.'),('Error','Separate file/row failure from unavailable detection.'),('Ready','Reconcile row counts; label Rule, AI or Fallback.')],
 'Import outcomes reconcile every row while detection source and failures remain distinct.'),
('ui-investigation','Figure 3.5-3','UI-12 / UI-13','Case report and Operator review','Operator review',
['CASE-EX-01 · Pending Review · synthetic scenario',
 'Linked signals: AI-EX-01 and AI-EX-02 · same enterprise.',
 'Current handler: assigned Investigator · current permissions.',
 'Submitted report version 2 · prior versions retained.',
 'Proposed conclusion: Abnormal but legitimate.',
 'Operator action: return for work or confirm permitted closure.'],
 [('Empty','Explain case eligibility and assignment requirements.'),('Loading','Prevent repeated report or review submission.'),('Error','Preserve unsent work; refresh stale permissions/version.'),('Ready','Use server-confirmed lifecycle; retain report versions.')],
 'Assigned work and immutable submissions support an explicit Operator decision instead of automatic closure.')]
manifest=json.loads((HERE/'manifest.json').read_text(encoding='utf8'))
manifest=[m for m in manifest if m['kind']!='ui']+[ui(*x)for x in ui_models]
(HERE/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf8')
print('Rendered three labeled UI design plates with empty/loading/error/ready behavior.')
