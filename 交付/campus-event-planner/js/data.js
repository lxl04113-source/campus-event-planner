(function (root) {
  'use strict';
  const T = root.CEP?.time || require('./time');
  const DEMO_NOW = '2026-11-24T20:30:00+08:00';
  const meeting = (weekday, start_time, end_time, from, through, location) =>
    ({weekday, start_time, end_time, from, through, location});
  const DEMO_COURSES = [
    {id:'course-edt6005', code:'EDT 6005', title:'Digital Leadership: Transforming Teaching, Learning and Assessment',
      meetings:[meeting(1,'18:30','21:20','2026-08-31','2026-12-12','D2-LP-10')]},
    {id:'course-scg6041', code:'SCG 6041', title:'Curriculum and Pedagogy Innovation of School Science and Robotics',
      meetings:[meeting(5,'08:30','11:20','2026-09-01','2026-11-29','B4-LP-01 / N-1/F-04')]},
    {id:'course-scg6042', code:'SCG 6042', title:'Assessment in Science and Robotics Education',
      meetings:[meeting(6,'11:30','14:20','2026-09-01','2026-11-29','B4-LP-06')]},
    {id:'course-scg6043', code:'SCG 6043', title:'Principles and Methods in Science and Robotics Education Research',
      meetings:[meeting(5,'17:30','20:20','2026-09-01','2026-10-31','B4-LP-06'),
        meeting(5,'15:30','18:20','2026-11-02','2026-11-21','N-1/F-04')]}
  ];
  const session = (day, start, end) => ({
    event_start:T.keyTimeToIso(day,start), event_end:T.keyTimeToIso(day,end)
  });
  const weekly = [[],[['09:30','11:30']],[['12:30','14:30']],[['14:30','16:30']],
    [['09:30','11:30'],['14:30','16:30']],[['11:30','13:30'],['15:30','16:30']],[]];
  const series = Array.from({length:26}, (_, i) => {
    const day = T.addDays('2026-11-02', i);
    return weekly[T.weekdayOfKey(day)].map(([start,end]) => session(day,start,end));
  }).flat();
  const DEMO_EMAILS = [
    {id:'cantonese', title:'粵語加油站 Cantonese Corner', organizer:'語文教育中心（ASLLC）',
      subject:"11月2日ASLLC推出「粵語加油站」(Cantonese Corner)",
      received_at:'2026-11-24T15:08:00+08:00', location:'ASLLC (B3-G/F-05)', registration:'no',
      series:true, series_period:{from:'2026-11-02',through:'2026-11-27',weekdays:true},
      original_file:'cantonese.html', sessions:series, images:['mail1_image002.jpg','mail1_image004.jpg'],
      notes:['每节最多 10 人，先到先得。','11月23–27日主题：香港流行文化 / 香港體育文化。']},
    {id:'coach', title:'「Coach to Help」简介会', organizer:'Career Development Services, Student Affairs Office',
      subject:"[Briefing Session]香港教育大學 X 聖雅各福群會賽馬會 啟藝學苑「Coach to Help」共融教練計劃 | EdUHK X St. James' Settlement: “Coach to Help”– Coaching People with Disabilities (PWDs)",
      received_at:'2026-11-24T16:51:00+08:00', location:'Online via Zoom', registration:'yes',
      sessions:[session('2026-11-27','14:00','15:00')], registration_url:'https://eduhk.au1.qualtrics.com/jfe/form/SV_ePCzfggT9FgtDhQ',
      original_file:'coach.html', application_date:'2026-12-31', application_title:'共融教練計劃',
      application_poster:'mail2_image001.png', images:['mail2_image001.png'],
      notes:['简介会语言：粵語。','计划申请表仅以海报二维码提供。名额 12 个，限教大全日制学生，须完成第 1–5 部分才可获得证书。',
        '录取后才需参加：2027年3月7日入门课程；ACF 课程 2月21日、28日及3月14日、21日；3–5月实习；4–5月督导；5月26日结业；6–8月暑期实习。']},
    {id:'band', title:'管樂團聖誕音樂匯演 EdUHK Symphonic Band Christmas Showcase', organizer:'香港教育大學管樂團',
      subject:"【誠邀出席】2026-27 香港教育大學管樂團聖誕音樂匯演 / [Invitation] 2026-27 EdUHK Symphonic Band Christmas Showcase",
      received_at:'2026-11-24T17:12:00+08:00', location:'中央廣場 Central Plaza', registration:'unknown',
      original_file:'band.html', poster_note:'海报含个人照片，原型未收录',
      sessions:[session('2026-12-04','12:30','13:30')]}
  ].map(mail=>({...mail,source_type:'preset'}));
  const api = {DEMO_NOW, DEMO_COURSES, DEMO_EMAILS};
  if (typeof module === 'object' && module.exports) module.exports = api;
  (root.CEP ||= {}).data = api;
})(globalThis);
