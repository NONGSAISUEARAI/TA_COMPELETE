from pathlib import Path
import copy, hashlib, html, json, re, xml.etree.ElementTree as E

folder = Path('C:/TA/PPLINE CKST/C1-C2_Finishes-Reflected Ceiling Plan/Generic/NEW SUM C1/C1 C10/CAD/C10 ทำราคา')
base = 'BU2-DE-26109_โครงการ MRT PURPLE LINE 4 STATION (PP17 - PP20) PP19 C10 AL.BORDER+ACESSORIES'
source = folder / (base + '_ไม่มี Al-plate และอุปกรณ์.html')
source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
text = source.read_text(encoding='utf-8')
model_re = re.compile(r'(<script\b[^>]*\bid="template-model"[^>]*>)(.*?)(</script>)', re.S)
before = json.loads(model_re.search(text).group(2))
assert len(before['current']) == 24
removed_rows = [r for page in before['secondary'] for r in page]
assert len(removed_rows) == 2 and all('Alu Bracket for PANEL' in r['description'] for r in removed_rows)
model = copy.deepcopy(before)
model['secondary'] = []
model['showSecondary'] = False
name = base + '_เฉพาะตารางบน'
model['fileNaming'].update(baseName=name, manual=True)
model['downloadFilename'] = name + '.html'
template_re = re.compile(r'(<template id="page-template">)(.*?)(</template>)', re.S)
template = template_re.search(text).group(2)
svg_re = re.compile(r'<svg\b[^>]*class="form-lines".*?</svg>', re.S)
svg = E.fromstring(svg_re.search(template).group(0))
E.register_namespace('', 'http://www.w3.org/2000/svg')
removed_shapes = 0
for shape in list(svg):
    tag = shape.tag.rsplit('}', 1)[-1]
    if tag == 'rect':
        ys = [float(shape.get('y')), float(shape.get('y')) + float(shape.get('height'))]
    elif tag == 'line':
        ys = [float(shape.get('y1')), float(shape.get('y2'))]
    else:
        raise ValueError('Unexpected form shape: ' + tag)
    if min(ys) >= 328 and max(ys) <= 468:
        svg.remove(shape)
        removed_shapes += 1
    elif min(ys) < 468 and max(ys) > 328:
        raise ValueError('A form shape crosses the secondary table boundary')
assert removed_shapes == 186
template = svg_re.sub(lambda _: E.tostring(svg, encoding='unicode'), template, count=1)
removed_labels = []
def remove_lower_label(match):
    top = re.search(r'top:\s*([\d.]+)px', match.group(0))
    if top and 328 <= float(top.group(1)) <= 468:
        removed_labels.append(re.sub('<[^>]+>', '', match.group(0)))
        return ''
    return match.group(0)
template = re.sub(r'<span\b[^>]*class="text-anchor"[^>]*>.*?</span>\s*</span>', remove_lower_label, template, flags=re.S)
assert any('Aluminium Extrusion' in label for label in removed_labels)
template, count = re.subn(r'<div\b[^>]*class="item-cells"[^>]*data-section="secondary"[^>]*>\s*</div>', '', template, count=1)
assert count == 1
result = template_re.sub(lambda m: m.group(1) + template + m.group(3), text, count=1)
result = model_re.sub(lambda m: m.group(1) + json.dumps(model, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c') + m.group(3), result, count=1)
result = re.sub(r'<title>.*?</title>', lambda _: '<title>' + html.escape(name) + '</title>', result, count=1, flags=re.S)
old_render = "renderRows(paper,page,'primary');renderRows(paper,page,'secondary');"
assert result.count(old_render) == 1
result = result.replace(old_render, "renderRows(paper,page,'primary');", 1)
# Clear the same lower-form area in XLSX while preserving its row heights,
# column widths, print area and footer placement.
needle = '    const checks=snapshot.pageChecks?.[pageIndex]||snapshot.defaultChecks||{};'
assert result.count(needle) == 1
excel_clear = '''    if(snapshot.showSecondary===false){
      for(const cell of rfqXlsxNodes(sheet,'c',rfqXlsxNS.sheet)){
        const address=cell.getAttribute('r'),rowNumber=Number(address.match(/\\d+/)[0]);
        const colNumber=address.replace(/\\d+/g,'').split('').reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);
        if(rowNumber>=28&&rowNumber<=41&&colNumber<=26){cell.replaceChildren();cell.removeAttribute('t');cell.removeAttribute('s');}
      }
    }
'''
result = result.replace(needle, excel_clear + needle, 1)
outdir = Path(__file__).resolve().parents[1] / 'outputs/rfq_26109'
dest = outdir / (name + '.html')
with dest.open('x', encoding='utf-8') as f:
    f.write(result)
saved_text = dest.read_text(encoding='utf-8')
saved = json.loads(model_re.search(saved_text).group(2))
assert saved['current'] == saved['document'] == before['current']
assert saved['secondary'] == [] and saved['showSecondary'] is False
assert saved['headers'] == before['headers'] and saved['pageCount'] == before['pageCount'] == 2
assert saved['pageChecks'] == before['pageChecks']
assert 'Aluminium Extrusion' not in saved_text
assert 'Alu Bracket for PANEL' not in saved_text
assert 'data-section="secondary" role="table"' not in saved_text
new_svg = E.fromstring(svg_re.search(saved_text).group(0))
assert len(new_svg) == 525
assert hashlib.sha256(source.read_bytes()).hexdigest() == source_hash
# A static outline rendering checks that the removed area is blank and that
# the upper table and footer geometry remain intact without executing HTML.
from PIL import Image, ImageDraw
preview = Image.new('RGB', (1584, 1224), 'white')
draw = ImageDraw.Draw(preview)
for shape in new_svg:
    a = shape.attrib
    if shape.tag.endswith('rect'):
        x,y,w,h = (float(a[k])*2 for k in ['x','y','width','height'])
        fill = a.get('fill')
        if fill and fill != 'none': draw.rectangle((x,y,x+w,y+h), fill=fill)
    elif shape.tag.endswith('line'):
        coords = tuple(float(a[k])*2 for k in ['x1','y1','x2','y2'])
        draw.line(coords, fill=a.get('stroke','#000000'), width=max(1,round(float(a.get('stroke-width',0.2))*2)))
assert preview.crop((36,656,1548,936)).getextrema() == ((255,255),(255,255),(255,255))
preview.save(outdir/'qa-form-without-lower-table.png')
# Keep executable scripts available for syntax checking with Node.
jsdir = Path(__file__).resolve().parent/'pp19-secondary-qa'
jsdir.mkdir(exist_ok=True)
for i,(attrs,code) in enumerate(re.findall(r'<script\b([^>]*)>(.*?)</script>', saved_text, re.S)):
    if 'type="application/' not in attrs and code.strip():
        (jsdir/f'script-{i}.js').write_text(code,encoding='utf-8')
print(json.dumps({'output': str(dest), 'primaryItems': len(saved['current']), 'primaryQuantity': sum(float(r['qty']) for r in saved['current']), 'secondaryItemsRemoved': len(removed_rows), 'secondaryQuantityRemoved': sum(float(r['qty']) for r in removed_rows), 'shapesRemoved': removed_shapes, 'labelsRemoved': len(removed_labels), 'pages': saved['pageCount'], 'originalUnchanged': True},ensure_ascii=False,indent=2))
