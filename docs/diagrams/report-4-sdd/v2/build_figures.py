"""Build the current SDD views from named contracts and migration evidence."""
from pathlib import Path
import json,re,hashlib,textwrap

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[3]
INV=ROOT/'docs/02_Reports/Report4_SDD/generated/source-inventory.json'
inventory=json.loads(INV.read_text(encoding='utf8'))
classes={c['name']:c for c in inventory['classes']}
manifest=[{'key': 'component', 'figure': 'Figure 1.1-1', 'title': 'System architecture and intended hosted technology profile', 'slot': '1.1', 'caption': 'Figure 1.1-1. SME-FraudGuard system architecture and intended hosted technology profile.', 'kind': 'architecture', 'width': 3000, 'height': 2250}]
STYLE='''skinparam backgroundColor white
skinparam defaultFontName Calibri
skinparam defaultFontSize 20
skinparam shadowing false
skinparam roundcorner 0
skinparam linetype ortho
skinparam nodesep 45
skinparam ranksep 60
skinparam ArrowColor #333333
skinparam ArrowFontSize 17
skinparam BorderColor #333333
skinparam classAttributeIconSize 0
skinparam classBackgroundColor white
skinparam classBorderColor #333333
skinparam componentStyle uml2
skinparam componentBackgroundColor white
skinparam packageBackgroundColor white
skinparam packageBorderColor #777777
skinparam noteBackgroundColor #FFF5F0
skinparam noteBorderColor #777777
skinparam noteFontSize 17
skinparam titleFontSize 25
hide empty members
'''
def put(key,figure,title,body,slot,caption,kind):
    if kind=='deployment':body=re.sub(r'\{ (artifact[^\n]+?) \}',r'{\n \1\n}',body)
    if kind=='class':
        def source_members(match):
            declaration,name,old=match.groups();source=require(name)
            fields=dict((n,t.strip())for t,n in re.findall(r'private\s+(?:final\s+)?([\w<>.,? \[\]]+?)\s+(\w+)\s*[;=]',source))
            out=[]
            for field in re.findall(r'^\s*-(\w+):',old,re.M):
                if field in fields:out.append(' -'+field+': '+fields[field])
            for method in re.findall(r'^\s*\+(\w+)\(',old,re.M):
                signature=re.search(r'(?:public\s+|\n\s*)([\w<>.,?\[\]]+)\s+'+method+r'\s*\(([^)]*)\)',source,re.S)
                assert signature,(name,method)
                args=[];arguments=[];depth=0;at=0
                for pos,char in enumerate(signature[2]):
                    depth+=(char=='<')-(char=='>')
                    if char==',' and depth==0:arguments.append(signature[2][at:pos]);at=pos+1
                arguments.append(signature[2][at:])
                for argument in arguments:
                    argument=argument.strip()
                    if not argument:continue
                    typ,param=argument.rsplit(None,1)
                    if param not in ['actor','session']:args.append(param+': '+typ)
                label='+'+method+'('+', '.join(args)+'): '+signature[1]
                out.append(' '+'\\n'.join(textwrap.wrap(label,width=62,break_long_words=False,break_on_hyphens=False)))
            return declaration+'\n'+'\n'.join(out)+'\n}'
        body=re.sub(r'((?:class|interface)\s+(\w+)[^{\n]*\{)(.*?)\n}',source_members,body,flags=re.S)
        body+='\nnote bottom\nCommon actor/session parameters are omitted from operation labels; source interfaces retain complete signatures.\nend note\n'
    if kind=='algorithm':
        body='skinparam conditionStyle InsideDiamond\n'+body
        body=re.sub(r':([^;]+);',lambda m:':'+textwrap.fill(m[1],width=36,break_long_words=False)+';',body)
        body=re.sub(r'if \(([^\n]+)\) then',lambda m:'if ('+'\\n'.join(textwrap.wrap(m[1],width=35,break_long_words=False))+') then',body)
    (HERE/(key+'.puml')).write_text('@startuml\n'+STYLE+'title '+title+'\n'+body+'\n@enduml\n',encoding='utf8')
    manifest.append(dict(key=key,figure=figure,title=title,slot=slot,caption=figure+'. '+caption,kind=kind))
def require(name,*methods):
    assert name in classes,name
    text=(ROOT/classes[name]['path']).read_text(encoding='utf8')
    for method in methods:assert re.search(r'\b'+re.escape(method)+r'\s*\(',text),(name,method)
    return text

put('deployment','Figure 1.2-1','Local Docker deployment profile',r'''
node "User workstation" <<device>> as Client {
 node "Web browser" <<executionEnvironment>> as Browser
}
node "Local demonstration host — Windows / Docker Desktop" <<device>> as Host {
 node "Docker Compose · fraudguard-local" <<executionEnvironment>> as Docker {
  node "dashboard :3000" <<executionEnvironment>> as Web { artifact "Next.js dashboard" as Next }
  node "landing :3001" <<executionEnvironment>> as Land { artifact "Next.js landing" as LP }
  node "backend :8080\nJava 21 JVM" <<executionEnvironment>> as API { artifact "Spring Boot application" as Jar }
  node "ai :8090\nPython CPU runtime" <<executionEnvironment>> as AI { artifact "server.py + model.py\nPinned weights/config (read-only)" as Model }
  node "postgres :5432" <<executionEnvironment>> as PG { artifact "PostgreSQL 16 data\nFlyway V1–V29" as SQL }
  node "External sales demo (same host, separate product)" <<executionEnvironment>> {
   node "wordpress :80" <<executionEnvironment>> as WP { artifact "WooCommerce demo store" }
   node "mysql :3306" <<executionEnvironment>> as MySQL { artifact "Merchant data" }
   node "webhook-worker" <<executionEnvironment>> as Worker { artifact "Merchant delivery helper" }
  }
 }
}
node "Configured external providers" <<executionEnvironment>> as Ext {
 artifact "SMTP/TLS · VNPay sandbox · Cloudinary" as Services
}
Browser -- Web : HTTP 127.0.0.1:3000
Browser -- Land : HTTP 127.0.0.1:3001
Browser -- WP : HTTP 127.0.0.1:8088
Web -- API : HTTP backend:8080
Land -- API : HTTP backend:8080
API -- AI : private HTTP ai:8090
API -- PG : JDBC postgres:5432
WP -- MySQL : MySQL mysql:3306
Worker -- WP : shared WordPress volume\nWP-CLI jobs
Worker -- MySQL : MySQL mysql:3306
Worker -- API : signed HTTP order delivery\nbackend:8080
WP -- API : HTTP checkout setup / probe\nbackend:8080
API -- Ext : configured SMTP/TLS / HTTPS 443
note bottom of Docker
 Published DB inspection: 127.0.0.1:5433 -> postgres:5432.
 Backend inspection: 127.0.0.1:8080; model/MySQL ports stay private.
 Bind mounts and named volumes retain local state; no production SLA.
 Public VNPay IPN/TLS routing is not proved by localhost setup.
 Hosted AWS/Cloudflare/Neon design is a separate, unconfirmed deployment profile.
end note
''','1.2','The local Compose profile separates application runtimes, private data services and the external merchant demonstration.','deployment')

def conceptual(key,fig,title,entities,relations,notes):
    body=[]
    for alias,name in entities:body.append(f'entity "{name}" as {alias}')
    for a,card,b,label in relations:body.append(f'{a} {card} {b} : {label}')
    body.append('note bottom\n'+notes+'\nend note')
    put(key,fig,title,'\n'.join(body),'2.1',notes.split('\n')[0],'conceptual')
conceptual('concept-setup','Figure 2.1-1a','Conceptual view — customer preparation and plans',[
('Enterprise','Enterprise'),('User','User account'),('Spec','Specification'),('Document','Specification document'),('Config','Detection configuration'),('Rule','Rule'),('Test','Sample test'),('Release','Configuration release'),('Decision','Handover decision'),('Offer','Plan offer'),('Purchase','Purchase'),('Term','Subscription term')],[
('Enterprise','||--o{','User','has customer members'),('User','}o--o{','Enterprise','Staff serves'),('Enterprise','||--o|','Spec','confirms current'),('Spec','||--o{','Document','is supported by'),('Enterprise','||--o|','Config','prepares'),('Config','||--o{','Rule','defines'),('Config','||--o{','Test','is checked by'),('Config','||--o{','Release','publishes immutable'),('Release','||--o{','Decision','is reviewed through'),('Enterprise','||--o{','Purchase','requests'),('Offer','||--o{','Purchase','defines snapshotted terms for'),('Enterprise','||--o{','Term','retains')],
'Customer preparation and commercial terms are distinct business concepts.\nPlatform accounts have no customer ownership. Staff assignment is many-to-many.\nSpecification, rules and tests do not create production records or start a term.')
conceptual('concept-detection','Figure 2.1-1b','Conceptual view — observations and detection',[
('Enterprise','Enterprise'),('Batch','Import batch'),('Observation','Observation'),('Release','Configuration release'),('Attempt','Detection attempt'),('Alert','Alert')],[
('Enterprise','||--o{','Batch','submits'),('Enterprise','||--o{','Observation','owns'),('Batch','|o--o{','Observation','accepts valid rows as'),('Release','||--o{','Observation','governs'),('Observation','||--o{','Attempt','retains evaluation history'),('Observation','||--o{','Alert','may raise'),('Attempt','||--o{','Alert','provides retained provenance for')],
'Accepted observations retain configuration and detection provenance.\nA newly accepted record has an initial attempt; recovery can append attempts.\nNormal creates no new alert. File row outcomes also include duplicate, conflict and invalid.')
conceptual('concept-cases','Figure 2.1-1c','Conceptual view — investigation and retained outcomes',[
('Enterprise','Enterprise'),('User','User account'),('Alert','Alert'),('Case','Investigation case'),('Report','Investigation report'),('Generated','Generated report'),('Notice','Notification'),('Audit','Audit event')],[
('Enterprise','||--o{','Case','owns'),('Case','|o--|{','Alert','links eligible AI signals'),('User','|o--o{','Case','is current handler of'),('Case','||--o{','Report','retains immutable submissions'),('Enterprise','||--o{','Generated','requests authorized'),('User','||--o{','Notice','receives relevant'),('Enterprise','|o--o{','Audit','has scoped action history')],
'Cases retain human findings and reports without converting anomaly into proven fraud.\nOnly same-enterprise eligible AI Alerts may join a case; each alert joins at most one.\nThe current handler and object/field permissions govern access independently of notices.')

# Derive key-focused logical views from actual CREATE/ALTER migration declarations.
tables={}; foreign=[]
def pieces(s):
    depth=0;start=0;out=[]
    for i,c in enumerate(s):
        if c=='(':depth+=1
        if c==')':depth-=1
        if c==',' and depth==0:out.append(s[start:i].strip());start=i+1
    return out+[s[start:].strip()]
for m in inventory['migrations']:
    sql=(ROOT/m['file']).read_text(encoding='utf8')
    sql=re.sub(r'--[^\n]*','',sql)
    for match in re.finditer(r'CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+)\s*\(',sql,re.I):
        start=match.end();depth=1;i=start
        while depth:
            depth+=(sql[i]=='(')-(sql[i]==')');i+=1
        name=match.group(1);cols=[];constraints=[]
        for part in pieces(sql[start:i-1]):
            if re.match(r'(?:CONSTRAINT|PRIMARY|UNIQUE|CHECK|FOREIGN)\b',part,re.I):constraints.append(part);continue
            cm=re.match(r'(\w+)\s+([\w]+(?:\s*\([^)]*\))?(?:\[\])?)(.*)',part,re.S)
            if cm:cols.append({'name':cm[1],'type':cm[2].strip(),'definition':part,'tail':cm[3]})
        tables[name]={'columns':cols,'constraints':constraints,'source':m['file']}
    for stmt in sql.split(';'):
        am=re.search(r'ALTER\s+TABLE\s+(\w+)\s+(.*)',stmt,re.I|re.S)
        if not am or am[1] not in tables:continue
        for part in pieces(am[2]):
            ac=re.match(r'ADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?(\w+)\s+([\w]+(?:\s*\([^)]*\))?)(.*)',part,re.I|re.S)
            if ac and ac[1].upper() not in ['CONSTRAINT','FOREIGN','UNIQUE','CHECK','PRIMARY']:
                if not any(c['name']==ac[1]for c in tables[am[1]]['columns']):tables[am[1]]['columns'].append({'name':ac[1],'type':ac[2].strip(),'definition':part,'tail':ac[3]})
            else:tables[am[1]]['constraints'].append(part)
for name,table in tables.items():
    for c in table['columns']:
        fk=re.search(r'REFERENCES\s+(\w+)\s*\(([^)]+)\)',c['tail'],re.I)
        if fk:foreign.append((name,c['name'],fk[1],fk[2]))
    for s in table['constraints']:
        fk=re.search(r'FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+(\w+)\s*\(([^)]+)\)',s,re.I)
        if fk:foreign.append((name,fk[1].strip(),fk[2],fk[3]))
groups=[
('logical-identity','Figure 2.2-1a','Identity and credential history',['auth_accounts','auth_sessions','auth_account_events','auth_password_resets','auth_recovery_events','auth_recovery_mail']),
('logical-onboarding','Figure 2.2-1b','Enterprise preparation and handover',['workspaces','consultation_requests','workspace_staff_assignments','workspace_specifications','onboarding_documents','workspace_history','workspace_handovers']),
('logical-commercial','Figure 2.2-1c','Offers, purchases and entitlement',['workspace_plan_allocations','subscription_plan_offers','subscription_plan_offer_history','subscription_purchases','subscription_terms','subscription_events']),
('logical-configuration','Figure 2.2-2a','Versioned configuration and application',['configuration_drafts','configuration_releases','configuration_tests','configuration_events','configuration_applications','configuration_application_events','operating_configurations','rule_library_entries']),
('logical-ingestion','Figure 2.2-2b','Accepted input and file outcomes',['ingestion_keys','ingested_transactions','ingestion_imports','ingestion_events','sandbox_webhook_receipts']),
('logical-detection','Figure 2.2-2c','Attempts, alerts and AI controls',['detection_attempts','detection_alerts','alert_review_events','ai_connection_settings','ai_connection_events']),
('logical-investigation','Figure 2.2-3a','Investigation lifecycle and reports',['investigation_cases','investigation_case_alerts','investigation_reports','investigation_events']),
('logical-reporting','Figure 2.2-3b','Reporting, notices, audit and field access',['generated_reports','user_notifications','notification_email_deliveries','audit_events','member_field_permissions'])
]
mapped={c['table']for c in classes.values()if c['table']}
assert {t for *_,names in groups for t in names}==mapped
for key,fig,title,names in groups:
    body=['hide circle','skinparam nodesep 45','skinparam ranksep 55']
    for n in names:
        tab=tables[n];pk=set();uk=set();fks={part.strip()for a,c,b,d in foreign if a==n for part in c.split(',')}
        for c in tab['columns']:
            if re.search(r'PRIMARY\s+KEY',c['tail'],re.I):pk.add(c['name'])
            if re.search(r'\bUNIQUE\b',c['tail'],re.I):uk.add(c['name'])
        for constraint in tab['constraints']:
            pm=re.search(r'PRIMARY\s+KEY\s*\(([^)]+)\)',constraint,re.I)
            if pm:pk.update(x.strip()for x in pm[1].split(','))
            um=re.search(r'UNIQUE\s*\(([^)]+)\)',constraint,re.I)
            if um:uk.update(x.strip()for x in um[1].split(','))
        selected=[c for c in tab['columns']if c['name']in pk|uk|fks or c['name']in ['status','version','workspace_id','account_id','release_id','transaction_id','case_id','report_id','offer_id','recipient_id','source','classification','starts_at','expires_at','base_release_id']]
        if len(selected)<4:selected+= [c for c in tab['columns']if c not in selected][:4-len(selected)]
        body.append(f'entity "{n}" as {n} {{')
        for c in selected:
            flags=[]
            if c['name']in pk:flags.append('PK')
            if c['name']in fks:flags.append('FK')
            if c['name']in uk:flags.append('UK group')
            required='* 'if c['name']in pk or re.search(r'NOT\s+NULL',c['tail'],re.I)else'  '
            body.append(required+c['name']+' : '+c['type']+(' <<'+', '.join(flags)+'>>'if flags else''))
        if len(selected)<len(tab['columns']):body.append('.. '+str(len(tab['columns'])-len(selected))+' additional columns in source DDL ..')
        body.append('}')
    for i in range(0,len(names),2):
        if i+1<len(names):body.append(f'{names[i]} -[hidden]right- {names[i+1]}')
        if i+2<len(names):body.append(f'{names[i]} -[hidden]down- {names[i+2]}')
    drawn_pairs=set()
    for child,col,parent,target in sorted(set(foreign)):
        if child in names and parent in names:
            if (parent,child)in drawn_pairs:continue
            drawn_pairs.add((parent,child))
            fkcols={s.strip()for s in col.split(',')}
            nullable=not all(any(c['name']==f and re.search('NOT NULL|PRIMARY KEY',c['tail'],re.I)for c in tables[child]['columns'])for f in fkcols)
            keys=[{c['name']}for c in tables[child]['columns']if re.search('PRIMARY KEY|UNIQUE',c['tail'],re.I)]
            for constraint in tables[child]['constraints']:
                km=re.search(r'(?:PRIMARY\s+KEY|UNIQUE)\s*\(([^)]+)\)',constraint,re.I)
                if km:keys.append({x.strip()for x in km[1].split(',')})
            one=any(k<=fkcols for k in keys)
            body.append(parent+(' |o'if nullable else' ||')+'--'+('o| 'if one else'o{ ')+child)
    service_links=[
      ('configuration_drafts','configuration_releases','||..o{','retains tested revision'),
      ('configuration_drafts','configuration_tests','||..o{','checks candidate revision'),
      ('configuration_releases','operating_configurations','||..o|','accepted release pointer'),
      ('configuration_releases','configuration_applications','||..o{','candidate / base release')]
    for parent,child,card,label in service_links:
        if parent in names and child in names and not any(a==child and b==parent for a,c,b,d in foreign):
            body.append(parent+' '+card+' '+child)
    body.append('note bottom\nKey-focused source view: PK / declared FK / UNIQUE-group columns and lifecycle fields.\nSolid relation = declared FK; dashed relation = service-validated revision association.\nUK group does not mean each participating column is independently unique.\nCross-view workspace/account references and full columns: Table 2.2-1 and source DDL.\nUnconstrained UUID references are checked by services, not claimed as database FKs.\nend note')
    put(key,fig,title,'\n'.join(body),'2.2',title+': declared keys and lifecycle fields; full columns and cross-view references remain in the source schema.','logical')
(HERE/'schema-evidence.json').write_text(json.dumps({'tables':tables,'foreignKeys':foreign,'migrationFiles':[m['file']for m in inventory['migrations']]},indent=2),encoding='utf8')

for name,methods in {'ConfigurationServiceImpl':['test','publish','ready','operational'],'IngestionServiceImpl':['authenticate','submit','recover'],'DetectionServiceImpl':['process'],'InvestigationServiceImpl':['create','assign','submit','review'],'SubscriptionServiceImpl':['activate','purchase','notifyPayment','entitlement'],'NotificationServiceImpl':['publish'],'EmailDeliveryServiceImpl':['due','dispatch','retry']}.items():require(name,*methods)
put('class-detection','Figure 3.1-1','Core responsibilities — configuration and detection',r'''
interface ConfigurationService {
 +operational(workspace: UUID): Release
 +test(actor: UUID, session: UUID, workspace: UUID, request: Samples): Test
 +publish(actor: UUID, session: UUID, workspace: UUID, request: Publish): Release
}
class ConfigurationServiceImpl <<Service>> {
 -evaluator: ConfigurationEvaluator
 +ready(actor: UUID, session: UUID, workspace: UUID, release: UUID, request: Ready): Release
}
class ConfigurationRelease <<Entity>> {
 -draftVersion: long
 -snapshot: String
 +ready(actor: UUID, reference: String): void
}
class IngestionServiceImpl <<Service>> {
 -configurations: ConfigurationService
 -detection: DetectionService
 +submit(key: String, payload: Map): Submission
 +recover(actor: UUID, session: UUID, id: UUID): Transaction
}
class DetectionServiceImpl <<Service>> {
 -classifier: AiClassifier
 +process(transaction: IngestedTransaction, recovery: boolean): DetectionResult
}
interface AiClassifier {
 +classify(workspace: UUID, values: Map): Optional<Result>
}
class HttpAiClassifier <<Adapter>> {
 +classify(workspace: UUID, values: Map): Optional<Result>
}
class IngestedTransaction <<Entity>> {
 -workspaceId: UUID
 -configurationReleaseId: UUID
 -protectedValues: String
}
interface IngestedTransactionRepository <<Repository>>
ConfigurationServiceImpl ..|> ConfigurationService
ConfigurationServiceImpl -[hidden]down- IngestionServiceImpl
IngestionServiceImpl -[hidden]down- DetectionServiceImpl
HttpAiClassifier ..|> AiClassifier
IngestionServiceImpl ..> ConfigurationService
IngestionServiceImpl ..> DetectionServiceImpl : DetectionService contract
IngestionServiceImpl ..> IngestedTransactionRepository
IngestionServiceImpl ..> IngestedTransaction
ConfigurationServiceImpl ..> ConfigurationRelease
DetectionServiceImpl ..> AiClassifier
DetectionServiceImpl ..> IngestedTransaction
note bottom of ConfigurationServiceImpl
 BR-17–BR-25: typed candidate, isolated samples,
 exact-revision publication/readiness and operational selection.
end note
note bottom of IngestionServiceImpl
 BR-35–BR-43: source scope, normalization,
 stable identity and duplicate/conflict outcomes.
end note
note bottom of DetectionServiceImpl
 BR-44–BR-52: result provenance, AI-primary,
 rule fallback and retained recovery history.
end note
''','3.1','Services own configuration, identity and detection guards while adapters isolate the private model contract.','class')
put('class-cases','Figure 3.1-2','Core responsibilities — cases, payment and delivery',r'''
class InvestigationServiceImpl <<Service>> {
 -subscriptions: SubscriptionService
 +create(actor: UUID, session: UUID, request: Create): Case
 +assign(actor: UUID, session: UUID, id: UUID, request: Assign): Case
 +submit(actor: UUID, session: UUID, id: UUID, request: Report): Report
 +review(actor: UUID, session: UUID, id: UUID, request: Review): Case
}
class InvestigationCase <<Entity>> {
 -status: String
 -version: Long
 +assign(user: UUID, now: Instant): void
 +submit(now: Instant): void
 +review(approved: boolean, conclusion: Conclusion, now: Instant): void
}
class SubscriptionServiceImpl <<Service>> {
 -gateway: VnpayGateway
 +entitlement(workspace: UUID, at: Instant): Entitlement
 +notifyPayment(parameters: Map): Ipn
 +paymentReturn(parameters: Map): PaymentReturn
}
interface VnpayGateway {
 +verify(parameters: Map): VerifiedPayment
}
class VnpayGatewayImpl <<Adapter>>
class NotificationServiceImpl <<Service>> {
 +publish(workspace: UUID, actor: UUID, kind: String, targetId: UUID): void
}
class EmailDispatchScheduler <<Scheduler>> {
 -service: EmailDeliveryService
 +dispatch(): void
}
class EmailDeliveryServiceImpl <<Service>> {
 -mail: BusinessMailSender
 +due(): List<UUID>
 +dispatch(id: UUID): void
}
interface BusinessMailSender {
 +send(to: String, kind: String, id: UUID): void
}
InvestigationServiceImpl ..> InvestigationCase
InvestigationServiceImpl -[hidden]down- SubscriptionServiceImpl
SubscriptionServiceImpl -[hidden]down- EmailDeliveryServiceImpl
InvestigationServiceImpl ..> SubscriptionServiceImpl : SubscriptionService contract
SubscriptionServiceImpl ..> VnpayGateway
VnpayGatewayImpl ..|> VnpayGateway
InvestigationServiceImpl ..> NotificationServiceImpl : business notices
EmailDispatchScheduler ..> EmailDeliveryServiceImpl : EmailDeliveryService contract
EmailDeliveryServiceImpl ..> BusinessMailSender
NotificationServiceImpl -[hidden]down- EmailDispatchScheduler
note bottom of InvestigationServiceImpl
 BR-55–BR-66: eligible AI links, assignment,
 immutable reports and Operator-confirmed lifecycle.
end note
note bottom of SubscriptionServiceImpl
 BR-26–BR-34: verified, locked and idempotent
 commercial effects; expiry does not erase case history.
end note
note bottom of EmailDeliveryServiceImpl
 BR-69–BR-71: independent delivery transaction;
 no replay of the committed business action.
end note
''','3.1','Case guards, verified entitlement and independent email delivery remain separate service responsibilities.','class')

SEQ='''hide footbox
autonumber
skinparam sequenceMessageAlign center
skinparam sequenceParticipant underline
skinparam BoxPadding 8
skinparam maxMessageSize 340
skinparam sequenceMessageFontSize 18
skinparam sequenceParticipantFontSize 17
'''
put('sequence-handover','Figure 3.2-1','Exact-revision readiness, approval and activation',SEQ+r'''
actor "Staff / PA / SME Admin\n(separate authorized requests)" as Caller
participant ConfigurationServiceImpl as C
participant HandoverServiceImpl as H
participant SubscriptionServiceImpl as S
database "Repositories / PostgreSQL" as DB
Caller -> C : test(...Samples)
activate C
C -> DB : retain safe receipt / candidate references
C --> Caller : test outcome (no production records)
deactivate C
Caller -> C : publish(...Publish)
Caller -> C : ready(...release, Ready)
activate C
alt missing Staff assignment, stale draft/specification or failed tests [BR-19–BR-24]
 C --> Caller : denied / conflict; no accepted cutover
else current tested release
 C -> H : readinessRecorded(...)
 H -> DB : persist exact release / specification readiness
 C --> Caller : release ready for review
end
deactivate C
Caller -> H : review(...Review) [Platform Admin]
activate H
alt return / changes requested [BR-19–BR-20]
 H -> DB : retain comments; require new readiness/review
 H --> Caller : returned; not operational
else approve current release
 H -> DB : record versioned PA decision
 H --> Caller : current approval
end
deactivate H
Caller -> S : activate(...Activate) [own SME Admin]
activate S
S -> H : activate(...)
alt current approval or accepted release no longer matches [BR-19–BR-24]
 H --> S : deny / conflict
 S --> Caller : no operational release / initial term created
else accepted exact revision
 H -> DB : persist acceptance and operational pointer
 S -> DB : start initial Subscription term if applicable
 S --> Caller : committed operational state
end
deactivate S
note over H,DB : Repeated accepted activation must not create another term.\nEach request has its own authenticated role/session and transaction.
''','3.2.1','Staff readiness, PA approval and SME acceptance apply to the same tested revision before operation starts.','sequence')
put('sequence-detection','Figure 3.2-2','Accepted identity, AI fallback and retained recovery',SEQ+r'''
actor "Authorized source / Operator" as Source
participant IngestionServiceImpl as I
participant DetectionServiceImpl as D
participant HttpAiClassifier as AI
database "Repositories / PostgreSQL" as DB
Source -> I : submit(key, payload) / importRow(...)
activate I
I -> I : authenticate(...) / accept(...)
alt invalid credential, invalid data or no accepted configuration
 I --> Source : denied / invalid outcome
else normalized record with scoped identity [BR-39–BR-43]
 I -> DB : find accepted identity / lock scoped context
 alt equivalent identity or changed content
  I --> Source : prior outcome or conflict; do not overwrite
 else new valid observation
  group Initial acceptance and detection share one DB transaction
   I -> DB : save protected IngestedTransaction
   I -> D : process(..., recovery=false)
   activate D
   alt Free entitlement
    D -> D : evaluate accepted rules
   else Subscription entitlement
    D -> AI : classify(...)
    activate AI
    alt usable Normal / Anomaly
     AI --> D : classification + modelVersion
    else unavailable / timeout / invalid / inference failure
     AI --> D : no usable result
     D -> D : evaluate accepted rules as RULE_FALLBACK
    end
    deactivate AI
   end
   D -> DB : save attempt / appropriate alert and provenance
   D --> I : retained detection outcome
   deactivate D
  end
  I --> Source : reconciled accepted outcome
 end
end
deactivate I
Source -> I : recover(actor, session, transactionId)
activate I
I -> D : process(..., recovery=true)
alt not historically subscribed fallback / current scope denied
 D --> I : reject recovery
else eligible historical event-time context [BR-47–BR-52]
 D -> AI : classify(... retained input)
 alt usable result
  AI --> D : Normal / Anomaly + modelVersion
  D -> DB : append recovery attempt; retain earlier alerts/cases
 else still unavailable
  AI --> D : no usable result
  D --> I : earlier attempts remain unchanged
 end
end
I --> Source : authorized retained history
deactivate I
note over I,DB : No durable accept-before-processing queue is present.\nAn unexpected unhandled initial failure can roll back acceptance and detection.
''','3.2.2','Initial acceptance and detection share a transaction while fallback and recovery preserve identity and prior evidence.','sequence')
put('sequence-investigation','Figure 3.2-3','Case linkage and immutable report review',SEQ+r'''
actor "Operator / assigned Investigator" as Caller
participant InvestigationServiceImpl as S
participant DetectionServiceImpl as D
participant InvestigationCase as C
database "Repositories / PostgreSQL" as DB
Caller -> S : create(actor, session, Create)
activate S
S -> D : eligibleAlert(...)
alt wrong tenant, Rule Alert, linked AI Alert or no creation entitlement [BR-55–BR-57]
 S --> Caller : denied / conflict; no partial case or links
else eligible same-enterprise unused AI Alerts
 S -> DB : save OPEN case + unique CaseAlert links
 S --> Caller : created case
end
deactivate S
Caller -> S : assign(...Assign) [Operator]
S -> C : assign(user, now)
S -> DB : persist INVESTIGATING + assignment history
Caller -> S : submit(...Report) / submitWithAttachment(...)
activate S
alt wrong role/assignment, stale version or invalid lifecycle [BR-58–BR-65]
 S --> Caller : refuse; retain current case/report state
else authorized current handler
 S -> DB : append immutable InvestigationReport
 S -> C : submit(now)
 S -> DB : persist PENDING_REVIEW
 S --> Caller : submitted report version
end
deactivate S
Caller -> S : review(...Review) [Operator]
activate S
alt more work required
 S -> C : review(false, ..., now)
 S -> DB : INVESTIGATING; retain submission/comments
else explicit permitted final conclusion
 S -> C : review(true, conclusion, now)
 S -> DB : CLOSED + retained conclusion/history
end
S --> Caller : committed case outcome
deactivate S
note over S,DB : Existing cases remain actionable after Subscription expiry\nunder normal role, object, assignment and field permissions.
''','3.2.3','Case guards prevent invalid linkage and retain each submitted report through return or confirmed closure.','sequence')
put('sequence-payment','Figure 3.2-4','Verified payment and one-time entitlement',SEQ+r'''
actor "SME Admin / provider callback" as Caller
participant VnpayCallbackController as Callback
participant SubscriptionServiceImpl as S
participant VnpayGatewayImpl as G
database "Purchase / term repositories" as DB
Caller -> S : purchase(actor, session, Purchase, clientIp)
activate S
S -> DB : save scoped request + offer/amount/currency snapshot
S -> G : checkoutUrl(...)
G --> S : sandbox checkout URL
S --> Caller : retained purchase and redirect URL
deactivate S
Caller -> Callback : GET /payments/vnpay/return or /ipn
activate Callback
Callback -> S : paymentReturn(parameters) / notifyPayment(parameters)
activate S
S -> G : verify(parameters)
alt invalid signature / merchant / reference / amount [BR-28–BR-31]
 G --> S : invalid verified context
 S --> Callback : no entitlement effect; contract response
else verified payment context
 G --> S : verified provider outcome
 S -> DB : lock purchase / apply(...)
 alt already applied / duplicate matching callback
  DB --> S : retained terminal result
  S --> Callback : idempotent acknowledgement
 else confirmed matching success
  S -> DB : save terminal purchase and one valid paid term effect
  S --> Callback : committed result
 end
end
deactivate S
Callback --> Caller : gateway acknowledgement / safe return result
deactivate Callback
Caller -> S : reconcile(actor, session, purchaseId, serverIp)
S -> G : query(...)
G --> S : verified server-side query result
S -> DB : same locked / idempotent application boundary
note over S,DB : Browser flags alone never grant Subscription.\nSMTP failure does not replay payment application.\nPublic production IPN routing remains a deployment check.
''','3.2.4','Signed provider context and locked idempotent application prevent duplicate paid entitlement effects.','sequence')
put('sequence-email','Figure 3.2-5','Committed notices and independent email dispatch',SEQ+r'''
participant "Originating business service" as B
participant NotificationServiceImpl as N
database "Notice / delivery repositories" as DB
participant EmailDispatchScheduler as Scheduler
participant EmailDeliveryServiceImpl as Delivery
participant "BusinessMailSender / SMTP" as Mail
group Originating business transaction
 B -> N : publish(...)
 N -> DB : save recipient notice + delivery work
 B -> DB : commit business state and required records
end
Scheduler -> Scheduler : dispatch() [configured schedule]
Scheduler -> Delivery : due()
Delivery -> DB : select bounded due delivery IDs
DB --> Delivery : due IDs
Delivery --> Scheduler : List<UUID>
loop each due ID
 Scheduler -> Delivery : dispatch(id)
 activate Delivery
 group REQUIRES_NEW delivery transaction
  Delivery -> DB : forUpdate(id); inspect current recipient
  alt locked / disabled / setup-pending recipient [BR-69–BR-71]
   Delivery -> DB : cancel inappropriate delivery
  else eligible recipient
   Delivery -> Mail : send(contactEmail, kind, id)
   alt accepted by configured SMTP provider
    Mail --> Delivery : accepted
    Delivery -> DB : sent(now)
   else transport/runtime failure
    Mail --> Delivery : failure
    Delivery -> DB : failed(now); retain explicit retry state
   end
  end
 end
 deactivate Delivery
end
note over N,Mail : Delivery failure does not roll back/replay committed case, payment or alert.\nSMTP acceptance is not proof of inbox receipt or exactly-once delivery.\nOpening a notification rechecks current target authorization.\nAccount invitation delivery is a separate token/version workflow.
''','3.2.5','Notification records commit with the business action while scheduled email delivery fails or retries independently.','sequence')

put('algorithm-routing','Figure 3.3-1','Algorithm 1 — normalization and plan routing',r'''
start
:01 Authorize source / account and resolve enterprise;
if (Authorized scope and accepted release?) then (yes)
 :02 Select accepted / retained release;
else (no)
 :Return denied / unavailable; no production write;
 stop
endif
if (03 Readable file and required source columns?) then (yes)
else (no)
 :Reject whole file before rows;
 stop
endif
while (More readable rows?) is (yes)
 :04 Map identity, time and typed fields;
 if (05 Required values / type / time valid?) then (yes)
  :06 Resolve scoped source identity;
  if (07 Existing identity?) then (yes)
   if (Normalized content equivalent?) then (yes)
    :07 Retain prior outcome — duplicate;
   else (no)
    :07 Record conflict; never overwrite;
   endif
  else (no)
   :08 Retain protected observation and selected release;
   :09 Resolve initial / historical entitlement;
   if (10 Free?) then (yes)
    :10 Evaluate all enabled rules;
   else (Subscription)
    :11 Request bounded AI classification;
    if (12 Usable response?) then (yes)
     :12 Retain Normal / Anomaly and model version;
    else (no)
     :13 Evaluate accepted rules;
     :13 Retain RULE_FALLBACK; keep entitlement;
    endif
   endif
   :14 Persist the appropriate attempt and provenance;
   if (14–15 Anomalous result?) then (yes)
    :14–15 Retain source-specific alert;
   else (Normal)
    :15 No new alert;
   endif
  endif
 else (no)
  :05 Record invalid row; continue;
 endif
 :16 Retain safe outcome counts / history / notices;
endwhile (no)
:17 Return reconciled outcomes; no external sanction;
stop
note right
 Input: authorized bounded record / readable import.
 Output: retained per-row outcomes and source-specific detection.
 Accepted-row persistence and initial detection share a transaction.
 Unexpected unhandled row failure rolls that row transaction back.
end note
''','3.3','Typed validation, scoped identity and entitlement routing produce reconciled outcomes without fabricated Normal results.','algorithm')
put('algorithm-electricity','Figure 3.3-2','Algorithm 2 — pinned electricity inference',r'''
start
:01 Verify checkpoint hash, configuration and version;
if (01 Verified model assets available?) then (yes)
else (no)
 :10 Unavailable — no synthetic Normal;
 stop
endif
:02 Accept raw window and requested index;
if (02 Exactly 16 finite readings and integer index 0–15?) then (yes)
else (no)
 :10 Reject malformed input;
 stop
endif
if (03 Selected reading equals mapped current reading?) then (yes)
else (no)
 :10 Reject inconsistent input;
 stop
endif
:04 Normalize each reading as (value - 699) / 1321;
:05 Apply the supplied full-window zero mask;
:06 Run preserved b_tcn final-layer CPU reconstruction;
if (06 Inference succeeds with usable output?) then (yes)
else (no)
 :10 Unavailable — backend may use accepted rule fallback;
 stop
endif
:07 Compute checkpoint error at selected position;
if (08 Error >= 0.421?) then (yes)
 :08 ANOMALY;
else (no)
 :08 NORMAL;
endif
:09 Return classification + pinned modelVersion;
stop
note right
 0.421 is a supplied reconstruction parameter,
 not a power limit or an accuracy acceptance threshold.
 Numeric internal reconstruction details stay private.
 Full masking preserves the supplied behavior;
 it does not establish contextual forecasting quality.
 Order-count inference is outside this provider contract.
end note
''','3.3','Validated electricity inputs follow the pinned model procedure and fail explicitly when inference is unavailable.','algorithm')

(HERE/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf8')
print(f'Generated {len(manifest)} technical figures and key-focused evidence for {len(mapped)} source-mapped tables.')
