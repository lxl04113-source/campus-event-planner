/* 时间工具：所有时间统一按香港时间（UTC+08:00，无夏令时）处理，
 * 不依赖浏览器所在时区。ISO 字符串一律输出为 "YYYY-MM-DDTHH:MM:00+08:00"。 */
(function (root, factory) {
  var mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CEP = root.CEP || {};
  root.CEP.time = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var OFFSET_MIN = 480;
  var OFFSET = '+08:00';
  var WD_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  var WD_SHORT = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  var ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

  function pad(n) { return String(n).padStart(2, '0'); }

  function isValidIso(iso) {
    return typeof iso === 'string' && ISO_RE.test(iso) && !isNaN(Date.parse(iso));
  }

  function toMs(iso) { return isValidIso(iso) ? Date.parse(iso) : NaN; }

  function hkParts(iso) {
    var ms = toMs(iso);
    if (isNaN(ms)) return null;
    var d = new Date(ms + OFFSET_MIN * 60000);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(),
      hh: d.getUTCHours(), mm: d.getUTCMinutes(), wd: d.getUTCDay() };
  }

  function isValidDate(y, m, d) {
    if (!(y >= 1970 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return false;
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function makeIso(y, m, d, hh, mm) {
    return y + '-' + pad(m) + '-' + pad(d) + 'T' + pad(hh || 0) + ':' + pad(mm || 0) + ':00' + OFFSET;
  }

  function normalizeIso(iso) {
    var p = hkParts(iso);
    return p ? makeIso(p.y, p.m, p.d, p.hh, p.mm) : null;
  }

  function dateKey(iso) {
    var p = hkParts(iso);
    return p ? p.y + '-' + pad(p.m) + '-' + pad(p.d) : null;
  }

  function keyParts(key) {
    var a = key.split('-').map(Number);
    return { y: a[0], m: a[1], d: a[2] };
  }

  function weekdayOfKey(key) {
    var p = keyParts(key);
    return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
  }

  function addDays(key, n) {
    var p = keyParts(key);
    var dt = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
    return dt.getUTCFullYear() + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate());
  }

  /** 周一为一周第一天 */
  function mondayOf(key) {
    var wd = weekdayOfKey(key);
    return addDays(key, wd === 0 ? -6 : 1 - wd);
  }

  function keyTimeToIso(key, hhmm) {
    var p = keyParts(key);
    var t = String(hhmm).split(':').map(Number);
    return makeIso(p.y, p.m, p.d, t[0], t[1]);
  }

  function toInputValue(iso) {
    var p = hkParts(iso);
    return p ? p.y + '-' + pad(p.m) + '-' + pad(p.d) + 'T' + pad(p.hh) + ':' + pad(p.mm) : '';
  }

  function fromInputValue(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v || '');
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3], hh = +m[4], mi = +m[5];
    if (!isValidDate(y, mo, d) || hh > 23 || mi > 59) return null;
    return makeIso(y, mo, d, hh, mi);
  }

  function formatTime(iso) {
    var p = hkParts(iso);
    return p ? pad(p.hh) + ':' + pad(p.mm) : '';
  }

  function formatDateKey(key, withYear) {
    var p = keyParts(key);
    return (withYear ? p.y + '年' : '') + p.m + '月' + p.d + '日（' + WD_ZH[weekdayOfKey(key)] + '）';
  }

  /** 完整格式：2026年12月3日（星期四）12:30 */
  function formatFull(iso) {
    var p = hkParts(iso);
    if (!p) return '';
    return p.y + '年' + p.m + '月' + p.d + '日（' + WD_ZH[p.wd] + '）' + pad(p.hh) + ':' + pad(p.mm);
  }

  function formatRange(startIso, endIso) {
    if (!startIso) return '';
    if (!endIso) return formatFull(startIso) + ' 开始（结束时间未知）';
    if (dateKey(startIso) === dateKey(endIso)) return formatFull(startIso) + '–' + formatTime(endIso);
    return formatFull(startIso) + ' 至 ' + formatFull(endIso);
  }

  function humanDuration(ms) {
    var mins = Math.max(0, Math.round(ms / 60000));
    var days = Math.floor(mins / 1440);
    var hours = Math.floor((mins % 1440) / 60);
    var m = mins % 60;
    if (days > 0) return days + ' 天' + (hours ? ' ' + hours + ' 小时' : '');
    if (hours > 0) return hours + ' 小时' + (m ? ' ' + m + ' 分钟' : '');
    return m + ' 分钟';
  }

  function nowIso() { return normalizeIso(new Date().toISOString()); }

  return {
    OFFSET: OFFSET, WD_ZH: WD_ZH, WD_SHORT: WD_SHORT, pad: pad,
    isValidIso: isValidIso, toMs: toMs, hkParts: hkParts, isValidDate: isValidDate,
    makeIso: makeIso, normalizeIso: normalizeIso, dateKey: dateKey, keyParts: keyParts,
    weekdayOfKey: weekdayOfKey, addDays: addDays, mondayOf: mondayOf, keyTimeToIso: keyTimeToIso,
    toInputValue: toInputValue, fromInputValue: fromInputValue, formatTime: formatTime,
    formatDateKey: formatDateKey, formatFull: formatFull, formatRange: formatRange,
    humanDuration: humanDuration, nowIso: nowIso
  };
});
