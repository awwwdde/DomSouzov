from pathlib import Path
from docx import Document
p=Path(r'C:\Users\Inv\source\vscode\DomSouzov\Акт по подписанной заявке 3916.docx')
d=Document(p)
with open('tmp/current_act_review.txt','w',encoding='utf-8') as f:
 for para in d.paragraphs:f.write(para.text+'\n')
 for row in d.tables[0].rows:f.write(repr([c.text for c in row.cells])+'\n')
