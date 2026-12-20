const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context=vm.createContext({TextEncoder,Blob,document:{getElementById(){return {addEventListener(){}}}},pad:n=>String(n).padStart(2,'0')});
vm.runInContext(fs.readFileSync('tmp/pdfs/pdf_download.js','utf8'),context);
assert.equal(vm.runInContext('pdfFilename(new Date(2026,11,19))',context),'AIS_VoiceUsageDetails_122026-month_trailing_data.pdf');
assert.equal(vm.runInContext('pdfFilename(new Date(2027,0,1))',context),'AIS_VoiceUsageDetails_012027-month_trailing_data.pdf');
context.jpeg=new Uint8Array(fs.readFileSync('tmp/pdfs/check-download.jpg'));
(async()=>{const blob=vm.runInContext('makeImagePdf([{width:10,height:10,bytes:jpeg},{width:10,height:10,bytes:jpeg}])',context);fs.writeFileSync('tmp/pdfs/check-download.pdf',Buffer.from(await blob.arrayBuffer()));console.log('PASS: PDF generation and month/year filenames.');})();
