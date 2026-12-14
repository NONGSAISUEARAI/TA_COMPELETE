const fs=require('node:fs'),assert=require('node:assert/strict'),{boot,dataPattern}=require('./helpers/schedule-harness.cjs');
const html=fs.readFileSync('Master_Schedule.html','utf8'),saved=html.match(dataPattern)[1],{run,elements}=boot(html);

const legacy=JSON.parse(run(`(()=>{const group=state.groups.find(g=>g.id==='mrt-purple-line-std-dwg-c1'),lv2=state.tasks.find(t=>t.groupId===group.id&&!t.parentId),lv3=state.tasks.find(t=>t.parentId===lv2.id);return JSON.stringify({group:group.id,lv2:lv2.id,lv3:lv3.id})})()`));
// This scenario tests a child's lock independently of the user's saved project lock.
run(`state.groups.find(g=>g.id==='${legacy.group}').treeLocked=false`);
assert.equal(run(`treeLevel(state.groups.find(g=>g.id==='${legacy.group}'))`),1);
assert.equal(run(`treeLevel(state.tasks.find(t=>t.id==='${legacy.lv2}'))`),2);
assert.equal(run(`treeLevel(state.tasks.find(t=>t.id==='${legacy.lv3}'))`),3);

run(`isEditor=true;openQuickFollow('${legacy.lv2}');applyQuickFollow('subtree')`);
assert.equal(run(`isFollowed(state.tasks.find(t=>t.id==='${legacy.lv3}'))`),true,'legacy descendants inherit stars');
run(`openQuickFollow('${legacy.lv3}');applyQuickFollow('self')`);
assert.equal(run(`state.tasks.find(t=>t.id==='${legacy.lv3}').followMode`),'self','legacy LV3 can override inherited star');

run(`toggleTreeLock('task','${legacy.lv2}')`);
assert.equal(run(`state.tasks.find(t=>t.id==='${legacy.lv2}').treeLocked`),true);
assert.equal(run(`hiddenByTreeLock(state.tasks.find(t=>t.id==='${legacy.lv3}'))`),true);
run('render()');
assert.ok(elements.get('tasks').innerHTML.includes(`data-task="${legacy.lv2}"`));
assert.ok(!elements.get('tasks').innerHTML.includes(`data-task="${legacy.lv3}"`),'locked descendants are absent from table markup');
run(`toggleTreeLock('task','${legacy.lv2}');render()`);
assert.ok(elements.get('tasks').innerHTML.includes(`data-task="${legacy.lv3}"`),'unlock restores descendants');

run(`copyTaskPlanFromRowId('${legacy.lv2}',true)`);
assert.equal(run('taskPlanClipboard.level'),2);
assert.ok(run('taskPlanClipboard.children.length')>=1);
assert.equal(run('taskPlanClipboard.root.followMode'),undefined);
assert.equal(run('taskPlanClipboard.root.treeLocked'),undefined);
assert.match(html,/dataset\.quickCopyRoot/);
assert.match(html,/dataset\.quickCopySubtree/);
assert.match(html,/dataset\.quickPaste/);
assert.match(html,/คัดลอกแผนทั้งหมด/);
assert.match(html,/className='quick-lock-button'/);
assert.deepEqual(JSON.parse(fs.readFileSync('Master_Schedule.html','utf8').match(dataPattern)[1]),JSON.parse(saved));
console.log('PASS: universal LV order, legacy stars, descendant locks and direct row copy/paste controls.');
