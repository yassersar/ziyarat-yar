'use strict';

/* ---------- ثابت‌ها ---------- */

const STORAGE_KEY = 'ziyarat-yar:days:v1';
const MONTH_NAMES = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
];
const WEEKDAY_NAMES = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
const JALALI_BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
const RING_RADIUS = 141;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const STREAK_GOAL = 30;

const CHECK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.3 4.3L19 6.8"/></svg>';
const STAR_ICON = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="9" y="9" width="14" height="14" rx="2"/><rect x="9" y="9" width="14" height="14" rx="2" transform="rotate(45 16 16)"/></svg>';

/* ---------- تبدیل تاریخ شمسی و میلادی ---------- */

function div(a, b) {
  return ~~(a / b);
}

function mod(a, b) {
  return a - ~~(a / b) * b;
}

function jalCal(jy) {
  const bl = JALALI_BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jm = jp;
  let jump = 0;

  if (jy < jp || jy >= JALALI_BREAKS[bl - 1]) {
    throw new Error('Invalid Jalaali year ' + jy);
  }

  for (let i = 1; i < bl; i += 1) {
    jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }

  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) {
    leap = 4;
  }

  return { leap, gy, march };
}

function isLeapJalaliYear(jy) {
  return jalCal(jy).leap === 0;
}

function jalaaliMonthLength(jy, jm) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isLeapJalaliYear(jy) ? 30 : 29;
}

function g2d(gy, gm, gd) {
  let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4)
    + div(153 * mod(gm + 9, 12) + 2, 5)
    + gd - 34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy, jm, jd) {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn) {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  let jm;
  let jd;

  if (k >= 0) {
    if (k <= 185) {
      jm = 1 + div(k, 31);
      jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) {
      k += 1;
    }
  }

  jm = 7 + div(k, 30);
  jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

/* ---------- ابزارها ---------- */

function pad2(value) {
  return String(value).padStart(2, '0');
}

function toKey(date) {
  return `${date.jy}-${pad2(date.jm)}-${pad2(date.jd)}`;
}

function fromKey(key) {
  const parts = key.split('-').map(Number);
  return { jy: parts[0], jm: parts[1], jd: parts[2] };
}

function isValidKey(key) {
  if (typeof key !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return false;
  const jy = Number(match[1]);
  const jm = Number(match[2]);
  const jd = Number(match[3]);
  if (jy < 1 || jy > 3000 || jm < 1 || jm > 12) return false;
  try {
    const length = jalaaliMonthLength(jy, jm);
    return jd >= 1 && jd <= length;
  } catch (error) {
    return false;
  }
}

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

function fa(value) {
  return String(value).replace(/\d/g, (digit) => FA_DIGITS[Number(digit)]);
}

function weekdayIndex(jdn) {
  const g = d2g(jdn);
  return new Date(Date.UTC(g.gy, g.gm - 1, g.gd)).getUTCDay();
}

function monthLabel(jy, jm) {
  return `${MONTH_NAMES[jm - 1]} ${fa(jy)}`;
}

/* ---------- وضعیت برنامه ---------- */

const now = new Date();
let todayJdn = g2d(now.getFullYear(), now.getMonth() + 1, now.getDate());
let today = d2j(todayJdn);
let todayKey = toKey(today);
let view = { jy: today.jy, jm: today.jm };
let marked = new Set();
let storageOk = true;
let toastTimer = 0;
let deferredInstallPrompt = null;

const els = {
  todayDate: document.getElementById('todayDate'),
  heroTitle: document.getElementById('heroTitle'),
  heroText: document.getElementById('heroText'),
  heroHint: document.getElementById('heroHint'),
  todayBtn: document.getElementById('todayBtn'),
  todayBtnText: document.getElementById('todayBtnText'),
  undoTodayBtn: document.getElementById('undoTodayBtn'),
  streakMedallion: document.getElementById('streakMedallion'),
  streakKicker: document.getElementById('streakKicker'),
  streakNumber: document.getElementById('streakNumber'),
  streakUnit: document.getElementById('streakUnit'),
  bestInline: document.getElementById('bestInline'),
  streakRing: document.getElementById('streakRing'),
  totalDays: document.getElementById('totalDays'),
  currentStreak: document.getElementById('currentStreak'),
  bestStreak: document.getElementById('bestStreak'),
  statMonth: document.getElementById('statMonth'),
  calTitle: document.getElementById('calTitle'),
  calendarGrid: document.getElementById('calendarGrid'),
  prevMonth: document.getElementById('prevMonth'),
  nextMonth: document.getElementById('nextMonth'),
  todayMonthBtn: document.getElementById('todayMonthBtn'),
  monthSummaryTitle: document.getElementById('monthSummaryTitle'),
  monthSummaryText: document.getElementById('monthSummaryText'),
  monthProgress: document.getElementById('monthProgress'),
  monthProgressFill: document.getElementById('monthProgressFill'),
  monthPercent: document.getElementById('monthPercent'),
  recentList: document.getElementById('recentList'),
  recentCount: document.getElementById('recentCount'),
  recentMore: document.getElementById('recentMore'),
  toast: document.getElementById('toast'),
  offlineBadge: document.getElementById('offlineBadge'),
  offlineFull: document.getElementById('offlineFull'),
  offlineShort: document.getElementById('offlineShort'),
  installBtn: document.getElementById('installBtn'),
  installDialog: document.getElementById('installDialog'),
  installDialogClose: document.getElementById('installDialogClose'),
  installDialogOk: document.getElementById('installDialogOk'),
  installSteps: document.getElementById('installSteps'),
  menuBtn: document.getElementById('menuBtn'),
  menuDialog: document.getElementById('menuDialog'),
  menuDialogClose: document.getElementById('menuDialogClose')
};

/* ---------- ذخیره‌سازی محلی ---------- */

function canUseStorage() {
  try {
    const probe = STORAGE_KEY + ':probe';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return true;
  } catch (error) {
    return false;
  }
}

function readMarks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter(isValidKey));
  } catch (error) {
    return new Set();
  }
}

function persistMarks() {
  if (!storageOk) return false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(marked).sort()));
    return true;
  } catch (error) {
    storageOk = false;
    updateOfflineBadge();
    return false;
  }
}

function updateOfflineBadge() {
  els.offlineBadge.classList.toggle('is-error', !storageOk);
  if (storageOk) {
    els.offlineFull.textContent = 'آفلاین · ذخیره روی همین دستگاه';
    els.offlineShort.textContent = 'آفلاین';
    els.offlineBadge.title = 'این برنامه بدون اینترنت کار می‌کند و ثبت‌ها روی همین دستگاه می‌ماند.';
  } else {
    els.offlineFull.textContent = 'ذخیره‌سازی در این مرورگر ممکن نیست';
    els.offlineShort.textContent = 'خطا در ذخیره';
    els.offlineBadge.title = 'مرورگر اجازه‌ی ذخیره‌سازی محلی را نداد.';
  }
}

/* ---------- محاسبه آمار ---------- */

function getStats() {
  const entries = [];

  for (const key of marked) {
    const date = fromKey(key);
    let jdn;
    try {
      jdn = j2d(date.jy, date.jm, date.jd);
    } catch (error) {
      continue;
    }
    if (jdn > todayJdn) continue;
    entries.push({ jy: date.jy, jm: date.jm, jd: date.jd, key, jdn });
  }

  entries.sort((a, b) => a.jdn - b.jdn);

  const jdnSet = new Set(entries.map((entry) => entry.jdn));
  const total = entries.length;

  let current = 0;
  let anchor = null;
  if (jdnSet.has(todayJdn)) {
    anchor = todayJdn;
  } else if (jdnSet.has(todayJdn - 1)) {
    anchor = todayJdn - 1;
  }
  if (anchor !== null) {
    while (jdnSet.has(anchor - current)) {
      current += 1;
    }
  }

  let best = 0;
  let run = 0;
  let previous = null;
  for (const entry of entries) {
    if (previous !== null && entry.jdn === previous + 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    previous = entry.jdn;
  }

  const currentMonthCount = entries.filter((entry) => entry.jy === today.jy && entry.jm === today.jm).length;
  const viewEntries = entries
    .filter((entry) => entry.jy === view.jy && entry.jm === view.jm)
    .sort((a, b) => b.jdn - a.jdn);

  return {
    entries,
    total,
    current,
    best,
    currentMonthCount,
    viewEntries,
    todayMarked: marked.has(todayKey)
  };
}

/* ---------- رندر بخش‌ها ---------- */

function renderHero(data) {
  const weekday = WEEKDAY_NAMES[weekdayIndex(todayJdn)];
  els.todayDate.textContent = `${weekday}، ${fa(today.jd)} ${MONTH_NAMES[today.jm - 1]} ${fa(today.jy)}`;

  const done = data.todayMarked;
  els.heroTitle.textContent = done ? 'امروز ثبت شد' : 'امروز را با یاد عاشورا آغاز کن';
  els.heroText.textContent = done
    ? 'زیارت امروزت قبول باشد. این روز در دفترت ثبت شد.'
    : 'وقتی زیارت عاشورا را خواندی، دکمه را بزن تا این روز در دفترت ثبت شود.';

  els.todayBtn.disabled = done;
  els.todayBtn.setAttribute('aria-pressed', String(done));
  els.todayBtnText.textContent = done ? 'امروز ثبت شده' : 'امروز زیارت خواندم';
  els.undoTodayBtn.hidden = !done;
  els.heroHint.textContent = done
    ? 'اگر لازم شد، می‌توانی ثبت امروز را لغو کنی.'
    : 'ثبت‌ها فقط روی همین دستگاه ذخیره می‌شود.';
}

function statValue(value) {
  return value > 0 ? fa(value) : 'صفر';
}

function renderStats(data) {
  els.totalDays.textContent = statValue(data.total);
  els.currentStreak.textContent = statValue(data.current);
  els.bestStreak.textContent = statValue(data.best);
  els.statMonth.textContent = statValue(data.currentMonthCount);
}

function renderMedallion(data) {
  const hasStreak = data.current > 0;

  els.streakKicker.textContent = hasStreak ? 'پیوسته' : 'زنجیره‌ی زیارت';
  els.streakNumber.textContent = hasStreak ? fa(data.current) : 'شروع کن';
  els.streakNumber.classList.toggle('is-word', !hasStreak);
  els.streakUnit.textContent = hasStreak ? 'روز' : 'با ثبت امروز';
  const bestText = data.best > 0 ? fa(data.best) : 'صفر';
  els.bestInline.textContent = bestText;

  const ratio = Math.min(data.current, STREAK_GOAL) / STREAK_GOAL;
  els.streakRing.style.strokeDasharray = String(RING_LENGTH);
  els.streakRing.style.strokeDashoffset = String(RING_LENGTH * (1 - ratio));
  els.streakRing.style.opacity = hasStreak ? '1' : '0';
  els.streakMedallion.setAttribute(
    'aria-label',
    hasStreak
      ? `${fa(data.current)} روز پیوسته، بهترین رکورد ${bestText} روز`
      : `هنوز روز پیوسته‌ای ثبت نشده است، بهترین رکورد ${bestText} روز`
  );
}

function renderCalendar(freshKey) {
  const length = jalaaliMonthLength(view.jy, view.jm);
  const firstJdn = j2d(view.jy, view.jm, 1);
  const firstWeekday = weekdayIndex(firstJdn);
  const firstColumn = (firstWeekday + 1) % 7;
  const isCurrentMonth = view.jy === today.jy && view.jm === today.jm;

  els.calTitle.textContent = monthLabel(view.jy, view.jm);
  els.todayMonthBtn.hidden = isCurrentMonth;

  let html = '';
  for (let i = 0; i < firstColumn; i += 1) {
    html += '<span class="day is-blank" aria-hidden="true"></span>';
  }

  for (let day = 1; day <= length; day += 1) {
    const jdn = firstJdn + day - 1;
    const key = `${view.jy}-${pad2(view.jm)}-${pad2(day)}`;
    const isFuture = jdn > todayJdn;
    const isToday = jdn === todayJdn;
    const isMarked = marked.has(key);
    const weekday = WEEKDAY_NAMES[weekdayIndex(jdn)];

    const classes = ['day'];
    if (isMarked) classes.push('is-marked');
    if (isToday) classes.push('is-today');
    if (isFuture) classes.push('is-future');
    if (freshKey === key && !isFuture) classes.push('is-fresh');

    let status = '';
    if (isMarked) {
      status = CHECK_ICON;
    } else if (isToday) {
      status = 'امروز';
    }

    let label = `${weekday}، ${fa(day)} ${MONTH_NAMES[view.jm - 1]} ${fa(view.jy)}`;
    if (isToday) label += '، امروز';
    if (isMarked) label += '، ثبت‌شده';
    else if (!isFuture) label += '، ثبت‌نشده';
    if (isFuture) label += '، روز آینده';

    html += `<button type="button" class="${classes.join(' ')}" data-key="${key}" aria-pressed="${isMarked}" aria-label="${label}"${isFuture ? ' disabled' : ''}>`
      + `<span class="day-number">${fa(day)}</span>`
      + `<span class="day-status" aria-hidden="true">${status}</span>`
      + '</button>';
  }

  els.calendarGrid.innerHTML = html;
}

function renderAside(data) {
  const length = jalaaliMonthLength(view.jy, view.jm);
  const count = data.viewEntries.length;
  const monthName = MONTH_NAMES[view.jm - 1];
  const isCurrentMonth = view.jy === today.jy && view.jm === today.jm;

  els.monthSummaryTitle.textContent = count === 0
    ? `هنوز روزی در ${monthName} ثبت نشده`
    : `${fa(count)} روز از ${fa(length)} روز ${monthName}`;

  let text;
  if (count === 0) {
    text = isCurrentMonth
      ? 'امروز اولین قدم را بردار؛ ثبتش فقط یک دکمه است.'
      : 'در تقویم می‌توانی روزهای گذشته را ثبت کنی.';
  } else if (count === length) {
    text = 'این ماه کامل ثبت شد. خدا قوت!';
  } else if (isCurrentMonth && data.todayMarked) {
    text = 'امروز هم ثبت شد. همین پیوستگی را نگه دار.';
  } else if (isCurrentMonth && data.current > 0) {
    text = 'زنجیره‌ات زنده است. امروز هم ثبتش کن تا ادامه پیدا کند.';
  } else {
    text = 'هر روزی که ثبت می‌شود، قدمی تازه در این مسیر است.';
  }
  els.monthSummaryText.textContent = text;

  const percent = Math.round((count / length) * 100);
  els.monthProgressFill.style.width = `${percent}%`;
  els.monthProgress.setAttribute('aria-valuenow', String(percent));
  els.monthPercent.textContent = count === 0 ? 'هنوز شروع نشده' : `${fa(percent)}٪ از روزهای این ماه`;

  els.recentCount.textContent = count === 0 ? 'خالی' : `${fa(count)} روز`;

  const recent = data.viewEntries.slice(0, 4);
  if (recent.length === 0) {
    els.recentList.innerHTML = `<li class="recent-empty">${STAR_ICON}<p>هنوز روزی در این ماه ثبت نشده است.</p></li>`;
  } else {
    els.recentList.innerHTML = recent.map((entry) => {
      const weekday = WEEKDAY_NAMES[weekdayIndex(entry.jdn)];
      return '<li class="recent-item">'
        + `<span class="recent-check" aria-hidden="true">${CHECK_ICON}</span>`
        + `<span class="recent-date">${fa(entry.jd)} ${monthName}</span>`
        + `<span class="recent-weekday">${weekday}</span>`
        + '</li>';
    }).join('');
  }

  const remaining = data.viewEntries.length - recent.length;
  els.recentMore.hidden = remaining <= 0;
  els.recentMore.textContent = remaining > 0 ? `و ${fa(remaining)} روز دیگر در این ماه` : '';
}

function renderAll(options = {}) {
  const data = getStats();
  renderHero(data);
  renderStats(data);
  renderMedallion(data);
  renderCalendar(options.freshKey || null);
  renderAside(data);
}

/* ---------- پیام و تغییر وضعیت ---------- */

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    els.toast.classList.remove('is-visible');
  }, 3200);
}

function toggleDate(key) {
  if (!isValidKey(key)) return;

  const date = fromKey(key);
  if (j2d(date.jy, date.jm, date.jd) > todayJdn) return;

  const wasMarked = marked.has(key);
  const before = new Set(marked);

  if (wasMarked) {
    marked.delete(key);
  } else {
    marked.add(key);
  }

  if (!persistMarks()) {
    marked = before;
    renderAll();
    showToast('ذخیره‌سازی ممکن نشد. تغییری ثبت نشد.');
    return;
  }

  renderAll({ freshKey: wasMarked ? null : key });

  const isToday = key === todayKey;
  if (isToday) {
    showToast(wasMarked ? 'ثبت امروز برداشته شد.' : 'زیارت امروزت قبول باشد. ثبت شد.');
  } else {
    const dayLabel = `${fa(date.jd)} ${MONTH_NAMES[date.jm - 1]}`;
    showToast(wasMarked ? `ثبت ${dayLabel} برداشته شد.` : `${dayLabel} ثبت شد.`);
  }
}

function shiftMonth(delta) {
  let jm = view.jm + delta;
  let jy = view.jy;

  if (jm < 1) {
    jm = 12;
    jy -= 1;
  } else if (jm > 12) {
    jm = 1;
    jy += 1;
  }

  view = { jy, jm };
  renderAll();
}

function goToTodayMonth() {
  view = { jy: today.jy, jm: today.jm };
  renderAll();
}

function syncToday() {
  const current = new Date();
  const currentJdn = g2d(current.getFullYear(), current.getMonth() + 1, current.getDate());
  if (currentJdn === todayJdn) return;

  const wasViewingCurrentMonth = view.jy === today.jy && view.jm === today.jm;

  todayJdn = currentJdn;
  today = d2j(todayJdn);
  todayKey = toKey(today);

  if (wasViewingCurrentMonth) {
    view = { jy: today.jy, jm: today.jm };
  }

  renderAll();
}

/* ---------- نصب و حالت آفلاین (PWA) ---------- */

function isStandaloneMode() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function setInstallButtonVisible(visible) {
  if (!els.installBtn) return;
  const show = visible && !isStandaloneMode();
  els.installBtn.hidden = !show;
  document.body.classList.toggle('has-install', show);
}

function isIosDevice() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function showInstallHelp() {
  if (!els.installDialog || typeof els.installDialog.showModal !== 'function') return;
  if (els.installDialog.open) return;

  const steps = isIosDevice()
    ? [
        'دکمه‌ی اشتراک‌گذاری (Share) را در مرورگر بزن.',
        'گزینه‌ی «افزودن به صفحه اصلی» (Add to Home Screen) را انتخاب کن.',
        'روی «افزودن» (Add) بزن.'
      ]
    : [
        'منوی مرورگر را باز کن.',
        'گزینه‌ی «نصب برنامه» (Install app) یا «افزودن به صفحه اصلی» (Add to Home Screen) را انتخاب کن.',
        'روی «نصب» یا «افزودن» بزن.'
      ];

  els.installSteps.innerHTML = steps.map((step) => `<li>${step}</li>`).join('');
  els.installDialog.showModal();
}

function bindInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    setInstallButtonVisible(true);
  });

  if (els.installBtn) {
    els.installBtn.addEventListener('click', () => {
      if (deferredInstallPrompt) {
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = null;
        promptEvent.prompt();
        Promise.resolve(promptEvent.userChoice).catch(() => null);
        return;
      }
      showInstallHelp();
    });
  }

  if (els.installDialog) {
    els.installDialog.addEventListener('click', (event) => {
      if (event.target === els.installDialog) els.installDialog.close();
    });
  }
  if (els.installDialogClose) {
    els.installDialogClose.addEventListener('click', () => els.installDialog.close());
  }
  if (els.installDialogOk) {
    els.installDialogOk.addEventListener('click', () => els.installDialog.close());
  }

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    setInstallButtonVisible(false);
    showToast('برنامه روی این دستگاه نصب شد.');
  });
}

function bindMenuDialog() {
  function openMenu() {
    if (!els.menuDialog) return;
    els.menuDialog.hidden = false;
    if (els.menuBtn) els.menuBtn.setAttribute('aria-expanded', 'true');
  }
  function closeMenu() {
    if (!els.menuDialog) return;
    els.menuDialog.hidden = true;
    if (els.menuBtn) els.menuBtn.setAttribute('aria-expanded', 'false');
  }

  if (els.menuBtn) {
    els.menuBtn.addEventListener('click', openMenu);
  }
  if (els.menuDialog) {
    els.menuDialog.addEventListener('click', (event) => {
      if (event.target === els.menuDialog) closeMenu();
    });
  }
  if (els.menuDialogClose) {
    els.menuDialogClose.addEventListener('click', closeMenu);
  }
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && els.menuDialog && !els.menuDialog.hidden) {
      closeMenu();
    }
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (location.protocol !== 'https:' && !(location.protocol === 'http:' && isLocal)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((error) => {
      console.warn('Service worker registration failed:', error);
    });
  });
}

/* ---------- رویدادها و شروع ---------- */

function bindEvents() {
  els.todayBtn.addEventListener('click', () => {
    if (!marked.has(todayKey)) {
      toggleDate(todayKey);
    }
  });

  els.undoTodayBtn.addEventListener('click', () => {
    if (marked.has(todayKey)) {
      toggleDate(todayKey);
    }
  });

  els.calendarGrid.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-key]');
    if (!button || button.disabled) return;
    toggleDate(button.dataset.key);
  });

  els.prevMonth.addEventListener('click', () => shiftMonth(-1));
  els.nextMonth.addEventListener('click', () => shiftMonth(1));
  els.todayMonthBtn.addEventListener('click', goToTodayMonth);

  const calendarCard = document.querySelector('.calendar-card');
  if (calendarCard) {
    let startX = 0;
    let startY = 0;
    let tracking = false;
    calendarCard.addEventListener('touchstart', (event) => {
      if (event.touches.length !== 1) return;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
      tracking = true;
    }, { passive: true });
    calendarCard.addEventListener('touchend', (event) => {
      if (!tracking) return;
      tracking = false;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      if (dx < 0) shiftMonth(1);
      else shiftMonth(-1);
    }, { passive: true });
    calendarCard.addEventListener('touchcancel', () => {
      tracking = false;
    }, { passive: true });
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) syncToday();
  });

  window.setInterval(syncToday, 30000);

  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY || !storageOk) return;
    marked = readMarks();
    renderAll();
  });
}

function init() {
  storageOk = canUseStorage();
  marked = storageOk ? readMarks() : new Set();

  updateOfflineBadge();
  bindEvents();
  bindInstallPrompt();
  bindMenuDialog();
  setInstallButtonVisible(true);
  registerServiceWorker();
  renderAll();

  if (!storageOk) {
    showToast('ذخیره‌سازی روی این مرورگر ممکن نیست.');
  }
}

init();
