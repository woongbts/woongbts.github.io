'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const code=fs.readFileSync('assets/rates.min.js','utf8');
assert.equal(code,fs.readFileSync('src/rates.js','utf8'),'source/deployed calculator drift');
// Exercise the deployed data-bucket helper, not an extracted function removed by the shared filter refactor.
const vm=require('node:vm');
const ctx={window:{}};
vm.runInNewContext(fs.readFileSync('assets/mvno-display.js','utf8'),ctx);
const display=ctx.window.WoongbiMvnoDisplay;
assert.equal(typeof display.matchesDataBucket,'function');
assert(code.includes('window.WoongbiMvnoDisplay.matchesDataBucket(e,$.data)'),'calculator uses the deployed data-bucket helper');
const matches=(data,bucket)=>display.matchesDataBucket({data},bucket);
for(const label of ['500MB','3GB+1Mbps 무제한','4.5GB','0GB'])assert(matches(label,'lt5'),label);
for(const label of ['5GB','매일 2GB','2GB/일','2GB 매일','3GB+매일 2GB','무제한',''])assert(!matches(label,'lt5'),label);
const buckets=['lt5','5to10','10to20','20to30','30to50','50to100','gte100','daily'];
for(const [label,expected] of [
  ['5GB','5to10'],['9.9GB','5to10'],['10GB','10to20'],['20GB','20to30'],
  ['30GB','30to50'],['31GB+3Mbps 무제한','30to50'],['50GB','50to100'],
  ['100GB','gte100'],['1TB','gte100'],['11GB+매일 2GB+3Mbps 무제한','daily'],
  ['2GB/일','daily'],['무제한',null],['',null]
])assert.deepEqual(buckets.filter(bucket=>matches(label,bucket)),expected?[expected]:[],label);
assert(matches('','all'),'unknown allowance remains visible in all plans');
const fmt=code.slice(code.indexOf('const e=e=>')+8,code.indexOf(',t=e=>document.getElementById'));
const won=new Function('return '+fmt)();
assert.equal(won(null),'—');assert.equal(won(''),'—');assert.equal(won(0),'0원');assert.equal(won(10),'10원');
const amount=code.slice(code.indexOf('function wbMvnoAmount'),code.indexOf('function wbRenderMvnoPriceTerms'));
const current=code.slice(code.indexOf('function ht(e)'),code.indexOf('function bt()'));
const run=new Function('e',amount+current+'return {wbMvnoPriceTerms,ht};')(won);
assert.equal(run.ht({special_monthly_fee:'',monthly_fee:5500}),5500);
assert.equal(run.ht({special_monthly_fee:0,monthly_fee:5500}),0);
assert.equal(run.ht({monthly_fee:null}),null);
const unknown=run.wbMvnoPriceTerms({regular_monthly_fee:22000,special_monthly_fee:10});
assert.equal(unknown.currentText,'10원');assert.equal(unknown.details[1][1],'상담 확인');
const promo=run.wbMvnoPriceTerms({special_monthly_fee:10,promotion_months:6,post_promo_monthly_fee:10000});
assert.equal(promo.details.find(([label])=>label==='첫 12개월 요금 합계')[1],'60,060원 · 유심비·가입비 등 별도');
assert(!fs.readFileSync('assets/recommend-api-bridge.min.js','utf8').includes("addRow(detail,'문자'"));
console.log('Telecom pricing guard PASS: source parity, missing vs zero price, monthly/daily data buckets, promotion terms, handset quote display');

const terms=display.dataTerms;
for(const [data,base,qos] of [
  ['7GB+1Mbps 무제한','7GB','소진 후 최대 1Mbps'],
  ['11GB+매일 2GB+3Mbps 무제한','11GB+매일 2GB','소진 후 최대 3Mbps'],
  ['100GB + 5Mbps 무제한','100GB','소진 후 최대 5Mbps'],
  ['300MB+400Kbps','300MB','소진 후 최대 400Kbps'],
  ['매일 5GB+5Mbps','매일 5GB','소진 후 최대 5Mbps'],
  ['5GB','5GB',''],
  ['완전 무제한','완전 무제한',''],
  ['무제한','무제한',''],
  ['10GB (소진 후 안심옵션 없음)','10GB (소진 후 안심옵션 없음)','']
]){const row=terms({data});assert.equal(row.base,base,data);assert.equal(row.qos,qos,data);}
assert.equal(terms({data:'7GB',qos:'1Mbps'}).qos,'소진 후 최대 1Mbps');
assert.equal(terms({data:'7GB+1Mbps',qos:'3Mbps'}).qos,'');
console.log('QoS parsing and unknown-speed safeguards PASS');

assert.equal(terms({data:'5GB',qos:'미제공'}).qos,'');

assert.equal(ctx.window.WoongbiMvnoDisplay.qosLabel({data:'5GB'}),'');
assert.equal(ctx.window.WoongbiMvnoDisplay.qosLabel({data:'7GB+1Mbps'}),'QoS: 소진 후 최대 1Mbps');

assert.equal(promo.average12,5005);assert.equal(unknown.average12,null);
assert(code.includes('$.qos!=="all"'));assert(code.includes('"average12"===t'));

const markup=fs.readFileSync('rates.html','utf8');assert.match(markup,/<select id="mvno-sort">[^]*?<option value="average12">[^]*?<\/select>/);assert(!/<select id="plan-picker-sort">(?:(?!<\/select>)[\s\S])*value="average12"/.test(markup));

assert.equal(promo.firstYear,60060);assert.equal(unknown.firstYear,null);
