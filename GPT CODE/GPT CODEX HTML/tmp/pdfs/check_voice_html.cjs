const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync('output/html/AIS_VoiceUsageDetails_dynamic.html','utf8');
const data = html.match(/<script id="usage-data" type="application\/json">([\s\S]*?)<\/script>/)[1];
const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
function element(){return {children:[],textContent:'',append(...e){this.children.push(...e)},replaceChildren(){this.children=[]},setAttribute(){},addEventListener(){}};}
const nodes = Object.fromEntries(['usage-data','opened','months','refresh','print'].map(k=>[k,element()]));
nodes['usage-data'].textContent=data;
const context = vm.createContext({document:{getElementById:id=>nodes[id],createElement:element},window:{addEventListener(){},print(){}},console});
vm.runInContext(script,context);
vm.runInContext(`
function check(condition){if(!condition)throw new Error('Check failed');}
check(usage.length === 168);
check(!JSON.stringify(usage).includes('084-646-5529'));
for (const [year,month] of [[2026,11],[2027,0],[2028,2],[2027,2]]) {
  const now=new Date(year,month,19);
  let count=0;
  for(let offset=0;offset<3;offset++){
    const result=monthRows(now,offset);
    check(result.start<new Date(year,month,1));
    check(result.start.getTime()===new Date(year,month-offset-1,1).getTime());
    result.rows.forEach((r,i)=>{
      check(r.day>=1 && r.day<=result.lastDay);
      check(r.cells.length===10);
      if(i)check(result.rows[i-1].day>=r.day);
    });
    count+=result.rows.length;
  }
  check(count===168);
  render(now);
  check(document.getElementById('months').children.length===3);
}
check(monthRows(new Date(2028,2,19),0).lastDay===29);
check(monthRows(new Date(2027,2,19),0).lastDay===28);
`,context);
assert.equal(nodes.months.children.length,3);
assert(!/<(?:link|script)[^>]+(?:src|href)=/.test(html));
console.log('PASS: 168 rows, three months, year rollover, leap years, date bounds, ordering, rendering, removed number absent, offline dependencies.');
