const fs=require('fs'),path=require('path'),cp=require('child_process');
const backup=fs.readFileSync('.work/quick-add/backup-path.txt','utf8'),baseline=path.resolve(backup,'Master_Schedule.html'),main=path.resolve('Master_Schedule.html');
const files=['HTMLImport','FileDisclosure','DatabaseModel','CSVImport','Recovery','InlineEdit','UniversalTreeControls','PlanClipboard','DateClipboard','SearchFilter','FollowedOnlyView','SummaryTracking','BatchDates','CalendarRange','RowColor','TimelineColor'];
const results=[];for(const name of files){
 const test=path.resolve('tests',name+'.test.cjs');const current=cp.spawnSync(process.execPath,[test],{encoding:'utf8',timeout:60000,maxBuffer:2000000});
 const result={test:name,current:current.status===0?'PASS':'FAIL'};
 if(current.status!==0){
  const wrapper=`const fs=require('fs'),path=require('path'),read=fs.readFileSync,baseline=read(${JSON.stringify(baseline)},'utf8');fs.readFileSync=(p,...args)=>typeof p==='string'&&path.resolve(p)===${JSON.stringify(main)}?baseline:read(p,...args);require(${JSON.stringify(test)});`;
  const old=cp.spawnSync(process.execPath,['-e',wrapper],{encoding:'utf8',timeout:60000,maxBuffer:2000000});result.baseline=old.status===0?'PASS':'FAIL';result.details=(current.stderr||current.stdout).slice(0,6000);result.baselineDetails=(old.stderr||old.stdout).slice(0,6000);
 }
 results.push(result);console.log(name+': '+result.current+(result.baseline?' (baseline '+result.baseline+')':''));
}
fs.writeFileSync('.work/quick-add/regression-results.json',JSON.stringify(results,null,2));if(results.some(r=>r.current==='FAIL'&&r.baseline==='PASS'))process.exitCode=1;
