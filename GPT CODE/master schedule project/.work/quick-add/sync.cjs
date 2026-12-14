const fs=require('fs'),assert=require('assert/strict'),vm=require('vm'),file='Master_Schedule.html';
let h=fs.readFileSync(file,'utf8');const p=/<script id="schedule-data" type="application\/json">([\s\S]*?)<\/script>/,data=h.match(p)[1];JSON.parse(data);
const js=fs.readFileSync('.work/quick-add/quick-add.js','utf8'),split=js.indexOf('function quickAddId'),a=h.indexOf('function quickAddId'),b=h.indexOf('\ninitQuickAdd();initFollowViewControl();',a);assert(a>0&&b>a);h=h.slice(0,a)+js.slice(split)+h.slice(b);
const va=h.indexOf('// Quick-add is a separate browser draft.'),vb=h.indexOf('const collapsedGroups',va);assert(va>0&&vb>va);h=h.slice(0,va)+js.slice(0,split)+h.slice(vb);
const style=/<style id="quick-add-style">[\s\S]*?<\/style>/;assert(style.test(h));h=h.replace(style,()=>'<style id="quick-add-style">\n'+fs.readFileSync('.work/quick-add/style.css','utf8')+'\n</style>');
assert.equal(h.match(p)[1],data);for(const m of h.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g))if(!m[1].includes('application/json'))new vm.Script(m[2]);fs.writeFileSync(file,h);
