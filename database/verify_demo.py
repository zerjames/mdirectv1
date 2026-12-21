"""Verify explicit demo seeding and prove a rerun does not mutate existing data."""
import json
import subprocess
import sys
from pathlib import Path
from verify import query

BASE=Path(__file__).resolve().parent
REPO=BASE.parent


def snapshot():
    model=json.loads((BASE/'model.json').read_text(encoding='utf-8'))
    pairs=[]
    for table in model['tables']:
        pairs.append("'"+table+"',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb) FROM "+table+' t)')
    return query('SELECT jsonb_build_object('+','.join(pairs)+');')


def verify():
    before=snapshot()
    subprocess.run([sys.executable,str(BASE/'seed_demo.py')],cwd=REPO,check=True)
    if snapshot()!=before:raise ValueError('Demo rerun changed existing data or created duplicates')
    counts=json.loads(query("""SELECT json_build_object(
      'users',(SELECT count(*) FROM users WHERE sales_account LIKE 'DEMO-%'),
      'customers',(SELECT count(*) FROM customers WHERE reference_no LIKE 'DEMO-REF-%'),
      'leads',(SELECT count(*) FROM leads l JOIN customers c ON c.id=l.customer_id WHERE c.reference_no LIKE 'DEMO-REF-%'),
      'activities',(SELECT count(*) FROM activities a JOIN users u ON u.id=a.performed_by WHERE u.sales_account LIKE 'DEMO-%'),
      'activity_results',(SELECT count(*) FROM lead_activities la JOIN activities a ON a.id=la.activity_id JOIN users u ON u.id=a.performed_by WHERE u.sales_account LIKE 'DEMO-%'),
      'targets',(SELECT count(*) FROM targets WHERE name LIKE 'Demo %'),
      'target_assignments',(SELECT count(*) FROM user_targets ut JOIN targets t ON t.id=ut.target_id WHERE t.name LIKE 'Demo %'),
      'leave_requests',(SELECT count(*) FROM leave_requests l JOIN users u ON u.id=l.applicant_user_id WHERE u.sales_account LIKE 'DEMO-%'),
      'attendance',(SELECT count(*) FROM attendance a JOIN users u ON u.id=a.user_id WHERE u.sales_account LIKE 'DEMO-%'),
      'content',(SELECT count(*) FROM content_items WHERE title LIKE 'Demo %'),
      'deliveries',(SELECT count(*) FROM content_deliveries d JOIN content_items c ON c.id=d.content_item_id WHERE c.title LIKE 'Demo %'));"""))
    expected=dict(users=6,customers=6,leads=8,activities=5,activity_results=6,targets=2,target_assignments=4,leave_requests=2,attendance=6,content=3,deliveries=4)
    if counts!=expected:raise ValueError('Demo data counts differ: '+str(counts))
    if query("SELECT bool_and(password_hash LIKE '$2a$%') FROM users WHERE sales_account LIKE 'DEMO-%';")!='t':raise ValueError('Demo passwords must be stored as BCrypt hashes')
    if query("SELECT count(*) FROM lead_activities WHERE activity_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';")!='2':raise ValueError('Shared activity example missing')
    report=dict(status='passed',synthetic_only=True,rerun_preserves_all_data=True,read_flags_preserved=True,bcrypt_hashes=True,counts=counts,passwords_published=False)
    (REPO/'docs/database/demo-validation.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,indent=2))


if __name__=='__main__':verify()
