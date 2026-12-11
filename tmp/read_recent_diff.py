import subprocess
from pathlib import Path
paths=['frontend/src/pages/NewsDetail.tsx','frontend/src/pages/Organizers.tsx','backend/main.py','frontend/src/pages/admin/AdminSettings.tsx']
r=subprocess.run(['git','show','3ec033f','--',*paths],capture_output=True,encoding='utf-8',check=True)
Path('tmp/reconcile3916/recent_diff.txt').write_text(r.stdout,'utf-8')
print(r.stdout[:20000])
