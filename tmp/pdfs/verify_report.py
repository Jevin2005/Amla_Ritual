import sys,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent/'python-deps'))
import pymupdf as fitz
from pypdf import PdfReader
from PIL import Image,ImageOps,ImageDraw
root=Path(__file__).resolve().parents[2]
pdf=root/'output/pdf/NatureMist_Website_Technology_and_Interview_Report.pdf'
dest=root/'tmp/pdfs/rendered'
dest.mkdir(parents=True,exist_ok=True)
doc=fitz.open(str(pdf))
texts=[]; bounds=[]
for i,page in enumerate(doc):
    pix=page.get_pixmap(matrix=fitz.Matrix(1.6,1.6),alpha=False)
    pix.save(str(dest/f'page-{i+1:02d}.png'))
    texts.append(page.get_text())
    for word in page.get_text('words'):
        if word[0]<20 or word[2]>page.rect.width-20 or word[1]<10 or word[3]>page.rect.height-20:
            bounds.append((i+1,word))
for start in range(0,len(doc),9):
    sheet=Image.new('RGB',(1500,2220),'#d8ddd5')
    draw=ImageDraw.Draw(sheet)
    for offset in range(min(9,len(doc)-start)):
        im=Image.open(dest/f'page-{start+offset+1:02d}.png')
        im.thumbnail((480,696))
        x=(offset%3)*500+10;y=(offset//3)*740+28
        sheet.paste(im,(x,y));draw.text((x,y-19),f'PAGE {start+offset+1}',fill='black')
    sheet.save(dest/f'sheet-{start//9+1}.jpg',quality=93)
reader=PdfReader(pdf)
text='\n\n'.join(texts)
(root/'tmp/pdfs/report-text.txt').write_text(text,encoding='utf-8')
result={'pages':len(reader.pages),'bytes':pdf.stat().st_size,'words':len(text.split()),'out_of_bounds_words':bounds,'replacement_characters':text.count('\ufffd'),'bookmarks':len(reader.outline)}
(root/'tmp/pdfs/report-validation.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
print(json.dumps(result))
