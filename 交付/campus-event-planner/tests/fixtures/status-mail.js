'use strict';
const base = {
  received_at:'2026-11-24T17:00:00+08:00', source_type:'pasted', location:'测试室'
};
const replyMail = {
  ...base, id:'reply-fixture', title:'回信报名讲座',
  body:'請回覆此電郵報名。', registration:'yes', registration_method:'reply',
  sessions:[{event_start:'2026-12-12T10:00:00+08:00',event_end:'2026-12-12T11:00:00+08:00'}]
};
const dateOnlyMail = {
  ...base, id:'date-fixture', title:'时间待定讲座',
  body:'活动日期：2026年12月12日。', registration:'no', sessions:[{date:'2026-12-12'}]
};
module.exports = {replyMail,dateOnlyMail};
