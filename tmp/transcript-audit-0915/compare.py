import zipfile,xml.etree.ElementTree as E,re,collections,json
from pypdf import PdfReader
import pypdfium2 as pdfium
base='C:/Users/SSAFY/Downloads/'
z=zipfile.ZipFile(base+'이수교과목_20260316220224.xlsx')
n={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
ss=[''.join(x.itertext()) for x in E.fromstring(z.read('xl/sharedStrings.xml'))]
def val(c):
    v=c.find('m:v',n)
    return ss[int(v.text)] if c.get('t')=='s' else v.text if v is not None else None
rows=[{re.sub(r'\d','',c.get('r')):val(c) for c in r} for r in E.fromstring(z.read('xl/worksheets/sheet1.xml')).findall('.//m:sheetData/m:row',n)][1:]
transcript=[]
for line in PdfReader(base+'성적증명서 (1).pdf').pages[0].extract_text().splitlines():
    m=re.fullmatch(r'(\d{4})년도 (\d)학기',line)
    if m: year,term=m.groups()
    m=re.fullmatch(r'(\d{2}) (.+) (\d+) (A\+|A0|B\+|B0|C\+|C0|D\+|D0|F|P)',line)
    if m:
        cat,name,credit,grade=m.groups()
        transcript.append((year,term,name,credit,{'A0':'A','B0':'B','P':'PASS'}.get(grade,grade),'전공' if cat in ('20','21','22','99') else '교양기타'))
actual=[(r['C'],r['D'],r['E'],r['G'],r['H'],r['F']) for r in rows]
print('COUNTS',len(actual),len(transcript))
print('MISSING',list((collections.Counter(transcript)-collections.Counter(actual)).elements()))
print('EXTRA',list((collections.Counter(actual)-collections.Counter(transcript)).elements()))
print('DUPLICATES',[x for x,c in collections.Counter(actual).items() if c>1])
points={'A+':4.5,'A':4,'B+':3.5,'B':3,'C+':2.5,'C':2,'D+':1.5,'D':1,'F':0}
tot=sum(int(r['G']) for r in rows)
major=sum(int(r['G']) for r in rows if r['F']=='전공')
graded=sum(int(r['G']) for r in rows if r['H'] in points)
weighted=sum(int(r['G'])*points[r['H']] for r in rows if r['H'] in points)
print('TOTAL',tot,'MAJOR',major,'OTHER',tot-major,'GRADED',graded,'POINTS',weighted,'GPA',weighted/graded)
print('TERM TOTALS',dict(collections.Counter({k:sum(int(r['G']) for r in rows if (r['C'],r['D'])==k) for k in sorted({(r['C'],r['D']) for r in rows})})))
for f in ['xl/worksheets/sheet1.xml','xl/worksheets/sheet2.xml']:
    root=E.fromstring(z.read(f))
    print(f,'FORMULAS',[(c.get('r'),c.find('m:f',n).text,val(c)) for c in root.findall('.//m:c',n) if c.find('m:f',n) is not None])
    print('ERROR CELLS',[(c.get('r'),val(c)) for c in root.findall('.//m:c',n) if c.get('t')=='e'])
    print('VALIDATIONS',E.tostring(root.find('m:dataValidations',n),encoding='unicode') if root.find('m:dataValidations',n) is not None else None)
root=E.fromstring(z.read('xl/styles.xml'))
print('STYLES',E.tostring(root.find('m:cellXfs',n),encoding='unicode'))
pdf=pdfium.PdfDocument(base+'성적증명서 (1).pdf')
pdf[0].render(scale=2).to_pil().save('C:/Users/SSAFY/Desktop/S15P21B105/tmp/transcript-audit-0915/transcript.png')
