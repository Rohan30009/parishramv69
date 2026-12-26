#!/usr/bin/env python3
"""Re-freeze the academic data locks after an intentional, ledgered data change.
Usage: python3 scripts/refresh-academic-locks.py "why the data changed" """
import datetime,hashlib,json,pathlib,subprocess,sys
if len(sys.argv)<2 or len(sys.argv[1])<10: sys.exit('Give the reason for the data change in quotes.')
root=pathlib.Path(__file__).resolve().parents[1]; f=root/'migration/ACADEMIC_FILE_HASHES.json'
m=json.loads(f.read_text(encoding='utf-8')); changed=[]
for path,old in m['files'].items():
    new=hashlib.sha256((root/path).read_bytes()).hexdigest()
    if new!=old: changed.append(path); m['files'][path]=new
if changed: m.setdefault('intentional_changes',[]).append({'date':datetime.date.today().isoformat(),'reason':sys.argv[1],'files':changed})
f.write_text(json.dumps(m,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
subprocess.run([sys.executable,str(root/'scripts/audit-canonical-records.py')],check=True)
print('Refrozen:',changed or 'nothing changed')
