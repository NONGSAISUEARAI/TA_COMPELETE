from pathlib import Path
from collections import Counter
import hashlib
import pdfplumber
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ContentStream, NameObject

source = Path('C:/Users/popul/OneDrive/เอกสาร/AIS_VoiceUsageDetails_.pdf')
output = Path('output/pdf/AIS_VoiceUsageDetails_removed_0846465529.pdf')
output.parent.mkdir(parents=True, exist_ok=True)
original_hash = hashlib.sha256(source.read_bytes()).hexdigest()
reader = PdfReader(source)
writer = PdfWriter()
targets = []
expected = []

def multiply(m, n):
    a,b,c,d,e,f = m
    A,B,C,D,E,F = n
    return (a*A+b*C,a*B+b*D,c*A+d*C,c*B+d*D,e*A+f*C+E,e*B+f*D+F)

def signature(c):
    return (c['text'], round(c['x0'], 3), round(c['top'], 3))

with pdfplumber.open(source) as pdf:
    for p in pdf.pages:
        words = [w for w in p.extract_words() if w['text'] == '084-646-5529']
        baselines = [next(c['matrix'][5] for c in p.chars if abs(c['top']-w['top']) < .01 and abs(c['x0']-w['x0']) < .01) for w in words]
        targets.append(baselines)
        expected.append(Counter(signature(c) for c in p.chars if not any(abs(c['matrix'][5]-y)<.1 for y in baselines)))

assert sum(map(len, targets)) == 17
for page, baselines in zip(reader.pages, targets):
    stream = ContentStream(page.get_contents(), reader)
    ctm = (1,0,0,1,0,0)
    stack = []
    result = []
    block = None
    remove = False
    text_matrix = (1,0,0,1,0,0)
    for args, op in stream.operations:
        if op == b'q':
            stack.append(ctm)
        elif op == b'Q':
            ctm = stack.pop()
        elif op == b'cm':
            ctm = multiply(tuple(map(float,args)),ctm)
        if op == b'BT':
            block = []
            remove = False
            text_matrix = (1,0,0,1,0,0)
        elif op == b'Tm':
            text_matrix = tuple(map(float,args))
        elif op in (b'Td', b'TD'):
            text_matrix = multiply((1,0,0,1,float(args[0]),float(args[1])),text_matrix)
        elif op in (b'Tj', b'TJ', b"'", b'"'):
            baseline = multiply(text_matrix,ctm)[5]
            if any(abs(baseline-y)<.1 for y in baselines):
                remove = True
        if block is not None:
            block.append((args,op))
            if op == b'ET':
                if not remove:
                    result.extend(block)
                block = None
        else:
            result.append((args,op))
    assert block is None
    stream.operations = result
    page[NameObject('/Contents')] = stream
    writer.add_page(page)

writer.add_metadata({'/Title':'Voice usage details - edited copy', '/Subject':'17 destination-number rows removed; original summary totals retained'})
with output.open('wb') as f:
    writer.write(f)

with pdfplumber.open(output) as pdf:
    assert len(pdf.pages) == len(expected)
    for p, exp in zip(pdf.pages, expected):
        assert Counter(signature(c) for c in p.chars) == exp, 'Unexpected change outside target rows'
        assert '084-646-5529' not in p.extract_text()
assert hashlib.sha256(source.read_bytes()).hexdigest() == original_hash
print('Verified: 17 complete rows removed; all other text and positions preserved; source unchanged.')
print(output.resolve())
