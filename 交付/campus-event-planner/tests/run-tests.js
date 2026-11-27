'use strict';
const assert = require('node:assert/strict');
const T = require('../js/time');
const D = require('./fixtures/synthetic-mail');
const P = require('../js/parser');
const S = require('../js/schema');
const C = require('../js/conflict');
let passed = 0, failed = 0;
function test(name, run) {
  try {
    run();
    passed++;
    console.log('PASS ' + name);
  } catch (error) {
    failed++;
    console.error('FAIL ' + name + ' ' + error.message);
  }
}
const events = D.DEMO_EMAILS.map(email => email.preset);
D.DEMO_EMAILS.forEach(email => test('parser ' + email.demo_key, () => {
  const result = S.validate(P.analyze(email));
  const preset = S.validate(email.preset);
  assert.ok(result.ok);
  assert.ok(preset.ok);
  assert.equal(result.value.is_event, preset.value.is_event);
  if (!preset.value.is_event) return;
  const fields = ['is_event', ...S.DATE_FIELDS, 'location', 'registration_url', 'online_url', 'organizer'];
  for (const field of fields) assert.equal(result.value[field], preset.value[field], field);
  assert.deepEqual(result.value.uncertain_fields.sort(), preset.value.uncertain_fields.sort());
}));
test('schema rejects invalid types, date and unsafe links', () => {
  for (const patch of [{is_event: 'true'}, {event_start: '2026-12-07'}, {event_end: '2026-01-01T10:00:00+08:00'}, {registration_url: 'javascript:alert(1)'}, {missing_fields: 'event_end'}]) {
    assert.equal(S.validate({...events[0], ...patch}).ok, false);
  }
});
test('schema normalizes timezone and omits extra fields', () => {
  const result = S.validate({is_event: true, event_start: '2026-12-07T01:00:00Z', extra: 'x'});
  assert.ok(result.ok);
  assert.equal(result.value.event_start, '2026-12-07T09:00:00+08:00');
  assert.equal(result.value.extra, undefined);
});
test('e4 has an explicit Wednesday class conflict', () => {
  const result = C.evaluate(events[3], D.DEMO_COURSES);
  assert.equal(result.status, 'conflict');
  assert.equal(result.conflicts[0].course.id, 'c4');
});
test('e5 without a start remains pending', () => {
  assert.equal(C.evaluate({...events[4], confirmation_status: 'needs_review'}, D.DEMO_COURSES).status, 'pending');
});
test('missing end remains unknown even when starting in class', () => {
  assert.equal(C.evaluate({...events[3], event_end: null}, D.DEMO_COURSES).status, 'unknown');
});
test('touching course boundaries is not overlap', () => {
  const event = {event_start: '2026-12-09T14:20:00+08:00', event_end: '2026-12-09T15:00:00+08:00'};
  assert.equal(C.evaluate(event, D.DEMO_COURSES).status, 'none');
});
test('Hong Kong display, week start and minute inputs', () => {
  assert.equal(T.formatFull('2026-12-03T04:30:00Z'), '2026年12月3日（星期四）12:30');
  assert.equal(T.mondayOf(T.dateKey(D.DEMO_NOW)), '2026-12-07');
  assert.equal(T.toInputValue(D.DEMO_NOW), '2026-12-07T09:00');
  assert.equal(T.fromInputValue(T.toInputValue(D.DEMO_NOW)), '2026-12-07T09:00:00+08:00');
  assert.equal(T.fromInputValue('2026-02-30T09:00'), null);
});
test('store persists only the selected state and clears its own namespace', () => {
  const Store = require('../js/store');
  const data = new Map([['unrelated', 'keep']]);
  const storage = {getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k)};
  const first = Store.create(storage);
  const state = first.load();
  state.courses.push(D.DEMO_COURSES[0]);
  state.settings.mode = 'gemini';
  state.settings.apiKey = 'fake-test-value';
  assert.ok(first.save(state));
  const second = Store.create(storage);
  assert.equal(second.load().courses.length, 1);
  assert.equal(second.load().settings.mode, 'gemini');
  assert.equal(second.load().settings.apiKey, undefined);
  assert.ok(second.clear());
  assert.equal(first.load().courses.length, 0);
  assert.equal(data.get('unrelated'), 'keep');
});
test('Gemini redacts contacts and private reply tails', () => {
  const G = require('../js/gemini');
  const cleaned = G.redact('报名 contact@example.invalid / +852 9123 4567\n学生编号: 12345678\n活动时间 19:00\n-----Original Message-----\n私人内容');
  for (const value of ['contact@example.invalid', '9123', '12345678', '私人内容']) assert.ok(!cleaned.includes(value));
  assert.ok(cleaned.includes('19:00'));
});
const V = require('../js/data');
const K = require('../js/calendar');
const L = require('../js/lifecycle');
const Store = require('../js/store');
const {STATUS} = L;
const {replyMail, dateOnlyMail} = require('./fixtures/status-mail');
const [corner, coach, band] = V.DEMO_EMAILS;
const now = T.toMs(V.DEMO_NOW);
const at = value => T.toMs(value+':00+08:00');
function stateFor(mails) {
  return {entries:Object.fromEntries(mails.map(mail=>[mail.id,L.inboxEntry(mail)]))};
}
function join(state, mail, time = now) {
  return L.join(state,mail,time);
}
test('real inbox order and precise expiry boundaries', () => {
  assert.deepEqual(L.inbox(stateFor(V.DEMO_EMAILS).entries,now).map(mail => mail.id), ['cantonese','coach','band']);
  for (const [mail, end] of [[corner,'2026-11-27T15:30:00+08:00'],
    [coach,'2027-01-01T00:00:00+08:00'], [band,'2026-12-04T12:30:00+08:00']]) {
    const state = stateFor([mail]);
    assert.equal(K.expiry(mail), T.toMs(end));
    assert.equal(L.inbox(state.entries,T.toMs(end)-1).length, 1);
    assert.equal(L.reconcile(state,T.toMs(end)),true);
    assert.deepEqual(state.entries,{});
    assert.equal(L.inbox(state.entries,now).length,0);
  }
  assert.equal(K.expiry({sessions:[],received_at:V.DEMO_NOW}), now + 7*86400000);
});
test('five upcoming Cantonese sessions and zero conflicts after demo time', () => {
  assert.equal(K.upcoming(corner,now).length, 5);
  for (const mail of V.DEMO_EMAILS) for (const item of K.upcoming(mail,now)) {
    assert.equal(K.conflict(item,V.DEMO_COURSES).status,'none');
  }
});
test('historical series sessions still report overlapping classes', () => {
  const conflicts = corner.sessions.filter(item=>K.conflict(item,V.DEMO_COURSES).status==='conflict');
  assert.deepEqual(conflicts.map(item=>T.toInputValue(item.event_start)),
    ['2026-11-06T15:30','2026-11-13T15:30','2026-11-20T15:30']);
});
test('semester limits, including both SCG 6043 meetings', () => {
  const courses = day => K.onDay(V.DEMO_COURSES,[],day).map(item => item.code + ' ' + item.start_time);
  assert.deepEqual(courses('2026-10-30'), ['SCG 6041 08:30','SCG 6043 17:30']);
  assert.deepEqual(courses('2026-11-20'), ['SCG 6041 08:30','SCG 6043 15:30']);
  assert.deepEqual(courses('2026-11-27'), ['SCG 6041 08:30']);
  assert.deepEqual(courses('2026-11-30'), ['EDT 6005 18:30']);
  assert.deepEqual(courses('2026-12-14'), []);
});
test('Coach reminders and date-only deadline without invented time', () => {
  const state = stateFor([coach]);
  join(state,coach);
  const {entries} = state;
  assert.equal(L.operation(entries.coach).due,at('2026-11-27T14:00'));
  assert.equal(K.milestones(entries.coach).length,0);
  const [application] = K.onDay([],L.joined(entries),'2026-12-31');
  assert.equal(application.label,'申请截止');
  assert.equal(application.iso,null);
});
test('registration deadline disappears on completion and returns on undo', () => {
  const date = '2026-12-11';
  for (const deadline of [
    {registration_deadline:T.fromInputValue(date+'T18:00')},
    {registration_deadline_date:date}
  ]) {
    const mail = {...replyMail,...deadline};
    const state = stateFor([mail]);
    const reminders = () => K.onDay([],L.joined(state.entries),date).map(item=>item.label);
    join(state,mail);
    assert.deepEqual(reminders(),['报名截止']);
    assert.equal(L.groups(state.entries,now,date).pending[0].entry.id,mail.id);
    L.setComplete(state,mail.id,true);
    assert.deepEqual(reminders(),[]);
    assert.equal(L.groups(state.entries,now,date).scheduled.length,0);
    assert.equal(K.onDay([],L.joined(state.entries),'2026-12-12')[0].kind,'event');
    L.setComplete(state,mail.id,false);
    assert.deepEqual(reminders(),['报名截止']);
    L.setComplete(state,mail.id,true);
    L.reconcile(state,at('2026-12-14T00:00'));
    assert.equal(state.entries[mail.id].status,STATUS.ENDED);
    assert.deepEqual(reminders(),[]);
  }
});
test('completed deadline-only application stays in the full list without a dated reminder', () => {
  const state = stateFor([coach]);
  join(state,coach);
  const id = 'coach~apply', date = '2026-12-31';
  L.setComplete(state,id,true);
  assert.deepEqual(K.onDay([],L.joined(state.entries),date),[]);
  assert.equal(L.groups(state.entries,now,date).scheduled.length,0);
  assert.equal(L.groups(state.entries,now).scheduled[0].entry.id,id);
  L.setComplete(state,id,false);
  assert.equal(K.onDay([],L.joined(state.entries),date)[0].label,'申请截止');
  L.setComplete(state,id,true);
  L.reconcile(state,at('2027-01-01T09:00'));
  assert.deepEqual(K.onDay([],L.joined(state.entries),date),[]);
  assert.equal(L.groups(state.entries,now).ended[0].entry.id,id);
});
test('inbox → ignored → inbox and ignored expiry remove the full record', () => {
  const state = stateFor([band]);
  assert.equal(state.entries.band.status,STATUS.INBOX);
  L.ignore(state,band.id);
  assert.equal(state.entries.band.status,STATUS.IGNORED);
  assert.equal(L.inbox(state.entries,now).length,0);
  assert.equal(join(state,band),false);
  L.restore(state,band.id);
  assert.equal(L.inbox(state.entries,now)[0].status,STATUS.INBOX);
  L.ignore(state,band.id);
  L.reconcile(state,at('2026-12-04T12:30'));
  assert.deepEqual(state.entries,{});
  L.restore(state,band.id);
  assert.deepEqual(state.entries,{});
});
test('real mail joins as two pending items and two scheduled groups', () => {
  const state = stateFor(V.DEMO_EMAILS);
  join(state,{...corner,sessions:K.upcoming(corner,now)});
  join(state,coach);
  join(state,band);
  const {entries} = state;
  const groups = L.groups(entries,now);
  assert.deepEqual(groups.pending.map(({entry})=>entry.id),['coach','coach~apply']);
  assert.deepEqual(groups.scheduled.map(({entry,entries})=>[entry.id,entries.length]),[['cantonese',5],['band',1]]);
  assert.equal(L.inbox(entries,now).length,0);
  assert.equal(entries.coach.application_date,undefined);
  assert.equal(entries['coach~apply'].registration_url,undefined);
  assert.equal(L.operation(entries.coach).route,'link');
  assert.equal(L.operation(entries['coach~apply']).route,'poster');
  assert.equal(L.operation(entries.band),null);
  assert.equal(L.operation(entries['coach~apply']).due,at('2026-12-31T23:59'));
});
test('reply-to-register fixture is pending and opens the original mail', () => {
  const state = stateFor([replyMail]);
  join(state,replyMail);
  assert.equal(state.entries[replyMail.id].status,STATUS.PENDING);
  assert.equal(L.operation(state.entries[replyMail.id]).route,'original');
  assert.deepEqual(P.registrationRequirement({field_hints:{}},replyMail.body),
    {registration:'yes',registration_method:'reply'});
});
test('date-only fixture can join without a time and ends at midnight in Hong Kong', () => {
  for (const registration of ['no','yes']) {
    const mail = {...dateOnlyMail,registration};
    const state = stateFor([mail]);
    join(state,mail);
    assert.equal(state.entries[mail.id].status,registration==='no'?STATUS.SCHEDULED:STATUS.PENDING);
    const [item] = K.onDay([],L.joined(state.entries),'2026-12-12');
    assert.equal(item.kind,'allday');
    assert.equal(item.event_start,undefined);
    assert.equal(L.reconcile(state,at('2026-12-12T23:59')),false);
    L.reconcile(state,at('2026-12-13T00:00'));
    assert.equal(state.entries[mail.id]?.status,registration==='no'?STATUS.ENDED:undefined);
  }
});
test('pending → scheduled → pending applies independently to registration and application', () => {
  const state = stateFor([coach,band]);
  join(state,coach);
  join(state,band);
  for (const id of [coach.id,'coach~apply']) {
    assert.equal(state.entries[id].status,STATUS.PENDING);
    assert.equal(L.setComplete(state,id,true),true);
    assert.equal(state.entries[id].status,STATUS.SCHEDULED);
    assert.equal(L.setComplete(state,id,false),true);
    assert.equal(state.entries[id].status,STATUS.PENDING);
  }
  assert.equal(L.setComplete(state,band.id,false),false);
  assert.equal(state.entries.band.status,STATUS.SCHEDULED);
  assert.equal(L.setComplete(state,coach.id,false),false);
});
test('missed briefing expires independently at its start and stays deleted', () => {
  const state = stateFor([coach]);
  join(state,coach);
  assert.equal(L.reconcile(state,at('2026-11-27T13:59')),false);
  L.reconcile(state,at('2026-11-27T14:00'));
  assert.deepEqual(Object.keys(state.entries),['coach~apply']);
  L.reconcile(state,now);
  assert.equal(L.inbox(state.entries,now).length,0);
  const late = stateFor([coach]);
  join(late,coach,at('2026-11-27T14:30'));
  assert.deepEqual(Object.keys(late.entries),['coach~apply']);
});
test('scheduled → ended preserves the original link and application expiry branches independently', () => {
  for (const submitted of [false,true]) {
    const state = stateFor([coach,band]);
    join(state,coach);
    join(state,band);
    L.setComplete(state,coach.id,true);
    if (submitted) L.setComplete(state,'coach~apply',true);
    L.reconcile(state,at('2026-11-27T14:30'));
    assert.equal(state.entries.coach.status,STATUS.SCHEDULED);
    L.reconcile(state,at('2026-11-28T09:00'));
    assert.equal(state.entries.coach.status,STATUS.ENDED);
    assert.ok(state.entries.coach.original_file);
    assert.equal(K.onDay([],L.joined(state.entries),'2026-11-27')[0].status,STATUS.ENDED);
    assert.equal(L.setComplete(state,coach.id,false),false);
    L.reconcile(state,at('2026-12-04T14:00'));
    assert.equal(state.entries.band.status,STATUS.ENDED);
    L.reconcile(state,at('2026-12-31T23:58'));
    assert.equal(state.entries['coach~apply'].status,submitted?STATUS.SCHEDULED:STATUS.PENDING);
    L.reconcile(state,at('2027-01-01T09:00'));
    assert.equal(state.entries['coach~apply']?.status,submitted?STATUS.ENDED:undefined);
    L.reconcile(state,now);
    assert.equal(state.entries.coach.status,STATUS.ENDED);
    assert.equal(state.entries['coach~apply']?.status,submitted?STATUS.ENDED:undefined);
  }
});
test('series ends only after its last session and daily groups use that day’s states', () => {
  const state = stateFor([corner,band]);
  join(state,corner);
  join(state,band);
  const partial = at('2026-11-27T14:30');
  L.reconcile(state,partial);
  const next = L.groups(state.entries,partial).scheduled[0];
  assert.equal(next.entries.length,5);
  assert.equal(next.entry.id,'cantonese~4');
  assert.equal(K.onDay([],L.joined(state.entries),'2026-11-25')[0].status,STATUS.ENDED);
  assert.deepEqual(L.groups(state.entries,partial,'2026-11-25').ended.map(({entry})=>entry.id),['cantonese']);
  const finished = at('2026-11-28T09:00');
  L.reconcile(state,finished);
  assert.equal(L.groups(state.entries,finished).ended[0].entries.length,5);
  assert.deepEqual(L.groups(state.entries,finished).scheduled.map(({entry})=>entry.id),['band']);
});
test('series single and all deletions shrink group, preserve other items, and never reopen inbox', () => {
  const state = stateFor([corner,band]);
  join(state,corner);
  join(state,band);
  L.remove(state,'cantonese~2');
  assert.deepEqual(L.groups(state.entries,now).scheduled[0].entries.map(entry=>entry.id),
    ['cantonese','cantonese~1','cantonese~3','cantonese~4']);
  L.remove(state,'cantonese~1');
  L.remove(state,'cantonese~3');
  L.remove(state,'cantonese~4');
  assert.equal(L.groups(state.entries,now).scheduled[0].entries.length,1);
  L.remove(state,'cantonese');
  assert.deepEqual(Object.keys(state.entries),['band']);
  const all = stateFor([corner,band]);
  join(all,corner);
  join(all,band);
  L.remove(all,'cantonese~1',true);
  assert.deepEqual(Object.keys(all.entries),['band']);
});
test('deletion from each joined state preserves the other Coach entry', () => {
  for (const status of [STATUS.PENDING,STATUS.SCHEDULED,STATUS.ENDED]) {
    const state = stateFor([coach]);
    join(state,coach);
    if (status!==STATUS.PENDING) L.setComplete(state,'coach',true);
    if (status===STATUS.ENDED) L.reconcile(state,at('2026-11-28T09:00'));
    assert.equal(state.entries.coach.status,status);
    L.remove(state,'coach',true);
    assert.deepEqual(Object.keys(state.entries),['coach~apply']);
    assert.equal(L.inbox(state.entries,now).length,0);
  }
});
test('pending sorts by due date and scheduled by event start or application cutoff', () => {
  const earlyDeadline = {...coach,id:'early',application_date:null,
    registration_deadline:'2026-11-26T12:00:00+08:00',sessions:band.sessions};
  const state = stateFor([band,coach,earlyDeadline]);
  for (const mail of [band,coach,earlyDeadline]) join(state,mail);
  const ids = status => L.groups(state.entries,now)[status].map(({entry})=>entry.id);
  assert.deepEqual(ids(STATUS.PENDING),['early','coach','coach~apply']);
  for (const id of ['early','coach~apply','coach']) L.setComplete(state,id,true);
  assert.deepEqual(ids(STATUS.SCHEDULED),['coach','band','early','coach~apply']);
});
test('v4 records migrate as exclusive statuses with new original links and opaque course IDs', () => {
  const storage = new Map();
  const adapter = {getItem:k=>storage.get(k) ?? null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  const {application_date, ...briefing} = coach;
  const legacy = {version:3,demo:true,acknowledged:true,clock:'demo',
    courses:[{...V.DEMO_COURSES[0],id:'99001'}],pasted:[],
    status:{coach:'joined',cantonese:'joined',band:'ignored'},checked:{'coach~apply:apply':true},
    saved:{coach:{...briefing,sourceId:'coach',archived:true,body:'旧正文',summary:'旧总结'},
      'coach~apply':{...briefing,id:'coach~apply',sourceId:'coach',application_date,sessions:[],registration_url:undefined},
      'cantonese~3':{...corner,id:'cantonese~3',sourceId:'cantonese',sessions:[K.upcoming(corner,now)[3]]}}};
  adapter.setItem('cep.campus-planner.v3',JSON.stringify(legacy));
  const store = Store.createSchedule(adapter);
  const state = store.load();
  assert.equal(state.version,5);
  assert.deepEqual(Object.fromEntries(Object.entries(state.entries).map(([id,entry])=>[id,entry.status])),
    {band:STATUS.IGNORED,coach:STATUS.ENDED,'coach~apply':STATUS.SCHEDULED,'cantonese~3':STATUS.SCHEDULED});
  assert.equal(state.entries['cantonese~3'].seriesId,'cantonese');
  assert.equal(state.entries.coach.body,undefined);
  assert.equal(state.entries.coach.summary,undefined);
  assert.equal(state.entries.coach.archived,undefined);
  assert.ok(state.entries.coach.original_file);
  assert.notEqual(state.courses[0].id,'99001');
  assert.deepEqual(state.courses[0].meetings,V.DEMO_COURSES[0].meetings);
  assert.ok(store.save(state));
  assert.deepEqual(store.load(),JSON.parse(JSON.stringify(state)));
  assert.deepEqual(JSON.parse(adapter.getItem('cep.campus-planner.v3')),JSON.parse(JSON.stringify(legacy)));
});
test('v2 split and checked flags migrate, malformed storage reloads three demos', () => {
  let raw = JSON.stringify({demo:true,acknowledged:true,clock:'demo',courses:[],pasted:[],
    status:{coach:'joined'},saved:{coach},checked:{'coach:register':true,'coach:apply':true}});
  const store = Store.createSchedule({getItem:k=>k.endsWith('.v2')?raw:null});
  assert.equal(store.load().entries.coach.status,STATUS.SCHEDULED);
  assert.equal(store.load().entries['coach~apply'].status,STATUS.SCHEDULED);
  const invalidFields = JSON.parse(raw);
  invalidFields.saved.coach.images = {not:'a list'};
  for (const bad of ['{invalid JSON',JSON.stringify({demo:false,saved:null}),JSON.stringify({version:99}),
    JSON.stringify(invalidFields)]) {
    raw = bad;
    assert.deepEqual(L.inbox(store.load().entries,now).map(item=>item.id),['cantonese','coach','band']);
  }
});
test('demo fields refer only to local originals and contain no summary or class number', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  for (const mail of V.DEMO_EMAILS) {
    assert.ok(mail.original_file);
    const content = fs.readFileSync(path.join(__dirname,'../mail',mail.original_file),'utf8');
    assert.ok(content.includes('香港时间'));
    assert.doesNotMatch(content,/Delivered[-]To|\bcid:|<(?:script|iframe)\b|<img\b[^>]*\bsrc=["']https?:/i);
    assert.equal(mail.summary,undefined);
    assert.equal(mail.body,undefined);
  }
  for (const course of V.DEMO_COURSES) assert.match(course.id,/^course-/);
});
console.log(passed + ' passed, ' + failed + ' failed');
process.exitCode = failed ? 1 : 0;
