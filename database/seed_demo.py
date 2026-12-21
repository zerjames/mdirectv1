"""Explicit local demo seeder. Secrets remain in ignored .env, never in SQL or logs."""
import os
import secrets
import subprocess
from pathlib import Path

BASE=Path(__file__).resolve().parent
REPO=BASE.parent


def settings():
    env_file=REPO/'.env'
    values={}
    body=env_file.read_text(encoding='utf-8') if env_file.exists() else ''
    for line in body.splitlines():
        if line.strip() and not line.lstrip().startswith('#') and '=' in line:
            key,value=line.split('=',1);values[key.strip()]=value.strip().strip('\"\'')
    if not values.get('MDIRECT_DEMO_PASSWORD'):
        values['MDIRECT_DEMO_PASSWORD']=secrets.token_urlsafe(24)
        env_file.write_text(body.rstrip()+'\nMDIRECT_DEMO_PASSWORD='+values['MDIRECT_DEMO_PASSWORD']+'\n',encoding='utf-8')
    return values


def seed():
    config=settings();env=dict(os.environ,MDIRECT_DEMO_PASSWORD=config['MDIRECT_DEMO_PASSWORD'])
    command=['docker','compose','exec','-T','-e','MDIRECT_DEMO_PASSWORD','db','sh','-c',
             'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /opt/mdirect/seed_demo.sql']
    result=subprocess.run(command,cwd=REPO,env=env,capture_output=True,text=True)
    if result.returncode:
        # PostgreSQL error context can include an interpolated SQL literal.
        error=(result.stderr or 'Demo seeding failed').replace(config['MDIRECT_DEMO_PASSWORD'],'[REDACTED]')
        raise RuntimeError(error[-3000:])
    print('Synthetic demo data seeded. Reruns preserve existing demo records and read flags.')
    print('Demo password: MDIRECT_DEMO_PASSWORD in local ignored .env (not displayed).')
    from verify import query
    print(query("SELECT json_build_object('demo_users',(SELECT count(*) FROM users WHERE sales_account LIKE 'DEMO-%'),'demo_customers',(SELECT count(*) FROM customers WHERE reference_no LIKE 'DEMO-REF-%'),'demo_leads',(SELECT count(*) FROM leads l JOIN customers c ON c.id=l.customer_id WHERE c.reference_no LIKE 'DEMO-REF-%'),'demo_activities',(SELECT count(*) FROM activities a JOIN users u ON u.id=a.performed_by WHERE u.sales_account LIKE 'DEMO-%'),'demo_targets',(SELECT count(*) FROM targets WHERE name LIKE 'Demo %'),'demo_content',(SELECT count(*) FROM content_items WHERE title LIKE 'Demo %'));"))


if __name__=='__main__':seed()
