'use strict';
const assert = require('node:assert/strict');
const localMail = require('../交付/campus-event-planner/tests/fixtures/local-mail');
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const out = path.resolve('.work/screenshots');
const profile = fs.mkdtempSync(path.resolve('.work/edge-test-'));
fs.mkdirSync(out, {recursive:true});
const home = pathToFileURL(path.resolve('交付/campus-event-planner/index.html')).href;
const browser = spawn(EDGE, ['--headless=new','--disable-gpu','--disable-background-networking',
  '--disable-component-update','--disable-sync','--disable-extensions','--no-first-run',
  '--no-default-browser-check','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND',
  '--remote-debugging-port=0','--user-data-dir=' + profile,'about:blank'], {stdio:'ignore', windowsHide:true});
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const errors = [], external = [];
let ws, id = 0, dialog = '', acceptDialog = true, tests = 0;
const requests = new Map();
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const call = ++id;
  requests.set(call, {resolve, reject});
  ws.send(JSON.stringify({id:call,method,params,sessionId}));
});
async function evaluate(expression,sessionId) {
  const result = await send('Runtime.evaluate', {expression,returnByValue:true,awaitPromise:true},sessionId);
  if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}
async function until(expression,sessionId) {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await evaluate(expression,sessionId)) return;
    await pause(70);
  }
  throw Error('Timed out waiting for ' + expression);
}
const q = JSON.stringify;
const click = selector => evaluate('setTimeout(() => document.querySelector(' + q(selector) + ').click(), 0); true');
const text = value => 'document.body.innerText.includes(' + q(value) + ')';
async function field(selector, value, type = 'input') {
  await evaluate('(() => {const e=document.querySelector(' + q(selector) + '); e.value=' + q(value) +
    ';e.dispatchEvent(new Event(' + q(type) + ',{bubbles:true}));return e.value})()');
}
async function shot(name,sessionId) {
  await checkLayout(name,sessionId);
  const image = await send('Page.captureScreenshot', {format:'png',captureBeyondViewport:false},sessionId);
  fs.writeFileSync(path.join(out,name+'.png'), Buffer.from(image.data,'base64'));
}
async function checkLayout(name,sessionId) {
  assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth',sessionId), name + ' horizontal overflow');
  assert.ok(await evaluate('[...document.querySelectorAll("dialog[open], .timeline")].every(e=>e.scrollWidth<=e.clientWidth)',sessionId), name + ' internal horizontal overflow');
  assert.ok(!(await evaluate(text('\ufffd'),sessionId)), name + ' replacement character');
}
function pass(name) { tests++; console.log('PASS Edge ' + name); }
async function main() {
  const portFile = path.join(profile,'DevToolsActivePort');
  for (let attempt = 0; attempt < 180 && !fs.existsSync(portFile); attempt++) await pause(100);
  const [port] = fs.readFileSync(portFile,'utf8').trim().split(/\r?\n/);
  const targets = await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {ws.onopen=resolve;ws.onerror=reject;});
  ws.onmessage = ({data}) => {
    const msg = JSON.parse(data);
    if (msg.id) {
      const call = requests.get(msg.id);
      requests.delete(msg.id);
      if (msg.error) call.reject(Error(msg.error.message));
      else call.resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    } else if (msg.method === 'Runtime.consoleAPICalled' && ['error','warning','assert'].includes(msg.params.type)) {
      errors.push(msg.params.type);
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      errors.push(msg.params.entry.text);
    } else if (msg.method === 'Network.requestWillBeSent' && /^https?:/.test(msg.params.request.url)) {
      external.push(msg.params.request.url);
    } else if (msg.method === 'Page.javascriptDialogOpening') {
      dialog = msg.params.message;
      void send('Page.handleJavaScriptDialog', {accept:acceptDialog},msg.sessionId);
    }
  };
  for (const name of ['Runtime','Page','Log','Network']) await send(name+'.enable');
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await send('Page.navigate',{url:home});
  const action = (name,value) => '[data-action="'+name+'"]'+(value===undefined?'':'[data-value="'+value+'"]');
  const press = (name,value) => click(action(name,value));
  const see = value => until(text(value));
  const absent = value => until('!'+text(value));
  const chooseDay = async date => {
    await press('month');
    await until('!!document.querySelector(".month")');
    for (let n=0;n<14;n++) {
      const selector = '.month '+action('day',date);
      if (await evaluate('!!document.querySelector('+q(selector)+')')) {
        await click(selector);
        await until('!document.querySelector(".month")');
        return;
      }
      const heading = await evaluate('document.querySelector("main h1").textContent');
      const next = (date.slice(0,4)+date.slice(5,7)) >
        heading.replace(/(\d+)年(\d+)月/,(_,y,m)=>y+m.padStart(2,'0'));
      await press('shift-month',next?'1':'-1');
      await until('document.querySelector("main h1").textContent !== '+q(heading));
    }
    throw Error('Cannot select '+date);
  };
  const closed = () => until('!document.querySelector("#panel").open');
  const open = kind => press(kind);
  const modalText = value => until('document.querySelector("#panel").innerText.includes('+q(value)+')');
  const count = selector => evaluate('document.querySelectorAll('+q(selector)+').length');
  const checkCopy = async () => {
    const forbidden = ['由你标记','不会代你报名','邮件未写截止','未注明时间','邮件未提及报名','邮件未找到截止时间','场次海报未标上午或下午',
      '原文依据','查看原邮件','語文教育中心的粵語會話練習','線上簡介會，11月27日','中央廣場举行。',
      '无法判断','原型未收录','Gemini 适配器'];
    const content = await evaluate('document.querySelector("#app").textContent + document.querySelector("#panel").textContent');
    for (const phrase of forbidden) assert.ok(!content.includes(phrase),phrase);
  };
  const resize = (width,mobile,sessionId) =>
    send('Emulation.setDeviceMetricsOverride',{width,height:mobile?844:1040,deviceScaleFactor:1,mobile},sessionId);
  const group = (status,extra='') => '[data-group="'+status+'"]'+extra;
  const groupTitles = status => evaluate('[...document.querySelectorAll('+q(group(status)+' .task-title')+')].map(item=>item.textContent)');
  const state = () => evaluate('JSON.parse(localStorage.getItem("cep.campus-planner.v5"))');
  const statusIs = (id,status) => until('JSON.parse(localStorage.getItem("cep.campus-planner.v5")).entries['+q(id)+']?.status==='+q(status));
  const pendingAction = id => press('act-on-schedule',id);
  const fast = async (date, close = true) => {
    await open('settings');
    await modalText('测试用：模拟时间流逝');
    if (await count(action('fast',date))) await press('fast',date);
    else {
      await field('[name=simulated]',date);
      await click('[data-form=clock] button');
    }
    await modalText(date.slice(11));
    if (close) { await press('back'); await closed(); }
  };
  const reset = async () => {
    await open('settings');
    await modalText('重新载入演示资料');
    await press('reload');
    await modalText('已重新载入演示资料');
    await press('back');
    await closed();
  };
  const first = async (id, progress) => {
    const selector = '.card '+action('join',id);
    await until('!!document.querySelector('+q(selector)+')');
    assert.equal(await count('#panel article'),1);
    if (progress) await modalText(progress);
  };
  const joinAll = async (corner, band) => {
    await open('inbox');
    await first('cantonese');
    if (corner) {
      await press('join','cantonese');
      await modalText('选择尚未开始的场次');
      assert.equal(await count('[name=session]'),5);
      assert.equal(await count('[data-form=sessions] button:disabled'),1);
      const sessionLayout = await count('.sidebar')?'电脑场次选择':'手机场次选择';
      assert.equal(await count('.session-group'),3);
      assert.ok(await evaluate('[...document.querySelectorAll(".session-group h3, .session-group label span")].every(e=>{const r=document.createRange();r.selectNodeContents(e);return r.getClientRects().length===1 && r.getBoundingClientRect().right<=e.closest("article").getBoundingClientRect().right})'));
      await click('[name=all-sessions]');
      await until('document.querySelectorAll("[name=session]:checked").length===5');
      await click('[name=all-sessions]');
      await until('document.querySelector("[data-form=sessions] button:not([type])").disabled');
      await click('[name=all-sessions]');
      await until('document.querySelectorAll("[name=session]:checked").length===5');
      await checkLayout(sessionLayout);
      await click('[data-form=sessions] button:not([type])');
    } else await press('ignore','cantonese');
    await first('coach','2 / 3');
    await press('join','coach');
    await first('band','3 / 3');
    assert.equal(await count('article img'),0);
    await press(band?'join':'ignore','band');
    await closed();
  };
  const desktopDay = async date => {
    const selector = '.sidebar '+action('day',date);
    for (let i=0;i<14;i++) {
      if (await count(selector)) {
        await click(selector);
        await until('document.querySelector('+q(selector)+')?.getAttribute("aria-pressed")==="true"');
        return;
      }
      const heading = await evaluate('document.querySelector(".sidebar h1").textContent');
      const month = heading.replace(/(\d+)年(\d+)月/,(_,y,m)=>y+'-'+m.padStart(2,'0'));
      await press('shift-month',date.slice(0,7)>month?'1':'-1');
      await until('document.querySelector(".sidebar h1").textContent!=='+q(heading));
    }
    throw Error('Cannot select '+date);
  };
  const marks = date => evaluate('document.querySelector('+q('.sidebar '+action('day',date)+' span')+')?.textContent');
  const courseMark = (area,date) => count(area+' '+action('day',date)+'[aria-label$="有课程"]');
  async function locateFromSidebar(id,date,part) {
    await click('.sidebar '+action('detail',id));
    const selected = '.sidebar '+action('day',date)+'[aria-pressed=true]';
    const target = '.day-column '+action('detail',id+'|'+part);
    await until('document.querySelector('+q(selected)+') && !document.querySelector("#panel").open');
    assert.ok(await evaluate('document.activeElement.matches('+q(target)+')'));
    assert.ok(await evaluate(`(() => {
      const item = document.querySelector(${q(target)});
      const bounds = item.getBoundingClientRect();
      const viewport = item.closest('.timeline')?.getBoundingClientRect();
      const top = Math.max(0,viewport?.top || 0);
      const bottom = Math.min(innerHeight,viewport?.bottom || innerHeight);
      return bounds.height > 0 && bounds.top >= top - 1 && bounds.bottom <= bottom + 1;
    })()`),id+' is visible in the calendar');
  }
  async function openLocalOriginal(selector,name,expectedImages,expectedTables) {
    const link = await evaluate('(() => {const a=document.querySelector('+q(selector)+'); a.scrollIntoView({block:"center"});'+
      'const r=a.getBoundingClientRect();return {href:a.href,x:r.left+r.width/2,y:r.top+r.height/2,target:a.target,rel:a.rel};})()');
    assert.equal(link.target,'_blank');
    assert.equal(link.rel,'noopener noreferrer');
    assert.ok(link.href.endsWith('/mail/'+name+'.html'));
    const originalTargets = new Set((await send('Target.getTargets')).targetInfos.map(target=>target.targetId));
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:link.x,y:link.y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:link.x,y:link.y,button:'left',clickCount:1});
    let target;
    for (let n=0;n<50 && !target;n++) {
      target = (await send('Target.getTargets')).targetInfos.find(item=>!originalTargets.has(item.targetId) && item.url===link.href);
      if (!target) await pause(60);
    }
    assert.ok(target,'未打开新标签页：'+name);
    const {sessionId} = await send('Target.attachToTarget',{targetId:target.targetId,flatten:true});
    try {
      for (const domain of ['Runtime','Page','Log','Network']) await send(domain+'.enable',{},sessionId);
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0},sessionId);
      await resize(1440,false,sessionId);
      const oldNavigation = await evaluate('performance.timeOrigin',sessionId);
      await send('Page.reload',{},sessionId);
      await until('performance.timeOrigin!==' + oldNavigation + ' && document.readyState==="complete" && !!document.querySelector(".mail-content")',sessionId);
      assert.equal(await evaluate('document.querySelector(".mail-metadata h1").textContent===document.title',sessionId),true);
      assert.ok(await evaluate('document.querySelector(".mail-metadata").innerText.includes("香港时间")',sessionId));
      assert.equal(await evaluate('document.querySelectorAll(".mail-content table").length',sessionId),expectedTables);
      const pictures = await evaluate('[...document.images].map(img=>[img.getAttribute("src"),img.naturalWidth,img.naturalHeight])',sessionId);
      assert.equal(pictures.length,expectedImages);
      assert.ok(pictures.every(([src,width,height])=>src.startsWith('../assets/mail/') && width>1 && height>1));
      assert.equal(await evaluate(text('原型未收录'),sessionId),false);
      assert.equal(await evaluate('document.querySelectorAll("script,iframe,object,form,[srcset],[ping]").length',sessionId),0);
      await shot('v5-desktop-mail-'+name,sessionId);
      await resize(390,true,sessionId);
      await checkLayout('390px 原邮件 '+name,sessionId);
    } finally {
      await send('Target.closeTarget',{targetId:target.targetId});
      await send('Page.bringToFront');
    }
  }

  await see('课程作业原型');
  const courses = async () => (await state()).courses;
  const loadExample = async () => {
    await modalText('载入课程表');
    await press('use-example');
    await modalText('演示识别结果');
    assert.equal(await count('.timetable-rows tr'),5);
    assert.equal(await count('[data-form=timetable] [name=id]'),0);
    assert.ok(!(await evaluate(text('班号'))));
    assert.equal(await evaluate('document.querySelector(".timetable-rows [name=code]").value'),'EDT 6005');
    await checkLayout('课程表预设');
    await click('[data-form=timetable] button:not([type])');
    await see('已载入 4 门课程');
  };
  assert.deepEqual(await courses(),[]);
  assert.equal(await courseMark('.week','2026-11-27'),0);
  await press('load-timetable');
  await modalText('上传图片');
  await press('timetable-image');
  await until('document.querySelector("#panel img")?.naturalWidth>0');
  await press('back');
  await loadExample();
  await closed();
  assert.equal((await courses()).length,4);
  await see('3 个新活动 · 最早 11月25日');
  await see('现在 20:30');
  assert.equal(await count('.week'),1);
  assert.equal(await count('.hour'),25);
  assert.equal(await count('.all-day'),0,'empty all-day section is hidden');
  assert.equal(await courseMark('.week','2026-11-27'),1);
  assert.equal(await courseMark('.week','2026-11-26'),0);
  await press('month');
  await until('!!document.querySelector(".month")');
  assert.equal(await courseMark('.month','2026-11-27'),1);
  assert.equal(await courseMark('.month','2026-11-26'),0);
  const dateColors = '.month '+action('day','2026-11-27')+' b';
  assert.notEqual(await evaluate('getComputedStyle(document.querySelector('+q(dateColors)+')).backgroundColor'),
    'rgba(0, 0, 0, 0)','course date number has a visible background');
  await shot('v5-mobile-course-days');
  await press('exit-month');
  await until('!!document.querySelector(".week")');
  pass('手机周条和月历只在实际有课的日期显示课程标记');
  pass('390px 初始空课程表、首次提示入口、缩略图和示例载入');

  await open('inbox');
  await first('cantonese','1 / 3');
  await checkCopy();
  assert.deepEqual(await evaluate('[...document.querySelector(".inbox-pages article").children].map(e=>[e.tagName,e.className])'),
    [['H2',''],['DIV','key-info'],['DIV','posters'],['A','original-link'],['DIV','row']]);
  const keyLines = () => evaluate('[...document.querySelectorAll(".key-info p")].map(item=>item.textContent)');
  assert.deepEqual(await keyLines(),['活动时间：2026年11月2日至27日，逢工作日（场次见海报）',
    '地点：ASLLC (B3-G/F-05)','报名方式：无需报名']);
  await shot('v5-mobile-inbox');
  assert.equal(await count('[data-action=page-mail]:disabled[data-value="-1"]'),1);
  await press('page-mail','1');
  await first('coach','2 / 3');
  assert.deepEqual(await keyLines(),['活动时间：2026年11月27日（星期五）14:00–15:00',
    '申请截止：2026年12月31日（星期四）','地点：Online via Zoom','报名方式：需报名']);
  await evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight"}))');
  await first('band','3 / 3');
  assert.deepEqual(await keyLines(),['活动时间：2026年12月4日（星期五）12:30–13:30','地点：中央廣場 Central Plaza']);
  assert.equal(await count('#panel .posters'),0);
  await checkCopy();
  assert.equal(await count('[data-action=page-mail]:disabled[data-value="1"]'),1);
  await evaluate('for (const [name,x] of [["touchstart",100],["touchend",240]]) {const event=new Event(name);Object.defineProperty(event,"changedTouches",{value:[{clientX:x,clientY:200}]});document.querySelector("#panel").dispatchEvent(event)}');
  await first('coach','2 / 3');
  await evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowLeft"}))');
  await first('cantonese','1 / 3');
  pass('翻页箭头、键盘、滑动、进度和边界');

  assert.equal(await count('.inbox-pages article :is(pre,dl,details)'),0);
  assert.equal(await count('.inbox-pages .original-link[target="_blank"][href="mail/cantonese.html"]'),1);
  await click('.posters button');
  await modalText('粵語加油站场次时间表');
  await press('back');
  await first('cantonese');
  await press('back');
  await closed();
  pass('关键信息逐行且只含已知字段，卡片顺序、原邮件链接及海报放大');

  await joinAll(true,false);
  for (const [date,n] of [['2026-11-25',1],['2026-11-26',2],['2026-11-27',3]]) {
    await chooseDay(date);
    assert.equal(await count('.block.event'),n);
  }
  await see('SCG 6041');
  await click('.block.course');
  await modalText('每周重复');
  assert.ok(await evaluate('document.querySelector("#panel").innerText.includes("08:30–11:20")'));
  assert.ok(!(await evaluate('document.querySelector("#panel").innerText.includes("当日时间轴")')));
  await shot('v5-course-detail');
  await press('back');
  await closed();
  await absent('SCG 6043');
  await see('B4-LP-01 / N-1/F-04');
  assert.deepEqual(await evaluate('[...document.querySelectorAll(".status-label")].map(item=>item.textContent)'),['待处理','已安排']);
  await shot('v5-mobile-day');
  await chooseDay('2026-11-30');
  await see('EDT 6005');
  await chooseDay('2026-12-14');
  await absent('EDT 6005');
  await press('today');
  await see('当日日程');
  assert.equal(await count('#app .task'),0);
  await open('settings');
  await modalText('我的日程');
  await press('my-schedule');
  await modalText('待处理（2）');
  await modalText('已安排（1）');
  await modalText('已结束（0）');
  assert.deepEqual(await groupTitles('pending'),['报名：「Coach to Help」简介会','申请：共融教練計劃']);
  assert.equal(await count('details[data-group=ended][open]'),0);
  await press('back');
  await modalText('已忽略的活动');
  await press('back');
  await closed();
  pass('场次选择和逐封推进保留，手机按日显示标签，设置可查看完整三组');

  await press('week','7');
  await see('2026年12月1日');
  await press('week','-7');
  await see('2026年11月24日');
  await open('settings');
  await modalText('已忽略的活动');
  await press('restore','band');
  await modalText('已恢复');
  await press('back');
  await closed();
  await see('1 个新活动');
  pass('手机周条、忽略与设置恢复');

  await reset();
  await resize(899,false);
  await until('!!document.querySelector(".week")');
  await resize(900,false);
  await until('!!document.querySelector(".sidebar")');
  await resize(1440,false);
  assert.deepEqual(await courses(),[]);
  assert.equal(await courseMark('.sidebar','2026-11-27'),0);
  await open('inbox');
  await first('cantonese','1 / 3');
  await checkCopy();
  await press('back');
  await closed();
  await desktopDay('2026-12-12');
  assert.equal(await count('.day-column [data-action=today]'),0);
  await press('today');
  await see('回到今天');
  await see('2026年11月24日');
  await press('load-timetable');
  await modalText('上传图片');
  await send('DOM.enable');
  async function upload(pathname) {
    const {root} = await send('DOM.getDocument');
    const {nodeId} = await send('DOM.querySelector',{nodeId:root.nodeId,selector:'[name=timetable-file]'});
    await send('DOM.setFileInputFiles',{nodeId,files:[path.resolve(pathname)]});
  }
  await upload('参考资料/真实素材_原件/b34e22ad40b8f2b79ae6f6d01fa987f.png');
  await modalText('演示识别结果');
  assert.equal(await count('.timetable-rows tr'),5);
  await press('add-timetable-row');
  await until('document.querySelectorAll(".timetable-rows tr").length===6');
  await press('remove-timetable-row','5');
  await until('document.querySelectorAll(".timetable-rows tr").length===5');
  await checkLayout('1440px 课程表面板');
  await upload('交付/campus-event-planner/assets/mail/mail2_image001.png');
  await modalText('仅支持识别示例截图，其他图片请手动输入。');
  assert.equal(await count('.timetable-rows tr'),0);
  await until('document.querySelector("#panel img").src.startsWith("blob:") && document.querySelector("#panel img").naturalWidth>0');
  await loadExample();
  await press('load-timetable');
  await modalText('上传图片');
  await press('use-example');
  await modalText('演示识别结果');
  await field('.timetable-rows tr:first-child [name=location]','测试地点');
  await click('[data-form=timetable] button:not([type])');
  await modalText('将替换现有的 4 门课程');
  await press('back');
  await modalText('演示识别结果');
  assert.equal((await courses())[0].meetings[0].location,'D2-LP-10');
  assert.equal(await evaluate('document.querySelector(".timetable-rows [name=location]").value'),'测试地点');
  await click('[data-form=timetable] button:not([type])');
  await modalText('将替换现有的 4 门课程');
  await press('replace-timetable');
  await closed();
  assert.equal((await courses())[0].meetings[0].location,'测试地点');
  pass('桌面入口、月份回今天、空课程表省略冲突提示、两类上传和替换确认');
  await open('inbox');
  await first('cantonese','1 / 3');
  assert.ok(await evaluate('document.querySelector("#panel").matches(":modal")'));
  assert.ok(await evaluate('Math.abs(document.querySelector("#panel").getBoundingClientRect().top*2+document.querySelector("#panel").offsetHeight-innerHeight)<3'));
  await shot('v5-desktop-inbox');
  await openLocalOriginal('.inbox-pages .original-link','cantonese',2,0);
  await press('page-mail','1');
  await first('coach','2 / 3');
  await openLocalOriginal('.inbox-pages .original-link','coach',3,2);
  await press('page-mail','1');
  await first('band','3 / 3');
  await openLocalOriginal('.inbox-pages .original-link','band',0,0);
  pass('三封原邮件实开新标签，保留表格和五张本地图，390px 和 1440px 正常');
  await press('back');
  await closed();
  await joinAll(true,true);
  await desktopDay('2026-11-27');
  await see('2026年11月27日');
  assert.equal(await marks('2026-11-27'),'●');
  assert.equal(await marks('2026-11-21'),'');
  assert.equal(await courseMark('.sidebar','2026-11-27'),1);
  assert.equal(await courseMark('.sidebar','2026-11-26'),0);
  await desktopDay('2026-12-14');
  assert.equal(await courseMark('.sidebar','2026-12-14'),0);
  await locateFromSidebar('band','2026-12-04','0');
  await shot('v5-desktop-located-event');
  await click('.block[data-value="band|0"]');
  await modalText('12:30–13:30');
  await checkCopy();
  assert.equal(await count('#panel a.original-link[href="mail/band.html"]'),1);
  assert.equal(await count('#panel .posters, #panel .mini'),0);
  await shot('v5-desktop-detail-band');
  await press('back');
  await closed();
  await locateFromSidebar('cantonese','2026-11-25','0');
  await locateFromSidebar('coach~apply','2026-12-31','apply');
  await locateFromSidebar('coach','2026-11-27','0');
  pass('左栏跨月定位到单场、下一场与待申请截止项，焦点落在日历对应项目');
  assert.equal(await count('.sidebar .task'),4);
  assert.deepEqual(await groupTitles('pending'),['报名：「Coach to Help」简介会','申请：共融教練計劃']);
  assert.deepEqual(await groupTitles('scheduled'),['粵語加油站 Cantonese Corner','管樂團聖誕音樂匯演 EdUHK Symphonic Band Christmas Showcase']);
  assert.ok(await evaluate(text('共 5 场 · 下一场 11月25日（星期三）14:30')));
  assert.ok(await evaluate('document.querySelector(".sidebar").getBoundingClientRect().right < document.querySelector(".day-column").getBoundingClientRect().right'));
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:640,deviceScaleFactor:1,mobile:false});
  assert.ok(await evaluate(`(() => {
    const sidebar = document.querySelector('.sidebar');
    const timeline = document.querySelector('.timeline');
    sidebar.scrollTop = 100;
    return sidebar.scrollTop > 0 && document.documentElement.scrollHeight === innerHeight &&
      timeline.getBoundingClientRect().bottom >= innerHeight - 12;
  })()`),'long sidebar scrolls independently and the timeline fills the desktop viewport');
  await shot('v5-desktop-short-window');
  await resize(1440,false);
  assert.ok(await evaluate('document.querySelector(".timeline").scrollTop > 0'));
  assert.equal(await count('.task input'),0);
  assert.equal(await count('.task [data-action=act-on-schedule]'),2);
  assert.equal(await count(group('scheduled')+' .task-actions span'),0);
  assert.deepEqual(await evaluate('[...document.querySelectorAll("[data-group=pending] .task p")].map(e=>e.textContent)'),
    ['活动时间：2026年11月27日（星期五）14:00–15:00','申请截止：2026年12月31日（星期四）']);
  await checkCopy();
  await click('.block[data-value="coach|0"]');
  await modalText('待处理');
  await checkCopy();
  assert.equal(await count('#panel a.original-link[href="mail/coach.html"]'),1);
  assert.equal(await count('#panel .posters img'),0);
  assert.equal(await count('#panel .mini'),0);
  assert.equal(await count('#panel :is(dl,pre)'),0);
  await shot('v5-desktop-detail-coach');
  assert.ok(await evaluate('document.querySelector(".drawer").getBoundingClientRect().left > document.querySelector(".sidebar").getBoundingClientRect().right'));
  await press('back');
  await closed();
  await desktopDay('2026-12-31');
  assert.equal(await marks('2026-12-31'),'▲');
  await see('申请截止');

  await pendingAction('coach~apply');
  await modalText('共融教練計劃海报及申请二维码');
  await until('document.querySelector("#panel img").naturalWidth>0');
  await press('back');
  await modalText('你完成申请了吗？');
  await press('back');
  await closed();
  pass('三封真实邮件分别落入两组，日历标记、抽屉、二维码及布局保留');

  await evaluate('window.open=(...args)=>{window.opened=args}; document.hasFocus=()=>true');
  async function returnFromExternal() {
    dialog = '';
    await evaluate('delete window.opened');
    await pendingAction('coach');
    await until('!!window.opened');
    assert.equal(dialog,'');
    assert.deepEqual(await evaluate('window.opened'),[CEP_REGISTRATION,'_blank','noopener,noreferrer']);
    await evaluate('window.dispatchEvent(new Event("blur"));window.dispatchEvent(new Event("focus"))');
    await modalText('你完成报名了吗？');
  }
  const CEP_REGISTRATION = 'https://eduhk.au1.qualtrics.com/jfe/form/SV_ePCzfggT9FgtDhQ';
  await returnFromExternal();
  await press('back');
  await closed();
  await see('报名：「Coach to Help」简介会');
  await returnFromExternal();
  await press('return-done','coach');
  await closed();
  await see('已报名');
  assert.deepEqual(await groupTitles('pending'),['申请：共融教練計劃']);
  assert.deepEqual((await groupTitles('scheduled')).slice(0,2),['粵語加油站 Cantonese Corner','「Coach to Help」简介会']);
  assert.equal(await count('.task [data-action=act-on-schedule]'),1);
  await desktopDay('2026-11-27');
  await click('.block[data-value="coach|0"]');
  await modalText('改回未报名');
  await press('undo-completion','coach');
  await modalText('待处理');
  await statusIs('coach','pending');
  await press('back');
  await closed();
  await returnFromExternal();
  await press('return-done','coach');
  await closed();
  pass('报名直接开新标签、返回询问、否保留、是完成换组、详情可改回');

  await fast('2026-11-27T14:30');
  await see('已报名');
  await fast('2026-11-28T09:00');
  await absent('报名：「Coach to Help」简介会');
  await see('待处理（1）');
  await see('已安排（1）');
  await see('已结束（2）');
  assert.equal(await count('details[data-group=ended][open]'),0);
  await desktopDay('2026-11-27');
  assert.equal(await marks('2026-11-27'),'');
  assert.equal(await count('.block.archived'),3);
  await click('details[data-group=ended] summary');
  await until('document.querySelector("details[data-group=ended]").open');
  assert.deepEqual(await groupTitles('ended'),['粵語加油站 Cantonese Corner','「Coach to Help」简介会']);
  await shot('v5-desktop-day');
  await locateFromSidebar('coach','2026-11-27','0');
  await click('.block[data-value="coach|0"]');
  await modalText('删除记录');
  await press('back');
  await closed();
  await resize(390,true);
  await until('!!document.querySelector(".week")');
  assert.deepEqual(await evaluate('[...document.querySelectorAll(".task .status-label")].map(item=>item.textContent)'),['已结束','已结束']);
  await checkLayout('390px 当日已结束标签');
  await resize(1440,false);
  await until('!!document.querySelector(".sidebar")');

  await click('.block[data-value="coach|0"]');
  await modalText('已结束');
  await modalText('打开原邮件');
  await modalText('14:00–15:00');
  await press('back');
  await closed();
  await fast('2026-12-04T14:00');
  assert.equal(await count('.block.archived[data-value="band|0"]'),1);
  assert.equal(await marks('2026-12-04'),'');
  await fast('2027-01-01T09:00');
  await desktopDay('2026-12-31');
  assert.equal(await count('.all-day button'),0);
  assert.equal(await marks('2026-12-31'),'');
  await desktopDay('2026-11-27');
  assert.equal(await count('.block.archived[data-value="coach|0"]'),1);
  await fast('2026-11-24T20:30');
  await desktopDay('2026-12-31');
  assert.equal(await count('.all-day button'),0);
  await desktopDay('2026-11-27');
  await click('.block[data-value="coach|0"]');
  await modalText('删除记录');
  await click('#panel '+action('remove','coach'));
  await modalText('删除这条记录？');
  await press('remove-confirmed','coach');
  await closed();
  assert.equal(await count('.block[data-value="coach|0"]'),0);
  pass('已报名简介会、系列和管樂團变灰可查，未申请项目独立删除，回拨不恢复，存档可删除');

  await reset();
  await joinAll(true,true);
  await desktopDay('2026-11-26');
  await click('.block[data-value="cantonese~1|0"]');
  await click('#panel '+action('remove','cantonese~1|0'));
  await modalText('只删这一场');
  await modalText('删除全部场次');
  await shot('v5-desktop-delete-sessions');
  await press('back');
  await modalText('打开原邮件');
  assert.equal(await count('.block[data-value^="cantonese"]'),2);
  await click('#panel '+action('remove','cantonese~1|0'));
  await modalText('只删这一场');
  await press('remove-confirmed','cantonese~1');
  await closed();
  await see('共 4 场');
  assert.equal(await count('.block[data-value="cantonese~1|0"]'),0);
  assert.equal(await count('.block[data-value="cantonese~2|0"]'),1);
  await click(group('scheduled')+' '+action('remove','cantonese'));
  await modalText('删除全部场次');
  assert.ok(!(await evaluate(text('只删这一场'))));
  await press('remove-all','cantonese');
  await closed();
  assert.deepEqual((await groupTitles('scheduled')).map(title=>title.split(' ')[0]),['管樂團聖誕音樂匯演']);
  assert.equal(Object.values((await state()).entries).filter(entry=>entry.sourceId==='cantonese').length,0);
  assert.equal(await count('.block[data-value^="cantonese"]'),0);
  assert.equal(await count('[data-action=inbox]:disabled'),1);
  pass('系列在日历只删一场并减少计数，左栏可删除全部场次，取消及其他活动不受影响');

  await reset();
  await joinAll(false,false);
  await open('settings');
  await modalText('自定义时间');
  await field('[name=simulated]','2026-11-27T13:59');
  await click('[data-form=clock] button');
  await modalText('13:59');
  await press('back');
  await closed();
  await absent('今天截止');

  await fast('2026-11-27T14:30');
  assert.equal(await count('.block[data-value="coach|0"]'),0);
  await absent('报名：「Coach to Help」简介会');
  await see('申请：共融教練計劃');
  await fast('2026-11-24T20:30');
  await desktopDay('2026-11-27');
  assert.equal(await count('.block[data-value="coach|0"]'),0);
  await desktopDay('2026-12-31');
  await click('.all-day button');
  await modalText('从日程删除');
  await click('#panel '+action('remove','coach~apply'));
  await modalText('从日程删除这一项？');
  await press('back');
  await modalText('打开原邮件');
  assert.equal(await marks('2026-12-31'),'▲');
  await press('back');
  await closed();
  await click('.task '+action('remove','coach~apply'));
  await modalText('从日程删除这一项？');
  await press('remove-confirmed','coach~apply');
  await closed();
  await absent('申请：共融教練計劃');
  assert.equal(await marks('2026-12-31'),'');
  assert.equal(await count('[data-action=inbox]:disabled'),1);
  pass('未报名删除、回拨、待处理组与详情的删除确认');

  await reset();
  await joinAll(false,false);
  await returnFromExternal();
  await press('return-done','coach');
  await closed();
  await desktopDay('2026-11-27');
  await click('.block[data-value="coach|0"]');
  await modalText('改回未报名');
  await press('undo-completion','coach');
  await modalText('待处理');
  await press('back');
  await closed();
  await pendingAction('coach~apply');
  await until('document.querySelector("#panel img")?.naturalWidth>0');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await modalText('你完成申请了吗？');
  await press('return-done','coach~apply');
  await closed();
  await see('已申请');
  await desktopDay('2026-12-31');
  assert.ok(!(await evaluate(text('已标记完成'))));
  assert.equal(await count('.all-day'),0);
  assert.equal(await marks('2026-12-31'),'');
  assert.equal(await count(group('scheduled')+' .task:has('+action('detail','coach~apply')+') p'),0);
  await shot('v5-desktop-application-completed');
  await click('.sidebar '+action('detail','coach~apply'));
  await modalText('改回未申请');
  assert.ok(!(await evaluate(text('申请截止'))));
  await press('undo-completion','coach~apply');
  await modalText('待处理');
  assert.equal(await count('.all-day button'),1);
  await click('#panel '+action('act-on-schedule','coach~apply'));
  await until('document.querySelector("#panel img")?.naturalWidth>0');
  await press('back');
  await modalText('你完成申请了吗？');
  await press('return-done','coach~apply');
  await modalText('已申请');
  await press('back');
  await closed();
  await click('.task '+action('remove','coach'));
  await modalText('从日程删除这一项？');
  await press('remove-confirmed','coach');
  await closed();
  await see('已申请');
  assert.equal(await marks('2026-12-31'),'');
  await fast('2026-12-31T10:00');
  await click('.sidebar '+action('detail','coach~apply'));
  await modalText('改回未申请');
  await press('undo-completion','coach~apply');
  await modalText('待处理');
  await press('back');
  await closed();
  await see('今天截止');
  assert.equal(await count(group('pending')+' .task > small'),1);
  await pendingAction('coach~apply');
  await modalText('共融教練計劃海报及申请二维码');
  await press('back');
  await modalText('你完成申请了吗？');
  await press('return-done','coach~apply');
  await closed();
  await fast('2027-01-01T09:00');
  await absent('申请：共融教練計劃');
  await desktopDay('2026-12-31');
  assert.equal(await count('.all-day .archived'),0);
  assert.equal(await marks('2026-12-31'),'');
  await click('details[data-group=ended] summary');
  await click(group('ended')+' '+action('detail','coach~apply'));
  await modalText('删除记录');
  assert.ok(!(await evaluate(text('申请截止'))));
  await press('back');
  await closed();
  pass('申请完成后去掉截止提醒，改回可恢复，结束后仍可从左栏查记录');

  await reset();
  await fast('2026-11-28T09:00');
  await open('inbox');
  await first('band','1 / 2');
  await press('ignore','band');
  await first('coach','2 / 2');
  assert.deepEqual(await keyLines(),['申请截止：2026年12月31日（星期四）']);
  assert.equal(await count('.card [data-action=join][data-value=coach]'),1);
  await press('back');
  await closed();
  await fast('2027-01-01T09:00');
  assert.equal(await count('[data-action=inbox]:disabled'),1);
  await fast('2026-11-24T20:30');
  assert.equal(await count('[data-action=inbox]:disabled'),1);
  await send('Page.reload');
  await until('!!document.querySelector("[data-action=inbox]:disabled")');
  pass('未加入邮件过期、回拨和刷新均不复现');

  await resize(390,true);
  await until('!!document.querySelector(".week")');
  async function paste(subject, body) {
    await open('settings');
    await modalText('手动粘贴邮件');
    await field('[name=subject]',subject);
    await field('[name=body]',body);
    await click('[data-form=paste] button');
    await modalText('活动进入收件箱');
    await press('back');
    await closed();
  }
  await paste('匿名校园讲座','校园讲座\n活动时间：2026年12月12日\n地点：测试室');
  await open('inbox');
  await modalText('匿名校园讲座');
  await click('article [data-action=join]');
  await modalText('确认活动资料');
  await click('[data-form=event] button');
  await closed();
  await chooseDay('2026-12-12');
  await see('时间待定');
  await click('.all-day button');
  await modalText('匿名校园讲座');
  await checkCopy();
  await shot('v5-mobile-detail-date-only');
  await press('back');
  await closed();
  await open('settings');
  await modalText('载入课程表');
  await click('#panel '+action('load-timetable'));
  await loadExample();
  await press('back');
  await closed();
  await paste('与课程重叠的匿名讲座','校园讲座\n活动时间：2026年11月27日 09:00–10:00\n地点：测试室');
  await open('inbox');
  await modalText('与课程冲突');
  await click('article [data-action=join]');
  await closed();
  await chooseDay('2026-11-27');
  assert.deepEqual(await evaluate('[...document.querySelectorAll(".slots .block")].map(b=>b.style.width)'),['50%','50%']);
  await see('与课程冲突 · 09:00');
  await click('.block.event');
  await modalText('09:00–10:00');
  await press('back');
  await closed();
  await send('Page.reload');
  await until('!!document.querySelector(".week")');
  await chooseDay('2026-12-12');
  await see('时间待定');
  pass('匿名粘贴、待定确认、冲突并排及刷新持久化');

  await paste('匿名回信报名讲座','校园讲座\n活动时间：2026年12月13日 10:00–11:00\n报名截止：2026年12月11日 18:00\n地点：测试室\n請回覆此電郵報名。');
  await open('inbox');
  await modalText('报名方式：需报名');
  const replyId = await evaluate('document.querySelector(".inbox-pages [data-action=join]").dataset.value');
  await press('join',replyId);
  await closed();
  await statusIs(replyId,'pending');
  await chooseDay('2026-12-11');
  await see('报名截止');
  assert.equal(await count('.all-day '+action('detail',replyId+'|register')),1);
  await chooseDay('2026-12-13');
  await see('待处理');
  await evaluate('window.open=(...args)=>{window.opened=args};document.hasFocus=()=>true');
  await pendingAction(replyId);
  await until('window.opened?.[0].startsWith("blob:")');
  assert.deepEqual(await evaluate('window.opened.slice(1)'),['_blank','noopener,noreferrer']);
  await evaluate('window.dispatchEvent(new Event("blur"));window.dispatchEvent(new Event("focus"))');
  await modalText('你完成报名了吗？');
  await press('return-done',replyId);
  await closed();
  await statusIs(replyId,'scheduled');
  await see('已报名');
  await click('.block.event');
  await modalText('改回未报名');
  await absent('报名截止');
  await press('back');
  await closed();
  await chooseDay('2026-12-11');
  assert.equal(await count('.all-day '+action('detail',replyId+'|register')),0);
  assert.equal(await count('#app .task'),0);
  pass('回信报名打开原邮件，确认完成后进入已安排，活动保留且截止提醒消失');

  await open('settings');
  await modalText('新增课程');
  await press('edit-course','');
  await modalText('新增课程');
  assert.equal(await count('[data-form=course] [name=id]'),0);
  assert.ok(!(await evaluate(text('班号'))));
  await field('[name=code]','TEST 1000');
  await field('[name=title]','匿名课程');
  await press('add-meeting');
  await until('document.querySelectorAll(".meeting").length===2');
  for (const [index,weekday] of [[1,'2'],[2,'4']]) {
    for (const [name,value] of Object.entries({weekday,start:'10:00',end:'11:00',from:'2026-11-24',through:'2026-11-30'}))
      await field('.meeting:nth-child('+index+') [name='+name+']',value);
  }
  await click('[data-form=course] button:not([type])');
  await modalText('TEST 1000 匿名课程');
  await modalText('2 个时段');
  const inserted = (await courses()).find(course=>course.code==='TEST 1000');
  assert.equal(inserted.meetings.length,2);
  assert.match(inserted.id,/^course-/);
  await press('edit-course',inserted.id);
  await modalText('编辑课程');
  await press('delete-course',inserted.id);
  await modalText('已删除课程');
  await press('clear');
  await modalText('已清除本地资料');
  await send('Page.reload');
  await modalText('开始测试');
  await press('ack');
  await closed();
  assert.equal(await count('.reminder, .block'),0);
  pass('无班号的课程新增、设置、编辑及多时段，清空后刷新');

  const archive = pathToFileURL(path.resolve('archive/2026-11-24_v4交互修正版/index.html')).href;
  await send('Page.navigate',{url:archive});
  await until('document.title.endsWith("v4") && !!document.querySelector(".week")');
  if (await count('[data-action=ack]')) { await press('ack'); await closed(); }
  await see('现在 20:30');
  await see('3 个新活动');
  pass('SHA-256 校验后的 v4 副本独立离线打开');
  await joinAll(true,false);
  await evaluate('localStorage.removeItem("cep.campus-planner.v5")');
  await send('Page.navigate',{url:home});
  await until('document.title.endsWith("v5") && !!document.querySelector(".week")');
  await statusIs('band','ignored');
  await statusIs('coach','pending');
  await statusIs('cantonese~4','scheduled');
  await open('settings');
  await modalText('我的日程');
  await press('my-schedule');
  await modalText('已安排（1）');
  await modalText('共 5 场');
  assert.deepEqual(await groupTitles('pending'),[
    '报名：「Coach to Help」共融教練計劃 簡介會','申请：「Coach to Help」共融教練計劃申请']);
  await evaluate('localStorage.removeItem("cep.campus-planner.v5");localStorage.setItem("cep.campus-planner.v3","{bad json")');
  await send('Page.reload');
  await modalText('开始测试');
  await press('ack');
  await closed();
  await see('3 个新活动');
  pass('实际 v4 浏览器存档迁移，损坏旧资料时恢复三封演示邮件');
  await resize(1440,false);
  await until('!!document.querySelector(".sidebar")');
  async function importEml(name,category) {
    await open('settings');
    await press('import-eml');
    await until('!!document.querySelector("[name=eml-file]")');
    const testing = await evaluate('document.querySelector("[name=eml-testing]").checked');
    if (testing !== Boolean(category)) {
      await click('[name=eml-testing]');
      await until('document.querySelector("[name=eml-testing]").checked==='+Boolean(category));
    }
    await evaluate(`(() => {
      const input = document.querySelector('[name=eml-file]');
      const transfer = new DataTransfer();
      transfer.items.add(new File([${q(localMail[name])}], 'synthetic.eml'));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change',{bubbles:true}));
    })()`);
    if (category) await until(`document.querySelector('[name=mail-category]')?.value === ${q(category)}`);
  }
  const emlField = name => evaluate(`document.querySelector('[name=${name}]')?.value`);
  const submitEml = () => click('[data-form=eml-review] button[type=submit]');
  const imported = async () => Object.values((await state()).entries).filter(entry=>entry.source_type==='eml');
  await importEml('seminar','optional');
  assert.equal(await emlField('event-date'),'2026-12-14');
  assert.equal(await emlField('event-start'),'10:00');
  assert.equal(await emlField('registration-date'),'2026-12-11');
  assert.equal(await emlField('registration-time'),'');
  assert.equal((await imported()).length,0);
  await shot('v5-eml-seminar-review');
  await resize(390,true);
  await until('!!document.querySelector(".week")');
  await shot('v5-eml-seminar-review-mobile');
  await resize(1440,false);
  await until('!!document.querySelector(".sidebar")');
  await submitEml();
  await closed();
  const seminar = (await imported())[0];
  assert.equal(seminar.status,'pending');
  assert.equal(seminar.body,undefined);
  assert.equal(await count('.timeline .event'),1);
  await importEml('seminar','optional');
  await submitEml();
  await modalText('这封邮件已加入日程。');
  await press('back');
  await modalText('设置');
  await press('back');
  await closed();
  await desktopDay('2026-12-11');
  await see('报名截止');
  await importEml('assignment','required');
  assert.equal(await emlField('task-kind'),'deadline');
  assert.equal(await emlField('event-date'),'2026-12-15');
  await submitEml();
  await closed();
  await see('截止 17:30');
  assert.equal(await count('.timeline .event'),0);
  const assignment = (await imported()).find(entry=>entry.id!==seminar.id);
  await importEml('extended','update');
  await field('[name=update-target]',assignment.id,'change');
  await submitEml();
  await closed();
  assert.deepEqual((await imported()).find(entry=>entry.id===assignment.id).sessions,
    [{date:'2026-12-18',deadline:true,deadline_at:null}]);
  await importEml('move','update');
  assert.equal(await emlField('event-date'),'2026-12-17');
  await submitEml();
  await modalText('请选择要更新的日程');
  await field('[name=update-target]',seminar.id,'change');
  assert.equal((await imported()).find(entry=>entry.id===seminar.id).sessions[0].event_start.slice(0,10),'2026-12-14');
  await submitEml();
  await closed();
  assert.equal((await imported()).find(entry=>entry.id===seminar.id).sessions[0].event_start,'2026-12-17T14:00:00+08:00');
  await importEml('venue','update');
  await field('[name=update-target]',seminar.id,'change');
  await submitEml();
  await closed();
  assert.equal((await imported()).find(entry=>entry.id===seminar.id).location,'Room B2-13');
  await importEml('registered','update');
  await field('[name=update-target]',seminar.id,'change');
  await submitEml();
  await closed();
  assert.equal((await imported()).find(entry=>entry.id===seminar.id).status,'scheduled');
  await importEml('cancel','update');
  await field('[name=update-target]',seminar.id,'change');
  assert.equal((await imported()).length,2);
  await submitEml();
  await closed();
  assert.equal((await imported()).length,1);
  await send('Page.reload');
  await until('!!document.querySelector(".sidebar")');
  assert.equal((await imported()).length,1);
  assert.equal((await imported())[0].sessions[0].date,'2026-12-18');
  await importEml('news','reference');
  assert.equal(await count('[data-form=eml-review] button[type=submit]:disabled'),1);
  await press('back');
  await modalText('设置');
  await press('back');
  await closed();
  assert.equal((await imported()).length,1);
  pass('离线导入、分类确认、日期型报名截止、作业提醒、改期取消与普通通知');
  await importEml('news');
  await modalText('这封邮件没有需要加入的日程');
  assert.equal(await count('[data-form=eml-review]'),0);
  await press('back');
  await modalText('设置');
  await press('back');
  await closed();
  await importEml('seminar');
  await closed();
  const auto = (await imported()).find(entry=>entry.title==='校园讲座：学习设计');
  assert.equal(auto.registration_deadline_date,'2026-12-11');
  await click('.timeline .event');
  await modalText('校园讲座：学习设计');
  assert.equal(await count('#panel a[href="https://example.invalid/register"]'),1);
  assert.equal(await count('#panel [data-action=edit], #panel .posters'),0);
  await shot('v5-eml-automatic-detail');
  await press('back');
  await closed();
  pass('默认自动筛选入历、简体标题、详情链接与测试模式隔离');
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  pass('截图视图无横向滚动与替换字符，控制台及网络记录为空');

}
main().then(()=>console.log(tests+' passed, 0 failed')).catch(error=>{
  console.error(error.stack);
  if (errors.length) console.error('Console:',errors);
  console.error(tests+' passed, 1 failed');
  process.exitCode=1;
}).finally(async()=>{
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({id:++id,method:'Browser.close'}));
    ws.close();
  }
  await pause(200);
  await stopBrowser();
  await removeProfile();
});

// 测试结束后关闭 Edge，并删除本次运行创建的临时浏览器资料夹
function stopBrowser() {
  if (browser.exitCode !== null) return Promise.resolve();
  return new Promise(resolve => {
    const timer = setTimeout(resolve, 5000);
    browser.once('exit', () => { clearTimeout(timer); resolve(); });
    browser.kill();
  });
}
async function removeProfile() {
  const workDir = path.resolve('.work');
  if (path.dirname(profile) !== workDir || !path.basename(profile).startsWith('edge-test-')) return;
  // Edge 退出后，Windows 可能要几秒才释放资料夹内的文件，故最多重试 20 秒
  let lastError;
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      fs.rmSync(profile, {recursive:true, force:true});
      return;
    } catch (error) {
      lastError = error;
      await pause(500);
    }
  }
  throw Error('临时浏览器资料夹未能删除：' + profile + '（' + lastError.code + '）');
}
process.once('SIGINT', () => { stopBrowser().then(removeProfile).then(() => process.exit(130)); });
