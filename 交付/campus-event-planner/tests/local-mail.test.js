'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const M = require('../js/local-mail');
const mail = require('./fixtures/local-mail');
const decode = name => M.decode(Buffer.from(mail[name]),'2026-11-24T20:30:00+08:00');

test('split seminar labels yield a timed event and an independent date-only registration cutoff',async()=>{
  const draft = await decode('seminar');
  assert.equal(draft.category,'optional');
  assert.equal(draft.session.event_start,'2026-12-14T10:00:00+08:00');
  assert.equal(draft.session.event_end,'2026-12-14T11:00:00+08:00');
  assert.equal(draft.registration.date,'2026-12-11');
  assert.equal(draft.registration.time,'');
  assert.equal(draft.registration.url,'https://example.invalid/register');
});
test('dated assignment reminders separate submission from attendance in both languages',async()=>{
  for (const [name,date,time] of [['assignment','2026-12-15','17:30'],['assignmentZh','2026-12-16','']]) {
    const draft = await decode(name);
    assert.equal(draft.category,'required');
    assert.deepEqual(draft.deadline,{date,time});
  }
  assert.equal((await decode('assignmentMissing')).category,'review');
});
test('a matching date and time block supplies the end omitted from the opening paragraph',async()=>{
  const read = async (date,slot,extra='') => M.decode(Buffer.from(mail.email('Campus briefing invitation',
    'Our briefing session will be held today (27 Nov 2026). Join us at 2:00 pm!\n\n'+
    'Date\n'+date+'\nTime\n'+slot+'\n'+extra)),'2026-11-24T20:30:00+08:00');
  const date = '27 November 2026 (Friday)';
  const result = await read(date,'2:00 pm – 3:00 pm');
  assert.equal(result.session.event_start,'2026-11-27T14:00:00+08:00');
  assert.equal(result.session.event_end,'2026-11-27T15:00:00+08:00');
  assert.equal((await read('28 November 2026','2:00 pm – 3:00 pm')).session.event_end,null);
  assert.equal((await read(date,'4:00 pm – 5:00 pm')).session.event_end,null);
  assert.equal((await read(date,'2:00 pm – 3:00 pm','Date\n'+date+'\nTime\n2:00 pm – 4:00 pm')).session.event_end,null);
});
test('rescheduling uses explicitly new fields, and cancellation has its own action',async()=>{
  const changed = await decode('move');
  assert.equal(changed.category,'update');
  assert.equal(changed.update,'reschedule');
  assert.equal(changed.session.event_start,'2026-12-17T14:00:00+08:00');
  assert.equal(changed.session.event_end,'2026-12-17T15:00:00+08:00');
  assert.equal((await decode('cancel')).update,'cancel');
});
test('venue, deadline and registration updates remain separate from event-date changes',async()=>{
  const venue = await decode('venue');
  assert.equal(venue.update,'venue');
  assert.equal(venue.location,'Room B2-13');
  const extended = await decode('extended');
  assert.equal(extended.update,'cutoff');
  assert.deepEqual(extended.deadline,{date:'2026-12-18',time:''});
  assert.equal((await decode('registered')).update,'registered');
  const application = await decode('application');
  assert.equal(application.category,'optional');
  assert.equal(application.kind,'deadline');
  assert.deepEqual(application.deadline,{date:'2026-12-20',time:''});
});
test('bulletins and recaps are reference, and sensitive subjects are kept for manual review',async()=>{
  assert.equal((await decode('news')).category,'reference');
  assert.equal((await decode('photoNotice')).category,'reference');
  const draft = await decode('sensitive');
  assert.equal(draft.category,'review');
  assert.equal(draft.sensitive,true);
  assert.ok(!JSON.stringify(draft).includes('12345678'));
});
test('invalid and oversized files are rejected',async()=>{
  await assert.rejects(M.decode(Buffer.from('not a message'),'2026-11-24T20:30:00+08:00'));
  await assert.rejects(M.decode(Buffer.alloc(M.MAX_BYTES+1),'2026-11-24T20:30:00+08:00'));
});
test('automatic import filters notices and saves a short Chinese title and the observed link',async()=>{
  const state = {entries:{}};
  const now = '2026-11-24T20:30:00+08:00';
  assert.equal(M.automatic(state,'bulletin',await decode('news'),now).status,'filtered');
  assert.deepEqual(state.entries,{});
  assert.equal(M.automatic(state,'seminar',await decode('seminar'),now).status,'added');
  assert.equal(state.entries.seminar.title,'校园讲座：学习设计');
  assert.equal(state.entries.seminar.registration_deadline_date,'2026-12-11');
  assert.equal(state.entries.seminar.detail_url,'https://example.invalid/register');
  assert.equal(M.automatic(state,'seminar',await decode('seminar'),now).status,'duplicate');
  assert.equal(M.automatic(state,'task',await decode('assignmentZh'),now).status,'added');
  assert.equal(state.entries.task.title,'EDT 2000 作业提交');
  assert.equal(M.automatic(state,'app',await decode('application'),now).status,'added');
  assert.equal(state.entries['app~apply'].status,'pending');
  assert.equal(state.entries['app~apply'].application_date,'2026-12-20');
});
test('ambiguous dates and unlinked updates cannot silently change the calendar',async()=>{
  const now = '2026-11-24T20:30:00+08:00', state = {entries:{}};
  M.automatic(state,'seminar',await decode('seminar'),now);
  assert.equal(M.automatic(state,'cancel',await decode('cancel'),now).status,'unmatched');
  assert.ok(state.entries.seminar);
  assert.equal(M.automatic(state,'missing',await decode('assignmentMissing'),now).status,'review');
  assert.equal(Object.keys(state.entries).length,1);
});
test('an explicit labelled date block disambiguates the briefing from incidental dates',async()=>{
  const now = '2026-11-24T20:30:00+08:00';
  const draft = await M.decode(Buffer.from(mail.email('活動簡介會',
    'The briefing will be held on 27 Nov 2026 at 2:00 pm!\n'+
    'Date\n27 November 2026 (Friday)\nTime\n2:00 pm – 3:00 pm\nThe next workshop is on 5 December 2026.')),now);
  assert.equal(draft.ambiguous,false);
  const state = {entries:{}};
  assert.equal(M.automatic(state,'briefing',draft,now).status,'added');
  assert.equal(state.entries.briefing.sessions[0].event_end,'2026-11-27T15:00:00+08:00');
  assert.equal(state.entries.briefing.title,'活动简介会');
});
test('updates require an explicit single reference from the same sender and a newer date',async()=>{
  const now = '2026-11-24T20:30:00+08:00', state = {entries:{}};
  const original = mail.seminar.replace('MIME-Version:', 'Message-ID: <seminar@example.invalid>\r\nMIME-Version:');
  const draft = await M.decode(Buffer.from(original),now);
  assert.equal(M.automatic(state,'seminar',draft,now).status,'added');
  const headers = {Date:'Wed, 25 Nov 2026 09:00:00 +0800','In-Reply-To':'<seminar@example.invalid>'};
  const body = 'New date: 17 December 2026\nNew time: 14:00-15:00 (HKT)';
  const create = extra => M.decode(Buffer.from(mail.email('Rescheduled: Campus seminar',body,{...headers,...extra})),now);
  assert.equal(M.automatic(state,'mismatch',await create({From:'Other <other@example.invalid>'}),now).status,'unmatched');
  const update = await create({});
  assert.equal(M.automatic(state,'update',update,now).status,'updated');
  assert.equal(state.entries.seminar.sessions[0].event_start,'2026-12-17T14:00:00+08:00');
  assert.equal(M.automatic(state,'repeat',update,now).status,'unmatched');
});
test('a briefing and its separate application cutoff produce distinct entries',async()=>{
  const now = '2026-11-24T20:30:00+08:00', state = {entries:{}};
  const draft = await M.decode(Buffer.from(mail.email('Campus briefing: volunteering programme',
    'Date: 14 December 2026\nTime: 10:00–11:00 (HKT)\nApplication deadline: 20 December 2026\n'+
    'Apply here: https://example.invalid/apply')),now);
  assert.equal(M.automatic(state,'programme',draft,now).status,'added');
  assert.equal(state.entries.programme.sessions[0].event_start,'2026-12-14T10:00:00+08:00');
  assert.equal(state.entries.programme.status,'scheduled');
  assert.equal(state.entries['programme~apply'].application_date,'2026-12-20');
  assert.equal(state.entries['programme~apply'].application_url,'https://example.invalid/apply');
});
