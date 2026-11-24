const path=require('path');const base=process.argv[2];
const T=require(path.join(base,'js/time.js'));const D=require(path.join(base,'js/data.js'));const P=require(path.join(base,'js/parser.js'));
const F=['is_event','registration_start','registration_deadline','event_start','event_end','location','registration_url','organizer'];
for(const e of D.DEMO_EMAILS){const r=P.analyze(e);const diffs=F.filter(f=>r[f]!==e.preset[f]).map(f=>`  ${f}: got ${r[f]} | want ${e.preset[f]}`);
console.log(e.demo_key,'title=',r.title,'| uncertain=',r.uncertain_fields.join(','));diffs.forEach(d=>console.log(d));r.issues.forEach(i=>console.log('   !',i.field,i.code,i.message.slice(0,70)));}
