"""Compare a running local PostgreSQL catalog with model.json and run rollback tests."""
import hashlib
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

BASE=Path(__file__).resolve().parent
REPO=BASE.parent
DOCS=REPO/'docs/database'
PSQL='exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" '


def query(sql):
    result=subprocess.run(['docker','compose','exec','-T','db','sh','-c',PSQL+'-At'],cwd=REPO,input=sql,text=True,encoding='utf-8',capture_output=True)
    if result.returncode:raise RuntimeError(result.stderr.strip())
    return result.stdout.strip()


def require(ok,message):
    if not ok:raise ValueError(message)


def pg_type(value):
    return value.replace('varchar(', 'character varying(').replace('char(', 'character(').replace('timestamptz','timestamp with time zone')


def source_hash(path):
    # Git normalizes text line endings; evidence should match Windows and Linux.
    return hashlib.sha256(path.read_bytes().replace(b'\r\n',b'\n')).hexdigest()


def verify():
    model=json.loads((BASE/'model.json').read_text(encoding='utf-8'));tables=model['tables']
    raw=query("""SELECT json_agg(json_build_object('table',c.relname,'column',a.attname,'type',format_type(a.atttypid,a.atttypmod),'notnull',a.attnotnull) ORDER BY c.relname,a.attnum)
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid
      WHERE n.nspname='public' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped;""")
    actual={}
    for c in json.loads(raw):actual.setdefault(c['table'],[]).append(c)
    require(set(actual)==set(tables) and len(actual)==36,'Actual database must match exactly 36 model tables')
    constraints=json.loads(query("""SELECT json_agg(json_build_object('table',r.relname,'kind',c.contype,'columns',(SELECT json_agg(a.attname ORDER BY k.ordinality) FROM unnest(c.conkey) WITH ORDINALITY k(num,ordinality) JOIN pg_attribute a ON a.attrelid=r.oid AND a.attnum=k.num),'parent',p.relname,'parent_columns',(SELECT json_agg(a.attname ORDER BY k.ordinality) FROM unnest(c.confkey) WITH ORDINALITY k(num,ordinality) JOIN pg_attribute a ON a.attrelid=p.oid AND a.attnum=k.num))) FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace LEFT JOIN pg_class p ON p.oid=c.confrelid WHERE n.nspname='public';"""))
    for name,t in tables.items():
        require(len(actual[name])==len(t['columns']),f'Column count: {name}')
        for expected,found in zip(t['columns'],actual[name]):
            require(expected['name']==found['column'] and pg_type(expected['type'])==found['type'] and found['notnull']==(not expected['nullable']),f'Column mismatch: {name}.{expected["name"]}')
            if expected['ref']:
                parent,column=expected['ref'].split('.')
                require(any(c['table']==name and c['kind']=='f' and c['columns']==[expected['name']] and c['parent']==parent and c['parent_columns']==[column] for c in constraints),f'Foreign key mismatch: {name}.{expected["name"]}')
            if 'UK' in expected['key'].split(','):
                require(any(c['table']==name and c['kind']=='u' and c['columns']==[expected['name']] for c in constraints),f'Unique key missing: {name}')
        pk=[c['name'] for c in t['columns'] if 'PK' in c['key'].split(',')]
        require(any(c['table']==name and c['kind']=='p' and c['columns']==pk for c in constraints),f'Primary key mismatch: {name}')
        require(('created_at' in {c['name'] for c in t['columns']})!=t['bridge'],f'Timestamp rule: {name}')
    render=json.loads((DOCS/'render-validation.json').read_text(encoding='utf-8'))
    require(render['status']=='passed' and len(render['diagrams'])==5,'Mermaid render incomplete')
    for d in render['diagrams']:
        raw=(DOCS/(d['name']+'.svg')).read_bytes()
        require(hashlib.sha256(raw).hexdigest()==d['sha256'] and d['textOutsideCanvas']==0,'SVG report stale/clipped')
        ET.fromstring(raw)
        source=(DOCS/(d['name']+'.mmd')).read_text(encoding='utf-8')
        for name in re.findall(r'^    (\w+) \{$',source,re.M):require(name in tables,'Unknown diagram entity')
    for doc in DOCS.glob('*.md'):
        for link in re.findall(r'\[[^\]]*\]\(([^)]+)\)',doc.read_text(encoding='utf-8')):
            if not re.match(r'https?://|#',link):require((doc.parent/link.split('#')[0]).is_file(),f'Broken doc link: {doc.name}: {link}')
    baseline=query("SELECT json_build_array((SELECT count(*) FROM users),(SELECT count(*) FROM customers));")
    summary=(BASE/'daily-summary.sql').read_text(encoding='utf-8')
    pipeline=(BASE/'lead-pipeline.sql').read_text(encoding='utf-8')
    tests=(BASE/'tests.sql').read_text(encoding='utf-8')
    examples=('PREPARE summary(uuid,date,boolean) AS '+summary+"\nEXECUTE summary(pg_temp.fid('C'),'2026-12-21',false);\n"
              +'PREPARE pipeline(uuid) AS '+pipeline+"\nEXECUTE pipeline(pg_temp.fid('L1'));\n")
    tests=tests.replace('SET CONSTRAINTS ALL IMMEDIATE;\nROLLBACK;','SET CONSTRAINTS ALL IMMEDIATE;\n'+examples+'\nROLLBACK;')
    result=subprocess.run(['docker','compose','exec','-T','db','sh','-c',PSQL+'-At'],cwd=REPO,input=tests,text=True,encoding='utf-8',capture_output=True)
    if result.returncode:raise RuntimeError(result.stderr[-5000:])
    require('2026-12-21|2|1|2|2' in result.stdout,'Daily query shared-activity aggregation mismatch')
    require('|EVENT|' in result.stdout and '|ACTIVITY|' in result.stdout,'Pipeline did not combine events and activity results')
    require(query("SELECT json_build_array((SELECT count(*) FROM users),(SELECT count(*) FROM customers));")==baseline,'Test fixtures persisted unexpectedly')
    # Execute public example queries with prepared parameters, not string substitution.
    query('PREPARE summary(uuid,date,boolean) AS '+summary+"\nEXECUTE summary(gen_random_uuid(),CURRENT_DATE,false);")
    query('PREPARE pipeline(uuid) AS '+pipeline+'\nEXECUTE pipeline(gen_random_uuid());')
    report=dict(status='passed',source_of_truth='database/model.json',hash_line_endings='LF',model_sha256=source_hash(BASE/'model.json'),schema_sha256=source_hash(BASE/'schema.sql'),constraints_sha256=source_hash(BASE/'constraints.sql'),tables=36,columns=sum(len(t['columns']) for t in tables.values()),actual_postgresql_catalog='passed',primary_foreign_unique_keys='passed',timestamp_rules='passed',mermaid_svg_files=5,synthetic_database_tests='passed',test_checks=result.stderr.count('PASS:'),fixtures_rolled_back=True,example_sql_executed=True,postgresql_version=query('SHOW server_version;'),timezone=query('SHOW timezone;'),backend_frontend_tested=False)
    (DOCS/'database-validation.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,indent=2))


if __name__=='__main__':verify()
