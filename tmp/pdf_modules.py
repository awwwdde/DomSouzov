import importlib.util
for m in ['pdfplumber','pypdf','reportlab','PIL']:
 print(m, bool(importlib.util.find_spec(m)))
