from pathlib import Path
import pdfplumber, subprocess
from docx import Document
src=Path(r'C:\Users\Inv\Downloads\Telegram Desktop\3916 заявка.pdf')
out=Path('tmp/reconcile3916');out.mkdir(exist_ok=True)
with pdfplumber.open(src) as d:
 print('PDF PAGES',len(d.pages))
 for i,page in enumerate(d.pages):
  txt=page.extract_text() or '';(out/f'page{i+1}.txt').write_text(txt,'utf-8');print('PAGE',i+1,repr(txt[:12000]))
subprocess.run([r'C:\Users\Inv\.cache\codex-runtimes\codex-primary-runtime\dependencies\native\poppler\Library\bin\pdftoppm.exe','-r','130','-png',str(src),str(out/'page')],check=True)
p=Path('Документы для согласования/По формам договора — 597800/02_Акт по форме приложения 4_597800.docx')
doc=Document(p)
print('OLD ACT')
for para in doc.paragraphs:print(para.text)
for row in doc.tables[0].rows:print([c.text for c in row.cells])
