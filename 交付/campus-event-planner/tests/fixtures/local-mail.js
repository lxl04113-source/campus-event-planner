'use strict';

function email(subject, body, headers = {}) {
  const fields = {
    From:'Registrar <sender@example.invalid>',
    To:'student@example.invalid',
    Date:'Tue, 24 Nov 2026 09:00:00 +0800',
    Subject:/[^\x00-\x7f]/.test(subject) ? '=?UTF-8?B?'+Buffer.from(subject).toString('base64')+'?=' : subject,
    'MIME-Version':'1.0',
    'Content-Type':'text/plain; charset=UTF-8',
    ...headers
  };
  return Object.entries(fields).map(([key,value])=>key+': '+value).join('\r\n')+'\r\n\r\n'+body;
}

module.exports = {
  email,
  seminar:email('Campus seminar: Learning design (14 December)',
    'Date\n14 December 2026 (Monday)\nTime\n10:00-11:00 (HKT)\nRegister\n'+
    'If interested, please register on or before 11 December 2026 to receive the Zoom link: https://example.invalid/register'),
  assignment:email('EDT 1000 Assignment reminder',
    'Please submit your assignment.\nSubmission deadline: 15 December 2026 17:30 (HKT).'),
  assignmentZh:email('EDT 2000 作業繳交提醒','請繳交作業。\n繳交截止：2026年12月16日'),
  assignmentMissing:email('EDT 3000 Assignment reminder','Please submit your assignment on the learning platform.'),
  move:email('Rescheduled: Campus seminar',
    'The seminar has been rescheduled.\nOld date: 14 December 2026\nOld time: 10:00-11:00\n'+
    'New date:\n17 December 2026\nNew time:\n14:00-15:00 (HKT)'),
  cancel:email('Cancelled: Campus seminar','The seminar scheduled for 17 December 2026 has been cancelled.'),
  venue:email('Venue change: Campus seminar','New venue:\nRoom B2-13'),
  extended:email('Deadline extended: EDT 1000 Assignment','New deadline: 18 December 2026'),
  registered:email('Registration confirmation: Campus seminar','Your registration for the seminar has been confirmed.'),
  application:email('Scholarship application invitation','Application deadline: 20 December 2026'),
  news:email('Campus newsletter','For your information: our annual report was published on 18 December 2026.'),
  photoNotice:email('Campus event recap','Photos from the campus workshop on 13 December 2026.'),
  sensitive:email('成绩通知','个人成绩发布。\nStudent ID: 12345678')
};
