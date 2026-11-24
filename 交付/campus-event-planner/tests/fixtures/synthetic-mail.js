/* 演示资料：全部为合成资料，不含真实姓名、学生编号、邮箱地址、电话或私人邮件。
 * 地点、单位名称均带“示例 / Demo”字样；链接使用保留域名 example.invalid，不会打开真实网站。
 * 演示时间固定为 2026-12-07（星期一）09:00 香港时间，保证截止状态在任何日期测试都一致。 */
(function (root, factory) {
  var mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CEP = root.CEP || {};
  root.CEP.data = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEMO_NOW = '2026-12-07T09:00:00+08:00';

  var DEMO_COURSES = [
    { id: 'c1', title: '教育心理学导论 DEMO-EDU1001', weekday: 1, start_time: '09:30', end_time: '11:20', location: '课室 A-201（示例）', recurring: true },
    { id: 'c2', title: '学术英语写作 DEMO-ENG1002', weekday: 1, start_time: '14:30', end_time: '16:20', location: '课室 B-105（示例）', recurring: true },
    { id: 'c3', title: '课程与教学设计 DEMO-CUR2003', weekday: 2, start_time: '10:30', end_time: '12:20', location: '课室 A-305（示例）', recurring: true },
    { id: 'c4', title: '数据素养与教育研究 DEMO-RES2004', weekday: 3, start_time: '12:30', end_time: '14:20', location: '电脑室 C-210（示例）', recurring: true },
    { id: 'c5', title: '儿童发展 DEMO-ECE2005', weekday: 4, start_time: '15:30', end_time: '17:20', location: '课室 D-402（示例）', recurring: true },
    { id: 'c6', title: '体育与健康 DEMO-PE1006', weekday: 5, start_time: '09:30', end_time: '11:20', location: '体育馆（示例）', recurring: true }
  ];

  function email(o) { return o; }

  var DEMO_EMAILS = [
    email({
      demo_key: 'e1', batch: 1, label: '案例 1｜中英混合讲座通知',
      from_label: '校园活动通知（模拟）', received_at: '2026-12-01T10:15:00+08:00',
      subject: '[Campus Events] AI in Education Talk｜人工智能与教育讲座',
      body: [
        'Dear students 各位同学，',
        '',
        'You are cordially invited to join our talk on how generative AI is changing classroom practice.',
        '欢迎参加本次讲座，了解生成式人工智能如何改变课堂教学。',
        '',
        'Topic 主题：AI in Education: Opportunities and Risks',
        'Date 日期：9 December 2026 (Wednesday) 星期三',
        'Time 时间：6:30 pm – 8:00 pm',
        'Venue 地点：Lecture Theatre B（示例教学楼）',
        'Online 线上：Zoom link will be sent to registered participants 成功报名者将收到 Zoom 链接',
        'Language 语言：English, with Putonghua Q&A',
        '',
        'Registration 报名：https://example.invalid/register/ai-talk',
        'Please register on or before 8 December 2026 (Tuesday), 12:00 noon. 请于 2026 年 12 月 8 日中午 12:00 前报名。',
        'Seats are limited and allocated on a first-come, first-served basis.',
        '',
        'Organiser 主办：Centre for Learning Innovation (Demo)'
      ].join('\n'),
      preset: {
        is_event: true,
        title: 'AI in Education Talk｜人工智能与教育讲座',
        description: '介绍生成式人工智能如何改变课堂教学的讲座（English, with Putonghua Q&A）。',
        registration_start: null,
        registration_deadline: '2026-12-08T12:00:00+08:00',
        event_start: '2026-12-09T18:30:00+08:00',
        event_end: '2026-12-09T20:00:00+08:00',
        location: 'Lecture Theatre B（示例教学楼）',
        online_url: null,
        registration_url: 'https://example.invalid/register/ai-talk',
        organizer: 'Centre for Learning Innovation (Demo)',
        source_excerpt: 'Date 日期：9 December 2026 (Wednesday) 星期三\nTime 时间：6:30 pm – 8:00 pm\nPlease register on or before 8 December 2026 (Tuesday), 12:00 noon.',
        field_sources: {
          title: 'Topic 主题：AI in Education: Opportunities and Risks',
          registration_deadline: 'Please register on or before 8 December 2026 (Tuesday), 12:00 noon. 请于 2026 年 12 月 8 日中午 12:00 前报名。',
          event_start: 'Date 日期：9 December 2026 (Wednesday) 星期三 / Time 时间：6:30 pm – 8:00 pm',
          event_end: 'Time 时间：6:30 pm – 8:00 pm',
          location: 'Venue 地点：Lecture Theatre B（示例教学楼）',
          online_url: 'Online 线上：Zoom link will be sent to registered participants 成功报名者将收到 Zoom 链接',
          registration_url: 'Registration 报名：https://example.invalid/register/ai-talk',
          organizer: 'Organiser 主办：Centre for Learning Innovation (Demo)'
        },
        uncertain_fields: [],
        missing_fields: ['registration_start', 'online_url'],
        issues: [],
        analysis_note: '线上 Zoom 链接只会在成功报名后发送，邮件中没有提供。'
      }
    }),
    email({
      demo_key: 'e2', batch: 1, label: '案例 2｜繁体中文工作坊通知',
      from_label: '学生发展通知（模拟）', received_at: '2026-12-02T15:40:00+08:00',
      subject: '【學生發展】期末壓力管理工作坊（名額有限）',
      body: [
        '各位同學：',
        '',
        '期末將至，為協助同學調節壓力，學生發展組將舉辦「期末壓力管理工作坊」，透過呼吸練習及時間管理技巧，讓同學以更好狀態迎接考試。',
        '',
        '日期：2026年12月10日（星期四）',
        '時間：上午10時至中午12時',
        '地點：學生活動中心 S-302 室（示例）',
        '對象：全日制本科生',
        '名額：20 人',
        '',
        '報名方法：請於 12月9日（星期三）下午5時前 填妥網上表格：https://example.invalid/forms/stress-workshop',
        '成功報名者將於活動前一天收到確認電郵。',
        '',
        '主辦：學生發展組（示例）'
      ].join('\n'),
      preset: {
        is_event: true,
        title: '期末壓力管理工作坊',
        description: '透過呼吸練習及時間管理技巧調節期末壓力的工作坊，名額 20 人。',
        registration_start: null,
        registration_deadline: '2026-12-09T17:00:00+08:00',
        event_start: '2026-12-10T10:00:00+08:00',
        event_end: '2026-12-10T12:00:00+08:00',
        location: '學生活動中心 S-302 室（示例）',
        online_url: null,
        registration_url: 'https://example.invalid/forms/stress-workshop',
        organizer: '學生發展組（示例）',
        source_excerpt: '日期：2026年12月10日（星期四）\n時間：上午10時至中午12時\n報名方法：請於 12月9日（星期三）下午5時前 填妥網上表格',
        field_sources: {
          title: '學生發展組將舉辦「期末壓力管理工作坊」',
          registration_deadline: '報名方法：請於 12月9日（星期三）下午5時前 填妥網上表格',
          event_start: '日期：2026年12月10日（星期四） / 時間：上午10時至中午12時',
          event_end: '時間：上午10時至中午12時',
          location: '地點：學生活動中心 S-302 室（示例）',
          registration_url: '填妥網上表格：https://example.invalid/forms/stress-workshop',
          organizer: '主辦：學生發展組（示例）'
        },
        uncertain_fields: [],
        missing_fields: ['registration_start', 'online_url'],
        issues: [],
        analysis_note: '报名截止句没有写年份，按同一邮件中的活动年份 2026 理解。'
      }
    }),
    email({
      demo_key: 'e3', batch: 1, label: '案例 3｜招募计划通知',
      from_label: '学生事务通知（模拟）', received_at: '2026-12-04T11:00:00+08:00',
      subject: 'Peer Mentor Scheme 2027 – Call for Applications',
      body: [
        'Dear Students,',
        '',
        'The Peer Mentor Scheme 2027 is now recruiting senior students to support new students in their first semester.',
        '',
        'Application period:',
        '- Application opens: 7 December 2026 (Mon), 10:00 am',
        '- Application deadline: 18 December 2026 (Fri), 11:59 pm',
        '',
        'Compulsory briefing session for applicants:',
        '- Date: 15 December 2026 (Tue)',
        '- Time: 1:00 pm – 2:00 pm',
        '- Venue: Room C-115 (demo campus)',
        '',
        'Apply here: https://example.invalid/apply/peer-mentor-2027',
        'Enquiries: please reply to this mailbox (address removed for testing).',
        '',
        'Organised by: Student Affairs Office (Demo)'
      ].join('\n'),
      preset: {
        is_event: true,
        title: 'Peer Mentor Scheme 2027 申请者简介会',
        description: '朋辈导师计划 2027 招募；申请者须出席简介会。',
        registration_start: '2026-12-07T10:00:00+08:00',
        registration_deadline: '2026-12-18T23:59:00+08:00',
        event_start: '2026-12-15T13:00:00+08:00',
        event_end: '2026-12-15T14:00:00+08:00',
        location: 'Room C-115 (demo campus)',
        online_url: null,
        registration_url: 'https://example.invalid/apply/peer-mentor-2027',
        organizer: 'Student Affairs Office (Demo)',
        source_excerpt: '- Application opens: 7 December 2026 (Mon), 10:00 am\n- Application deadline: 18 December 2026 (Fri), 11:59 pm\n- Date: 15 December 2026 (Tue)\n- Time: 1:00 pm – 2:00 pm',
        field_sources: {
          title: 'The Peer Mentor Scheme 2027 is now recruiting … Compulsory briefing session for applicants',
          registration_start: '- Application opens: 7 December 2026 (Mon), 10:00 am',
          registration_deadline: '- Application deadline: 18 December 2026 (Fri), 11:59 pm',
          event_start: '- Date: 15 December 2026 (Tue) / - Time: 1:00 pm – 2:00 pm',
          event_end: '- Time: 1:00 pm – 2:00 pm',
          location: '- Venue: Room C-115 (demo campus)',
          registration_url: 'Apply here: https://example.invalid/apply/peer-mentor-2027',
          organizer: 'Organised by: Student Affairs Office (Demo)'
        },
        uncertain_fields: [],
        missing_fields: ['online_url'],
        issues: [],
        analysis_note: '日程中的“活动时间”是申请者必须出席的简介会；申请截止（12月18日）晚于简介会。'
      }
    }),
    email({
      demo_key: 'e4', batch: 1, label: '案例 4｜职业讲座通知',
      from_label: '就业辅导通知（模拟）', received_at: '2026-12-03T09:20:00+08:00',
      subject: 'Career Talk: Teaching in International Schools (Limited Seats)',
      body: [
        'Hi all,',
        '',
        'Thinking about teaching overseas after graduation? Join our Career Talk with alumni currently teaching at international schools.',
        '',
        'Date: Wednesday, 9 Dec 2026',
        'Time: 1:00 pm to 2:30 pm',
        'Venue: Career Centre Seminar Room (demo), Block E, 2/F',
        'Registration deadline: 8 Dec 2026 (Tue) 10:00 am',
        'Register: https://example.invalid/careers/intl-teaching',
        '',
        'Light lunch will be provided for registered participants.',
        'Organiser: Career Development Unit (Demo)'
      ].join('\n'),
      preset: {
        is_event: true,
        title: 'Career Talk: Teaching in International Schools',
        description: '由在国际学校任教的校友分享海外教学职业经验，提供简单午餐。',
        registration_start: null,
        registration_deadline: '2026-12-08T10:00:00+08:00',
        event_start: '2026-12-09T13:00:00+08:00',
        event_end: '2026-12-09T14:30:00+08:00',
        location: 'Career Centre Seminar Room (demo), Block E, 2/F',
        online_url: null,
        registration_url: 'https://example.invalid/careers/intl-teaching',
        organizer: 'Career Development Unit (Demo)',
        source_excerpt: 'Date: Wednesday, 9 Dec 2026\nTime: 1:00 pm to 2:30 pm\nRegistration deadline: 8 Dec 2026 (Tue) 10:00 am',
        field_sources: {
          title: 'Career Talk: Teaching in International Schools (Limited Seats)',
          registration_deadline: 'Registration deadline: 8 Dec 2026 (Tue) 10:00 am',
          event_start: 'Date: Wednesday, 9 Dec 2026 / Time: 1:00 pm to 2:30 pm',
          event_end: 'Time: 1:00 pm to 2:30 pm',
          location: 'Venue: Career Centre Seminar Room (demo), Block E, 2/F',
          registration_url: 'Register: https://example.invalid/careers/intl-teaching',
          organizer: 'Organiser: Career Development Unit (Demo)'
        },
        uncertain_fields: [],
        missing_fields: ['registration_start', 'online_url'],
        issues: [],
        analysis_note: ''
      }
    }),
    email({
      demo_key: 'e5', batch: 1, label: '案例 5｜义工日预告',
      from_label: '学会活动通知（模拟）', received_at: '2026-12-03T18:05:00+08:00',
      subject: 'Green Campus Volunteer Day 綠色校園義工日 – save the date!',
      body: [
        'Hi everyone 大家好，',
        '',
        'Save the date! 綠色校園義工日將於 12月12日（星期六）舉行，具體集合時間稍後公布。',
        '活动内容包括校园植树、回收分类摊位及环保工作坊。',
        '',
        'Date 日期：12 Dec (Sat)',
        'Time 時間：To be confirmed 待定（預計半天）',
        'Meeting point 集合地點：Main Entrance（示例）',
        '報名：請於下星期五或之前透過以下連結報名 Please register by next Friday:',
        'https://example.invalid/volunteer/green-day',
        '',
        '主辦 Organiser：Green Campus Society (Demo)'
      ].join('\n'),
      preset: {
        is_event: true,
        title: 'Green Campus Volunteer Day 綠色校園義工日',
        description: '校园植树、回收分类摊位及环保工作坊（预计半天）。',
        registration_start: null,
        registration_deadline: null,
        event_start: null,
        event_end: null,
        location: 'Main Entrance（示例）',
        online_url: null,
        registration_url: 'https://example.invalid/volunteer/green-day',
        organizer: 'Green Campus Society (Demo)',
        source_excerpt: 'Date 日期：12 Dec (Sat)\nTime 時間：To be confirmed 待定（預計半天）\n報名：請於下星期五或之前透過以下連結報名 Please register by next Friday:',
        field_sources: {
          title: 'Green Campus Volunteer Day 綠色校園義工日 – save the date!',
          registration_deadline: '報名：請於下星期五或之前透過以下連結報名 Please register by next Friday:',
          event_start: 'Date 日期：12 Dec (Sat) / Time 時間：To be confirmed 待定（預計半天）',
          event_end: 'Time 時間：To be confirmed 待定（預計半天）',
          location: 'Meeting point 集合地點：Main Entrance（示例）',
          registration_url: 'https://example.invalid/volunteer/green-day',
          organizer: '主辦 Organiser：Green Campus Society (Demo)'
        },
        field_hints: { event_start: { date: '2026-12-12' }, event_end: { date: '2026-12-12' } },
        uncertain_fields: ['event_start', 'event_end', 'registration_deadline'],
        missing_fields: ['registration_start', 'online_url'],
        issues: [
          { field: 'event_start', code: 'time_missing', message: '邮件只写了日期“12 Dec (Sat)”，开始时间“待定”。日期已预填为 2026年12月12日（邮件没有写年份），请补上开始时间。' },
          { field: 'event_end', code: 'end_missing', message: '邮件只说“預計半天”，没有结束时间。没有结束时间就无法完整判断冲突。' },
          { field: 'registration_deadline', code: 'relative_date', message: '邮件写“下星期五 / next Friday”，这是相对日期：可能指 12月4日，也可能指 12月11日。请按原文或向主办方核实后填写。' }
        ],
        analysis_note: '这是一封“预告”邮件，开始时间和报名截止都不明确，系统不会替你猜测。'
      }
    }),
    email({
      demo_key: 'e6', batch: 2, label: '案例 6｜讲座更新通知',
      from_label: '校园活动通知（模拟）', received_at: '2026-12-07T08:30:00+08:00',
      subject: '[UPDATED] AI in Education Talk – venue and time change｜讲座时间及地点更新',
      body: [
        'Dear students 各位同学，',
        '',
        'Please note the following changes to the AI in Education Talk 请留意以下更新：',
        '',
        'New time 新时间：9 December 2026 (Wednesday), 7:00 pm – 8:30 pm',
        'New venue 新地点：Lecture Theatre D（示例教学楼）',
        'Registration deadline remains unchanged: 8 December 2026, 12:00 noon. 报名截止时间不变。',
        '',
        'Registered participants do not need to register again. 已报名同学无须重新报名。',
        'Registration 报名：https://example.invalid/register/ai-talk',
        '',
        'Organiser 主办：Centre for Learning Innovation (Demo)'
      ].join('\n'),
      preset: {
        is_event: true,
        title: 'AI in Education Talk｜人工智能与教育讲座',
        description: '讲座时间及地点更新：改为 19:00–20:30，地点改为 Lecture Theatre D。',
        registration_start: null,
        registration_deadline: '2026-12-08T12:00:00+08:00',
        event_start: '2026-12-09T19:00:00+08:00',
        event_end: '2026-12-09T20:30:00+08:00',
        location: 'Lecture Theatre D（示例教学楼）',
        online_url: null,
        registration_url: 'https://example.invalid/register/ai-talk',
        organizer: 'Centre for Learning Innovation (Demo)',
        source_excerpt: 'New time 新时间：9 December 2026 (Wednesday), 7:00 pm – 8:30 pm\nNew venue 新地点：Lecture Theatre D（示例教学楼）',
        field_sources: {
          title: 'Please note the following changes to the AI in Education Talk 请留意以下更新',
          registration_deadline: 'Registration deadline remains unchanged: 8 December 2026, 12:00 noon.',
          event_start: 'New time 新时间：9 December 2026 (Wednesday), 7:00 pm – 8:30 pm',
          event_end: 'New time 新时间：9 December 2026 (Wednesday), 7:00 pm – 8:30 pm',
          location: 'New venue 新地点：Lecture Theatre D（示例教学楼）',
          registration_url: 'Registration 报名：https://example.invalid/register/ai-talk',
          organizer: 'Organiser 主办：Centre for Learning Innovation (Demo)'
        },
        uncertain_fields: [],
        missing_fields: ['registration_start', 'online_url'],
        issues: [],
        analysis_note: '这是一封更新邮件：时间和地点有变，报名截止不变。'
      }
    }),
    email({
      demo_key: 'e7', batch: 2, label: '案例 7｜合唱团招募',
      from_label: '学会活动通知（模拟）', received_at: '2026-11-27T12:00:00+08:00',
      subject: 'Christmas Choir – Audition Sign-up 聖誕合唱團招募',
      body: [
        'Love singing? 喜歡唱歌嗎？',
        '',
        'The Christmas Choir is looking for new members to perform at the Christmas Concert.',
        'Audition date 試音日期：11 December 2026 (Friday)',
        'Audition time 時間：4:00 pm – 6:00 pm',
        'Venue 地點：Music Room M-01（示例）',
        'Sign-up deadline 報名截止：4 December 2026 (Friday) 11:59 pm',
        'Sign up 報名：https://example.invalid/choir/audition',
        'Organiser 主辦：Music Society (Demo)'
      ].join('\n'),
      preset: {
        is_event: true,
        title: 'Christmas Choir Audition 聖誕合唱團試音',
        description: '聖誕合唱團招募新成员的试音。',
        registration_start: null,
        registration_deadline: '2026-12-04T23:59:00+08:00',
        event_start: '2026-12-11T16:00:00+08:00',
        event_end: '2026-12-11T18:00:00+08:00',
        location: 'Music Room M-01（示例）',
        online_url: null,
        registration_url: 'https://example.invalid/choir/audition',
        organizer: 'Music Society (Demo)',
        source_excerpt: 'Audition date 試音日期：11 December 2026 (Friday)\nAudition time 時間：4:00 pm – 6:00 pm\nSign-up deadline 報名截止：4 December 2026 (Friday) 11:59 pm',
        field_sources: {
          title: 'Christmas Choir – Audition Sign-up 聖誕合唱團招募',
          registration_deadline: 'Sign-up deadline 報名截止：4 December 2026 (Friday) 11:59 pm',
          event_start: 'Audition date 試音日期：11 December 2026 (Friday) / Audition time 時間：4:00 pm – 6:00 pm',
          event_end: 'Audition time 時間：4:00 pm – 6:00 pm',
          location: 'Venue 地點：Music Room M-01（示例）',
          registration_url: 'Sign up 報名：https://example.invalid/choir/audition',
          organizer: 'Organiser 主辦：Music Society (Demo)'
        },
        uncertain_fields: [],
        missing_fields: ['registration_start', 'online_url'],
        issues: [],
        analysis_note: ''
      }
    }),
    email({
      demo_key: 'e8', batch: 2, label: '案例 8｜系统通知',
      from_label: '资讯科技支援（模拟）', received_at: '2026-12-07T08:45:00+08:00',
      subject: 'System maintenance notice 系統維護通知',
      body: [
        'Dear users,',
        '',
        'The online learning platform will undergo scheduled maintenance on 10 December 2026, 2:00 am – 4:00 am.',
        'During this period some services may be unavailable. 維護期間部分服務可能暫停，敬請留意。',
        'No action is required from students.',
        '',
        'IT Support (Demo)'
      ].join('\n'),
      preset: {
        is_event: false,
        title: 'System maintenance notice 系統維護通知',
        description: '网上学习平台系统维护通知，学生无须采取行动。',
        registration_start: null,
        registration_deadline: null,
        event_start: null,
        event_end: null,
        location: null,
        online_url: null,
        registration_url: null,
        organizer: 'IT Support (Demo)',
        source_excerpt: 'The online learning platform will undergo scheduled maintenance on 10 December 2026, 2:00 am – 4:00 am.\nNo action is required from students.',
        field_sources: {},
        uncertain_fields: [],
        missing_fields: [],
        issues: [{ field: 'is_event', code: 'not_event', message: '邮件有日期，但内容是系统维护通知，不是需要报名或出席的活动。' }],
        analysis_note: '未确认是活动邮件：这是系统维护通知。'
      }
    })
  ];

  return { DEMO_NOW: DEMO_NOW, DEMO_COURSES: DEMO_COURSES, DEMO_EMAILS: DEMO_EMAILS };
});
