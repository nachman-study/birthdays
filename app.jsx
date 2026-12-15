/* =========================================================================
   חיבור ל-Supabase (אותו פרויקט ואותו משתמש כמו באתר "מסלול")
   ========================================================================= */
const sb = window.supabase.createClient(
  "https://xxezbdryqyytsidsqskp.supabase.co",
  "sb_publishable_0hN4mzpIJbJiUA7MWMYnUA_JXmeaLCC"
);
const BUCKET = "birthday-photos";

const fromRow = (r) => ({
  id: r.id, firstName: r.first_name, lastName: r.last_name || "", family: r.family, relation: r.relation,
  birthDate: r.birth_date, parentIds: r.parent_ids || [], spouseId: r.spouse_id, giftIdeas: r.gift_ideas || "",
  photoPath: r.photo_path || null, celebrateHebrew: !!r.celebrate_hebrew, afterSunset: !!r.after_sunset,
  weddingDate: r.wedding_date || "", gender: r.gender || "", phone: r.phone || "",
});
const toRow = (p) => ({
  id: p.id, first_name: p.firstName, last_name: p.lastName || "", family: p.family, relation: p.relation,
  birth_date: p.birthDate, parent_ids: p.parentIds || [], spouse_id: p.spouseId || null,
  gift_ideas: p.giftIdeas || null, photo_path: p.photoPath || null,
  celebrate_hebrew: !!p.celebrateHebrew, after_sunset: !!p.afterSunset, wedding_date: p.weddingDate || null, gender: p.gender || null, phone: p.phone || null,
});

const { useState, useEffect, useMemo, useRef } = React;
let DATE_BASIS = "hebrew";
const isHeb = (p) => DATE_BASIS === "hebrew" ? true : DATE_BASIS === "gregorian" ? false : !!p.celebrateHebrew;

/* ---------- קבועים ---------- */
const FAMILIES = {
  shtauber: { label: "שטאובר", full: "משפחת שטאובר", chip: "bg-st-50 text-st-700 ring-st-100", dot: "bg-st-500", grad: "from-st-500 to-st-700", border: "border-st-100" },
  sasson:   { label: "ששון",   full: "משפחת ששון",   chip: "bg-ss-50 text-ss-700 ring-ss-100", dot: "bg-ss-500", grad: "from-ss-500 to-ss-700", border: "border-ss-100" },
};
const RELATIONS = { parents: "הורים", children: "ילדים", close: "משפחה קרובה", extended: "משפחה מורחבת" };
const FILTERS = [
  { id: "all", label: "הכל" },
  { id: "shtauber", label: "שטאובר" },
  { id: "sasson", label: "ששון" },
  { id: "close", label: "קרובה" },
];
const MONTHS = ["ינואר","פברואר","מרץ","אפריל","מאי","יוני","יולי","אוגוסט","ספטמבר","אוקטובר","נובמבר","דצמבר"];

/* ---------- תאריכים ---------- */
const parseDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const startOfToday = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12); };
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const hebFmtEn = new Intl.DateTimeFormat("en-u-ca-hebrew", { day: "numeric", month: "long", year: "numeric" });
const hebCache = new Map();
function hebParts(d) {
  const k = d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate();
  let r = hebCache.get(k);
  if (!r) {
    const o = Object.fromEntries(hebFmtEn.formatToParts(d).map((x) => [x.type, x.value]));
    r = { day: +o.day, month: o.month, year: +(o.year || o.relatedYear) };
    hebCache.set(k, r);
  }
  return r;
}
const ADAR = { "Adar": ["Adar", "Adar II"], "Adar I": ["Adar I", "Adar"], "Adar II": ["Adar II", "Adar"] };

/** המופע הבא (מ-from והלאה) של תאריך – לועזי, או עברי (עם תיקון "נולד אחרי השקיעה") */
function nextOcc(iso, from, hebrew, afterSunset) {
  const b = parseDate(iso);
  if (!hebrew) {
    for (const y of [from.getFullYear(), from.getFullYear() + 1]) {
      const t = new Date(y, b.getMonth(), (b.getMonth() === 1 && b.getDate() === 29 && !isLeap(y)) ? 28 : b.getDate(), 12);
      if (t >= from) return t;
    }
  }
  const h = hebParts(addDays(b, afterSunset ? 1 : 0));
  const months = ADAR[h.month] || [h.month];
  for (const want of [h.day, h.day - 1]) {
    for (let i = 0; i < 400; i++) {
      const t = addDays(from, i), q = hebParts(t);
      if (q.day === want && months.includes(q.month)) return t;
    }
  }
  return addDays(from, 365);
}

function birthdayInfo(p) {
  if (typeof p === "string") p = { birthDate: p };
  const b = parseDate(p.birthDate), today = startOfToday();
  const next = nextOcc(p.birthDate, today, isHeb(p), p.afterSunset);
  const days = Math.round((next - today) / 86400000);
  let age = today.getFullYear() - b.getFullYear();
  if (today.getMonth() < b.getMonth() || (today.getMonth() === b.getMonth() && today.getDate() < b.getDate())) age--;
  const nextAge = isHeb(p)
    ? hebParts(next).year - hebParts(addDays(b, p.afterSunset ? 1 : 0)).year
    : next.getFullYear() - b.getFullYear();
  if (isHeb(p)) age = days === 0 ? nextAge : nextAge - 1;
  return { next, days, age, nextAge, thisMonth: next.getMonth() === today.getMonth() && days <= 31 };
}
/** בר/בת מצווה: גיל 13 לבן, 12 לבת – לפי התאריך העברי */
function mitzvahInfo(p) {
  if (!p.gender) return null;
  const target = p.gender === "m" ? 13 : 12, today = startOfToday();
  const b = parseDate(p.birthDate);
  const by = hebParts(addDays(b, p.afterSunset ? 1 : 0)).year;
  if (birthdayInfo(p).nextAge > target) return null;
  let next = nextOcc(p.birthDate, addDays(b, Math.round(target * 353)), true, p.afterSunset), g = 0;
  while (hebParts(next).year < by + target && g++ < 4) next = nextOcc(p.birthDate, addDays(next, 1), true, p.afterSunset);
  return { next, days: Math.round((next - today) / 86400000), kind: p.gender === "m" ? "בר מצווה" : "בת מצווה" };
}
function sendGreeting(p) {
  const i = birthdayInfo(p);
  const text = `מזל טוב ${p.firstName}! 🎉 יום הולדת ${i.days <= 30 ? i.nextAge : i.age} שמח! שתהיה לך שנה מדהימה, מלאה בשמחה, בריאות והצלחה. אוהבים אותך ❤️`;
  let num = String(p.phone || "").replace(/[^\d+]/g, "").replace(/^\+/, "");
  if (num.startsWith("00")) num = num.slice(2); else if (num.startsWith("0")) num = "972" + num.slice(1);
  if (i.days === 0 && p.id) { const t = new Date(), iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; try { sb.from("birthdays").update({ greeted_on: iso }).eq("id", p.id).then(() => {}, () => {}); } catch (e) {} }
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(text)}`, "_blank");
}
const shortDate = (d) => `${d.getDate()} ב${MONTHS[d.getMonth()]}`;

/** ימי נישואין: זוג פעם אחת */
function anniversaries(people) {
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));
  const out = [];
  for (const p of people) {
    const sp = p.spouseId && byId[p.spouseId];
    const wd = p.weddingDate || (sp && sp.weddingDate);
    if (!wd || (sp && p.id > sp.id)) continue;
    const i = birthdayInfo(wd);
    out.push({ id: `w-${p.id}`, a: p, b: sp, date: wd, days: i.days, next: i.next, years: i.nextAge });
  }
  return out.sort((x, y) => x.days - y.days);
}

function gematria(n) {
  const ones = ["","א","ב","ג","ד","ה","ו","ז","ח","ט"], tens = ["","י","כ","ל","מ","נ","ס","ע","פ","צ"];
  const hundreds = ["","ק","ר","ש","ת","תק","תר","תש","תת","תתק"];
  let s = hundreds[Math.floor(n / 100)] || "";
  const r = n % 100;
  if (r === 15) s += "טו"; else if (r === 16) s += "טז"; else s += tens[Math.floor(r / 10)] + ones[r % 10];
  return s.length === 1 ? s + "׳" : s.slice(0, -1) + "״" + s.slice(-1);
}

function hebrewDate(birthDate, afterSunset) {
  try {
    const d = addDays(parseDate(birthDate), afterSunset ? 1 : 0);
    const parts = new Intl.DateTimeFormat("en-u-ca-hebrew", { day: "numeric", year: "numeric" }).formatToParts(d);
    const day = +parts.find((p) => p.type === "day").value;
    const year = +parts.find((p) => p.type === "year").value;
    let month = new Intl.DateTimeFormat("he-u-ca-hebrew", { month: "long" }).format(d).replace(/^ב/, "");
    return `${gematria(day)} ב${month} ${gematria(year % 1000)}`;
  } catch { return ""; }
}

const gregText = (s) => { const d = parseDate(s); return `${d.getDate()} ב${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const fullName = (p) => `${p.firstName} ${p.lastName}`.trim();
const daysText = (n) => n === 0 ? "היום!" : n === 1 ? "מחר" : `בעוד ${n} ימים`;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

/* ---------- עזרים: גיל מדויק, תמונה, יומן ---------- */
function exactAge(birthDate) {
  const b = parseDate(birthDate), n = startOfToday();
  let Y = n.getFullYear() - b.getFullYear(), M = n.getMonth() - b.getMonth(), D = n.getDate() - b.getDate();
  if (D < 0) { M--; D += new Date(n.getFullYear(), n.getMonth(), 0).getDate(); }
  if (M < 0) { Y--; M += 12; }
  const parts = [[Y, "שנה אחת", "שנים"], [M, "חודש אחד", "חודשים"], [D, "יום אחד", "ימים"]]
    .filter(([v]) => v > 0).map(([v, one, many]) => v === 1 ? one : `${v} ${many}`);
  return parts.length ? parts.join(", ") : "נולד/ה היום";
}

function shrinkImage(file, max = 1600) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => b ? res(b) : rej(new Error("שגיאה בתמונה")), "image/jpeg", 0.88);
    };
    img.onerror = () => rej(new Error("לא הצלחתי לקרוא את התמונה"));
    img.src = URL.createObjectURL(file);
  });
}

let ICS_PREF = { days: [30, 7, 0], hour: 9 };
function buildIcs(list) {
  const esc = (t) => String(t).replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => "\\" + m).replace(/\n/g, "\\n");
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Nachman//Birthdays//HE", "CALSCALE:GREGORIAN", "X-WR-CALNAME:ימי הולדת"];
  const today = startOfToday();
  for (const p of list) {
    const name = fullName(p);
    let t = nextOcc(p.birthDate, today, true, p.afterSunset);
    for (let k = 0; k < 10; k++) {
      const e = addDays(t, 1), ds = (x) => `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}`;
      L.push("BEGIN:VEVENT", `UID:${p.id}-${ds(t)}@birthdays`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${ds(t)}`, `DTEND;VALUE=DATE:${ds(e)}`,
        `SUMMARY:${esc("🎂 יום הולדת ל" + name)}`);
      if (p.giftIdeas) L.push(`DESCRIPTION:${esc("רעיונות למתנה: " + p.giftIdeas)}`);
      L.push("TRANSP:TRANSPARENT",
        ...[...ICS_PREF.days].sort((a, b) => b - a).flatMap((d) => [
          "BEGIN:VALARM", "ACTION:DISPLAY",
          `DESCRIPTION:${esc(d === 0 ? "🎂 היום יום הולדת ל" + name + " – להגיד מזל טוב!" : "🎁 " + dayWhen(d) + " יום הולדת ל" + name + " – לקנות מתנה")}`,
          `TRIGGER:${d === 0 ? `PT${ICS_PREF.hour}H` : `-P${d - 1}DT${24 - ICS_PREF.hour}H`}`, "END:VALARM"]),
        "END:VEVENT");
      t = nextOcc(p.birthDate, addDays(t, 1), true, p.afterSunset);
    }
  }
  L.push("END:VCALENDAR");
  return L.join("\r\n");
}
function downloadFile(content, name, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const exportIcs = (list, name) => list.length && downloadFile(buildIcs(list), `${name || "ימי-הולדת"}.ics`, "text/calendar;charset=utf-8");

function Chip({ children, className = "" }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-medium ring-1 ring-inset ${className}`}>{children}</span>;
}

function FamilyChips({ p }) {
  const f = FAMILIES[p.family];
  return (
    <div className="flex flex-wrap gap-1.5">
      {f && <Chip className={f.chip}><span className={`w-1.5 h-1.5 rounded-full ${f.dot}`} />{f.label}</Chip>}
      {RELATIONS[p.relation] && <Chip className="bg-neutral-100 text-neutral-600 ring-neutral-200">{RELATIONS[p.relation]}</Chip>}
    </div>
  );
}

function eventsInMonth(people, y, m) {
  const start = new Date(y, m, 1, 12), end = new Date(y, m + 1, 1, 12), out = [];
  for (const p of people) {
    const t = nextOcc(p.birthDate, start, isHeb(p), p.afterSunset);
    if (t < end) {
      const age = isHeb(p) ? hebParts(t).year - hebParts(addDays(parseDate(p.birthDate), p.afterSunset ? 1 : 0)).year : t.getFullYear() - parseDate(p.birthDate).getFullYear();
      out.push({ kind: "b", day: t.getDate(), p, age });
    }
  }
  for (const w of anniversaries(people)) {
    const t = nextOcc(w.date, start, true, false);
    if (t < end) out.push({ kind: "w", day: t.getDate(), p: w.a, b: w.b, age: hebParts(t).year - hebParts(parseDate(w.date)).year });
  }
  return out.sort((a, b) => a.day - b.day);
}

const money = (n) => `₪${Number(n || 0).toLocaleString("he-IL", { maximumFractionDigits: 0 })}`;

const b64ToU8 = (b) => { const p = "=".repeat((4 - (b.length % 4)) % 4); const r = atob((b + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };
async function fnCall(action, extra = {}) {
  const { data, error } = await sb.functions.invoke("bday", { body: { action, ...extra } });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); msg = j.error || msg; } catch {}
    throw new Error(msg);
  }
  return data;
}


/* =========================================================================
   שפת עיצוב (בהשראת iOS)
   ========================================================================= */
const FAM = {
  shtauber: { label: "שטאובר", full: "משפחת שטאובר", color: "var(--st)", grad: "linear-gradient(160deg,#6AB6FF,#0A6CFF)" },
  sasson:   { label: "ששון",   full: "משפחת ששון",   color: "var(--ss)", grad: "linear-gradient(160deg,#FFC24D,#FF8A00)" },
};
const famOf = (p) => FAM[p.family] || FAM.shtauber;

/* ---------- אייקונים (בסגנון SF Symbols) ---------- */
const PATHS = {
  cake: ["M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8", "M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1", "M2 21h20", "M7 8v3", "M12 8v3", "M17 8v3", "M7 4h.01", "M12 4h.01", "M17 4h.01"],
  calendar: ["M8 2v4", "M16 2v4", "M3 10h18", { rect: [3, 4, 18, 18, 3] }],
  tree: [{ circle: [12, 5, 2.6] }, { circle: [5.5, 18.5, 2.6] }, { circle: [18.5, 18.5, 2.6] }, "M12 7.6V12", "M5.5 15.9V12h13v3.9"],
  gift: [{ rect: [3, 8, 18, 4, 1] }, "M12 8v13", "M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7", "M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"],
  gear: ["M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z", { circle: [12, 12, 3] }],
  plus: ["M12 5v14", "M5 12h14"],
  search: [{ circle: [11, 11, 7] }, "m20 20-3.5-3.5"],
  chevL: ["m15 18-6-6 6-6"],
  chevR: ["m9 18 6-6-6-6"],
  chevD: ["m6 9 6 6 6-6"],
  x: ["M18 6 6 18", "M6 6l12 12"],
  check: ["M20 6 9 17l-5-5"],
  heart: ["M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"],
  bell: ["M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9", "M10.3 21a1.94 1.94 0 0 0 3.4 0"],
  camera: ["M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z", { circle: [12, 13, 3] }],
  trash: ["M3 6h18", "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6", "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"],
  pencil: ["M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"],
  share: ["M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8", "m16 6-4-4-4 4", "M12 2v13"],
  logout: ["M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", "m16 17 5-5-5-5", "M21 12H9"],
  download: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "m7 10 5 5 5-5", "M12 15V3"],
  upload: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "m17 8-5-5-5 5", "M12 3v12"],
  wallet: ["M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1", "M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"],
  users: ["M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", { circle: [9, 7, 4] }, "M22 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75"],
  ring: [{ circle: [12, 15, 6] }, "M9.5 4.5 12 2l2.5 2.5L12 8z"],
  clock: [{ circle: [12, 12, 9] }, "M12 7v5l3 2"],
  message: ["M7.9 20A9 9 0 1 0 4 16.1L2 22Z"],
  moon: ["M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"],
};
function Ico({ n, size = 22, stroke = 2, fill = false, solid = false, className = "", style }) {
  if (solid) return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} style={style} aria-hidden="true">
      {(PATHS[n] || []).map((d, i) => typeof d === "string" ? <path key={i} d={d} fill="currentColor" /> : null)}
    </svg>
  );
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden="true">
      {(PATHS[n] || []).map((d, i) => typeof d === "string"
        ? <path key={i} d={d} fill={fill ? "currentColor" : "none"} fillOpacity={fill ? 0.18 : 0} />
        : d.circle ? <circle key={i} cx={d.circle[0]} cy={d.circle[1]} r={d.circle[2]} fill={fill ? "currentColor" : "none"} fillOpacity={fill ? 0.18 : 0} />
        : <rect key={i} x={d.rect[0]} y={d.rect[1]} width={d.rect[2]} height={d.rect[3]} rx={d.rect[4]} fill={fill ? "currentColor" : "none"} fillOpacity={fill ? 0.18 : 0} />)}
    </svg>
  );
}

/* ---------- אייקונים מלאים לסרגל (כמו SF Symbols .fill) ---------- */
function TabIcon({ n, size = 27 }) {
  const id = `tm-${n}`;
  const shapes = {
    cake: { cut: [<path key="c1" d="M4 15.2c1.3 1 2.7 1 4 0s2.7-1 4 0 2.7 1 4 0 2.7-1 4 0" stroke="#000" strokeWidth="1.6" fill="none" strokeLinecap="round" />],
      fill: [<rect key="a" x="3.5" y="11.5" width="17" height="10" rx="2.6" />, <rect key="b" x="6" y="8" width="12" height="5" rx="1.6" />,
        <rect key="c" x="7.4" y="4.6" width="1.7" height="4" rx=".85" />, <rect key="d" x="11.15" y="4.6" width="1.7" height="4" rx=".85" />, <rect key="e" x="14.9" y="4.6" width="1.7" height="4" rx=".85" />,
        <ellipse key="f" cx="8.25" cy="2.9" rx="1.15" ry="1.45" />, <ellipse key="g" cx="12" cy="2.9" rx="1.15" ry="1.45" />, <ellipse key="h" cx="15.75" cy="2.9" rx="1.15" ry="1.45" />] },
    calendar: { cut: [<rect key="c" x="4.6" y="9" width="14.8" height="1.4" fill="#000" />,
        ...[7.2, 10.6, 14, 17.4].flatMap((x, i) => [13, 16.6].map((y, j) => <rect key={`d${i}${j}`} x={x - 1.15} y={y - 1.15} width="2.3" height="2.3" rx=".6" fill="#000" />))],
      fill: [<rect key="a" x="3" y="4.2" width="18" height="17" rx="4" />, <rect key="b" x="7" y="2" width="2.2" height="4.4" rx="1.1" />, <rect key="c" x="14.8" y="2" width="2.2" height="4.4" rx="1.1" />] },
    tree: { cut: [],
      fill: [<circle key="a" cx="12" cy="5" r="3.4" />, <circle key="b" cx="5" cy="18.4" r="3.4" />, <circle key="c" cx="19" cy="18.4" r="3.4" />,
        <path key="d" d="M12 8v4.2M5 15v-2.8h14V15" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />] },
    gift: { cut: [<rect key="c" x="11.1" y="7" width="1.8" height="15" fill="#000" />],
      fill: [<rect key="a" x="4" y="12.2" width="16" height="9.3" rx="2" />, <rect key="b" x="2.5" y="7.6" width="19" height="5.4" rx="1.6" />,
        <path key="c" d="M12 7.4C10.2 3.2 6.1 2.6 5.6 5c-.4 2 2.3 2.6 6.4 2.4Z" />, <path key="d" d="M12 7.4c1.8-4.2 5.9-4.8 6.4-2.4.4 2-2.3 2.6-6.4 2.4Z" />] },
    gear: { cut: [<circle key="c" cx="12" cy="12" r="3.3" fill="#000" />],
      fill: [<path key="a" d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />] },
  }[n];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <defs><mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="#fff" />{shapes.cut}</mask></defs>
      <g mask={`url(#${id})`} fill="currentColor">{shapes.fill}</g>
    </svg>
  );
}

/* ---------- אבני בניין ---------- */
const PhotoCtx = React.createContext({});
function Avatar({ p, size = 40 }) {
  const urls = React.useContext(PhotoCtx);
  const url = p.photoPreview || (p.photoPath && urls[p.photoPath]);
  return (
    <div className="avatar" style={{ width: size, height: size, fontSize: size * 0.42, background: url ? "var(--fill)" : famOf(p).grad }}>
      {url ? <img src={url} alt="" /> : (p.firstName || "?")[0]}
    </div>
  );
}

function UserAvatar({ profile, size = 48 }) {
  const ini = ((profile.name || profile.email || "?").trim()[0] || "?").toUpperCase();
  return (
    <div className="avatar" style={{ width: size, height: size, fontSize: size * 0.42, background: profile.url ? "var(--fill)" : "linear-gradient(135deg,#9a9aa2,#636366)" }}>
      {profile.url ? <img src={profile.url} alt="" /> : ini}
    </div>
  );
}

const DAY_PRESETS = [0, 1, 3, 7, 14, 30];
const dayLabel = (d) => d === 0 ? "ביום עצמו" : d === 1 ? "יום לפני" : d === 7 ? "שבוע לפני" : d === 14 ? "שבועיים לפני" : d === 30 ? "חודש לפני" : `${d} ימים לפני`;
const dayWhen = (d) => d === 1 ? "מחר" : d === 7 ? "עוד שבוע" : d === 14 ? "עוד שבועיים" : d === 30 ? "עוד חודש" : `עוד ${d} ימים`;
const remindSummary = (days) => { const l = [...days].sort((a, b) => a - b).reverse().map(dayLabel); return l.length <= 2 ? l.join(" · ") : `${l.length} תזכורות`; };

function Section({ title, footer, children, className = "" }) {
  return (
    <section className={`section ${className}`}>
      {title && <div className="sec-h">{title}</div>}
      <div className="group">{children}</div>
      {footer && <div className="sec-f">{footer}</div>}
    </section>
  );
}

const OFFLINE_CORE = ["./", "index.html", "app.js", "manifest.json", "icon-192.png", "apple-touch-icon.png",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"];
/** מכין את האתר לעבודה בלי אינטרנט: רושם את קובץ הרקע ושומר במכשיר את כל הקבצים. */
async function prepareOffline(fetchMissing = true) {
  const out = { sw: false, cached: 0, total: OFFLINE_CORE.length, err: "" };
  try {
    if (!("serviceWorker" in navigator)) out.err = "הדפדפן לא תומך";
    else {
      if (fetchMissing) await navigator.serviceWorker.register("sw.js");
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 4000))]);
      out.sw = !!(reg && reg.active);
    }
  } catch (e) { out.err = String(e && e.message || e); }
  try {
    const c = await caches.open("bd-shell-v2");
    for (const u of OFFLINE_CORE) {
      if (!(await c.match(u)) && fetchMissing) { try { await c.add(u); } catch {} }
      if (await c.match(u)) out.cached++;
    }
  } catch (e) { out.err = out.err || String(e && e.message || e); }
  out.ready = out.sw && out.cached === out.total;
  return out;
}
function OfflineRow() {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (fetchMissing) => { setBusy(true); const r = await prepareOffline(fetchMissing); setSt(r); setBusy(false); };
  useEffect(() => { run(false); }, []);
  const text = !st ? "בודק…" : st.ready ? "מוכן ✓" : `לא מוכן (${st.cached}/${st.total}${st.sw ? "" : ", בלי קובץ רקע"})`;
  return (
    <Section title="עבודה בלי אינטרנט" footer={st && !st.ready ? (navigator.onLine ? "לוחצים על \"הכנה עכשיו\" כשיש אינטרנט, ומחכים לסימן ✓." : "צריך חיבור לאינטרנט כדי להכין.") : "אחרי ✓ אפשר לפתוח את האפליקציה גם בלי חיבור, ולצפות בנתונים."}>
      <Row title="מצב" value={text} />
      <Row title={busy ? "מכין…" : "הכנה עכשיו"} onClick={busy ? undefined : () => run(true)} chevron />
    </Section>
  );
}
const fmtBk = (d) => `${+d.slice(8)}.${+d.slice(5, 7)}.${d.slice(0, 4)}`;
/** גיבויים (רק לבעלים): גיבוי עכשיו ושחזור מגיבוי שבועי */
function BackupSection() {
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const refresh = async () => { try { setList((await fnCall("backups")).backups || []); } catch { setList(false); } };
  useEffect(() => { if (navigator.onLine) refresh(); else setList(false); }, []);
  if (list === null || list === false) return null;
  const now = async () => {
    setBusy(true); setMsg("");
    try { const r = await fnCall("backup_now"); setMsg(`נשמר גיבוי (${r.birthdays} אנשים)`); await refresh(); } catch (e) { setMsg(e.message); }
    setBusy(false);
  };
  const restore = async (d) => {
    if (!confirm(`לשחזר את הגיבוי מ-${fmtBk(d)}?\nאנשים שנמחקו יחזרו, ופרטים ששונו יחזרו למצב שבגיבוי. אנשים שנוספו אחרי הגיבוי לא יימחקו.`)) return;
    setBusy(true); setMsg("");
    try { const r = await fnCall("restore", { date: d }); setMsg(`שוחזרו ${r.restored} אנשים`); setTimeout(() => location.reload(), 900); } catch (e) { setMsg(e.message); setBusy(false); }
  };
  return (
    <Section title="גיבויים" footer={msg || "גיבוי אוטומטי כל יום ראשון בלילה, ונשמרים 8 האחרונים."}>
      <Row title={busy ? "רגע…" : "גיבוי עכשיו"} onClick={busy ? undefined : now} tint="var(--blue)" />
      {list.length === 0 && <Row title="עדיין אין גיבוי" />}
      {list.map((d) => <Row key={d} title={fmtBk(d)} value="שחזור" chevron onClick={busy ? undefined : () => restore(d)} />)}
    </Section>
  );
}
function Row({ icon, iconBg, title, sub, value, chevron, onClick, danger, avatar, children, tint }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className={`row ${avatar ? "row-av" : icon ? "row-ic" : ""} ${onClick ? "tap" : ""}`}>
      {avatar}
      {icon && <span className="sq" style={{ background: iconBg }}><Ico n={icon} size={17} stroke={2.2} /></span>}
      <span className="row-main">
        <span className={`row-title ${danger ? "danger" : ""}`} style={tint ? { color: tint } : null}>{title}</span>
        {sub && <span className="row-sub">{sub}</span>}
      </span>
      {value != null && <span className="row-val">{value}</span>}
      {children}
      {chevron && <Ico n="chevL" size={16} stroke={2.6} className="chev" />}
    </Tag>
  );
}

function Switch({ on, onChange }) {
  return <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className={`switch ${on ? "on" : ""}`}><span /></button>;
}

function Segmented({ value, options, onChange }) {
  const idx = Math.max(0, options.findIndex(([v]) => v === value));
  return (
    <div className="seg" style={{ "--n": options.length, "--i": idx }}>
      <span className="seg-thumb" />
      {options.map(([v, l]) => <button key={v} type="button" onClick={() => onChange(v)} className={value === v ? "on" : ""}>{l}</button>)}
    </div>
  );
}

function Sheet({ onClose, title, left, right, children }) {
  useEffect(() => {
    const h = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    document.documentElement.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", h); document.documentElement.style.overflow = ""; };
  }, []);
  return (
    <div className="sheet-wrap" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        {(title || left || right) && (
          <div className="sheet-nav">
            <div className="sn-side">{right}</div>
            <div className="sn-title">{title}</div>
            <div className="sn-side end">{left}</div>
          </div>
        )}
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
const NavBtn = ({ children, onClick, bold, disabled }) => <button onClick={onClick} disabled={disabled} className={`navbtn ${bold ? "bold" : ""}`}>{children}</button>;
const CircleBtn = ({ n, onClick, label }) => <button onClick={onClick} aria-label={label} className="circle-btn glass"><Ico n={n} size={18} stroke={2.4} /></button>;

const ageLabel = (i, p) => {
  const g = p && p.gender;
  if (i.days === 0) return g === "m" ? `חוגג היום בן ${i.nextAge}` : g === "f" ? `חוגגת היום בת ${i.nextAge}` : `חוגג/ת היום ${i.nextAge}`;
  return g === "m" ? `יהיה בן ${i.nextAge}` : g === "f" ? `תהיה בת ${i.nextAge}` : `יהיה ${i.nextAge}`;
};
const daysPill = (d) => d === 0 ? "היום" : d === 1 ? "מחר" : `${d} ימים`;
const todayLine = () => {
  const t = new Date();
  const g = t.toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "long" });
  return `${g} · ${hebrewDate(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`).replace(/ [^ ]+$/, "")}`;
};

/* =========================================================================
   ימי הולדת
   ========================================================================= */
function HeroWidget({ p, onOpen }) {
  const i = birthdayInfo(p);
  return (
    <button onClick={() => onOpen(p)} className="hero tap-scale">
      <div className="hero-top">
        <span className="hero-kicker"><Ico n="gift" size={15} stroke={2.4} />{i.days === 0 ? "היום חוגגים" : "יום ההולדת הקרוב"}</span>
        <Avatar p={p} size={40} />
      </div>
      <div className="hero-name">{fullName(p)}</div>
      <div className="hero-bottom">
        <div>
          <div className="hero-num">{i.days === 0 ? "🎂" : i.days}</div>
          <div className="hero-unit">{i.days === 0 ? "מזל טוב!" : i.days === 1 ? "יום · מחר" : "ימים"}</div>
        </div>
        <div className="hero-meta">
          <div>{ageLabel(i, p)}</div>
          <div>{shortDate(i.next)}</div>
          <div className="op">{hebrewDate(p.birthDate, p.afterSunset)}</div>
        </div>
      </div>
    </button>
  );
}

function WeekStrip({ list, onOpen }) {
  if (!list.length) return null;
  return (
    <div className="hscroll">
      {list.map(({ p, i }) => (
        <button key={p.id} onClick={() => onOpen(p)} className="mini tap-scale">
          <Avatar p={p} size={44} />
          <div className="mini-name">{p.firstName}</div>
          <div className={`pill ${i.days <= 1 ? "hot" : ""}`}>{daysPill(i.days)}</div>
        </button>
      ))}
    </div>
  );
}

function BirthdaysTab({ people, onOpen }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const all = useMemo(() => people.map((p) => ({ p, i: birthdayInfo(p) })).sort((a, b) => a.i.days - b.i.days), [people, DATE_BASIS]);
  const heroShown = !q.trim() && filter === "all" && all.length > 0;
  const list = all
    .filter(({ p }) => !(heroShown && p.id === all[0].p.id))
    .filter(({ p }) => filter === "all" || p.family === filter || p.relation === filter)
    .filter(({ p }) => !q.trim() || fullName(p).includes(q.trim()));
  const groups = [];
  list.forEach((x) => {
    const key = `${MONTHS[x.i.next.getMonth()]} ${x.i.next.getFullYear()}`;
    const g = groups.find((g) => g.key === key);
    g ? g.items.push(x) : groups.push({ key, items: [x] });
  });
  const ann = useMemo(() => anniversaries(people).filter((w) => w.days <= 60), [people]);
  const todayList = all.filter(({ i }) => i.days <= 1);
  const mitz = useMemo(() => people.map((p) => ({ p, m: mitzvahInfo(p) })).filter((x) => x.m && x.m.days >= 0 && x.m.days <= 365).sort((a, b) => a.m.days - b.m.days), [people]);

  if (!people.length) return <Empty />;
  return (
    <>
      {!q && filter === "all" && <>
        {todayList.length > 0 && (
          <Section title="היום ומחר">
            {todayList.map(({ p, i }) => (
              <Row key={p.id} onClick={() => onOpen(p)} avatar={<Avatar p={p} size={40} />}
                title={fullName(p)} sub={`${i.days === 0 ? "היום" : "מחר"} · ${ageLabel(i, p)}`}
                value={<button className="pill hot" style={{ border: 0 }} onClick={(e) => { e.stopPropagation(); sendGreeting(p); }}>ברכה</button>} />
            ))}
          </Section>
        )}
        <HeroWidget p={all[0].p} onOpen={onOpen} />
        <WeekStrip list={all.slice(1).filter((x) => x.i.days <= 30)} onOpen={onOpen} />
        {mitz.length > 0 && (
          <Section title="בר/בת מצווה קרובה">
            {mitz.map(({ p, m }) => (
              <Row key={p.id} onClick={() => onOpen(p)} chevron avatar={<Avatar p={p} size={34} />}
                title={p.firstName} sub={`${m.kind} · ${shortDate(m.next)}`}
                value={<span className={`pill ${m.days <= 30 ? "hot" : ""}`}>{m.days === 0 ? "היום" : m.days > 60 ? `${Math.round(m.days / 30)} חודשים` : daysPill(m.days)}</span>} />
            ))}
          </Section>
        )}
        {ann.length > 0 && (
          <Section title="ימי נישואין קרובים">
            {ann.map((w) => (
              <Row key={w.id} onClick={() => onOpen(w.a)} chevron
                avatar={<div className="pair"><Avatar p={w.a} size={34} />{w.b && <Avatar p={w.b} size={34} />}</div>}
                title={`${w.a.firstName}${w.b ? ` ו${w.b.firstName}` : ""}`} sub={`${w.years} שנים · ${shortDate(w.next)}`}
                value={<span className={`pill ${w.days <= 7 ? "hot" : ""}`}>{daysPill(w.days)}</span>} />
            ))}
          </Section>
        )}
      </>}
      <div className="search-wrap">
        <div className="search"><Ico n="search" size={17} stroke={2.4} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש" /></div>
      </div>
      <div className="chips">
        {FILTERS.map((f) => <button key={f.id} onClick={() => setFilter(f.id)} className={`chip ${filter === f.id ? "on" : ""}`}>{f.label}</button>)}
      </div>
      {groups.map((g) => (
        <Section key={g.key} title={g.key}>
          {g.items.map(({ p, i }) => (
            <Row key={p.id} onClick={() => onOpen(p)} chevron avatar={<Avatar p={p} size={40} />}
              title={<>{fullName(p)}<span className="dot" style={{ background: famOf(p).color }} /></>}
              sub={`${shortDate(i.next)} · ${ageLabel(i, p)}`}
              value={<span className={`pill ${i.days <= 7 ? "hot" : ""}`}>{daysPill(i.days)}</span>} />
          ))}
        </Section>
      ))}
      {!groups.length && <div className="empty-line">לא נמצאו תוצאות</div>}
    </>
  );
}

function Empty() {
  return (
    <div className="empty">
      <div className="empty-ic"><Ico n="cake" size={40} stroke={1.6} /></div>
      <div className="empty-t">אין עדיין ימי הולדת</div>
      <div className="empty-s">לוחצים על + כדי להוסיף את בני המשפחה.</div>
    </div>
  );
}

/* =========================================================================
   לוח
   ========================================================================= */
function CalendarTab({ people, gifts, settings, onBudget, onOpen }) {
  const [view, setView] = useState("cal");
  return (
    <>
      <div className="seg-top"><Segmented value={view} onChange={setView} options={[["cal", "ימי הולדת"], ["gifts", "מתנות ותקציב"]]} /></div>
      {view === "cal" ? <CalendarView people={people} onOpen={onOpen} /> : <GiftsTab people={people} gifts={gifts} settings={settings} onBudget={onBudget} onOpen={onOpen} />}
    </>
  );
}

const WD = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
const hebMonthStart = (d) => { let x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); while (hebParts(x).day !== 1) x = addDays(x, -1); return x; };
const hebMonthLen = (st) => { let n = 1, x = addDays(st, 1); while (hebParts(x).day !== 1) { n++; x = addDays(x, 1); } return n; };
const hebMonthName = (d) => new Intl.DateTimeFormat("he-u-ca-hebrew", { month: "long" }).format(d);

function CalendarView({ people, onOpen }) {
  const t = startOfToday();
  const [mode, setModeS] = useState(() => { try { return localStorage.getItem("bd-calmode") === "heb" ? "heb" : "greg"; } catch { return "greg"; } });
  const [ym, setYm] = useState({ y: t.getFullYear(), m: t.getMonth() });
  const [hm, setHm] = useState(() => hebMonthStart(t));
  const [sel, setSel] = useState(() => { try { return localStorage.getItem("bd-calmode") === "heb" ? hebParts(t).day : t.getDate(); } catch { return t.getDate(); } });
  const heb = mode === "heb";
  const setMode = (m) => {
    try { localStorage.setItem("bd-calmode", m); } catch {}
    if (m === "heb") { const d = ym.y === t.getFullYear() && ym.m === t.getMonth() ? t : new Date(ym.y, ym.m, 15, 12); setHm(hebMonthStart(d)); }
    else { const mid = addDays(hm, 14); setYm({ y: mid.getFullYear(), m: mid.getMonth() }); }
    setSel(null); setModeS(m);
  };
  const hlen = heb ? hebMonthLen(hm) : 0;
  const dim = new Date(ym.y, ym.m + 1, 0).getDate();
  const len = heb ? hlen : dim;
  const startDate = heb ? hm : new Date(ym.y, ym.m, 1, 12);
  const dateOf = (n) => addDays(startDate, n - 1);
  const ev = useMemo(() => {
    if (!heb) return eventsInMonth(people, ym.y, ym.m).map((e) => ({ ...e, date: new Date(ym.y, ym.m, e.day, 12) }));
    const end = addDays(hm, hlen), out = [], seen = new Set();
    for (const [y, m] of [[hm.getFullYear(), hm.getMonth()], [end.getFullYear(), end.getMonth()]]) {
      if (seen.has(y * 12 + m)) continue; seen.add(y * 12 + m);
      for (const e of eventsInMonth(people, y, m)) {
        const date = new Date(y, m, e.day, 12);
        if (date >= hm && date < end) out.push({ ...e, date, day: Math.round((date - hm) / 864e5) + 1 });
      }
    }
    return out.sort((a, b) => a.day - b.day);
  }, [people, ym, hm, heb, DATE_BASIS]);
  const cells = [...Array(startDate.getDay()).fill(null), ...Array.from({ length: len }, (_, k) => k + 1)];
  const move = (d) => {
    if (heb) setHm(d > 0 ? addDays(hm, hlen) : hebMonthStart(addDays(hm, -1)));
    else { const n = new Date(ym.y, ym.m + d, 1); setYm({ y: n.getFullYear(), m: n.getMonth() }); }
    setSel(null);
  };
  const isToday = (n) => dateOf(n).toDateString() === t.toDateString();
  const shown = sel ? ev.filter((e) => e.day === sel) : ev;
  const monthTitle = heb ? hebMonthName(hm) : MONTHS[ym.m];
  const yearTitle = heb ? gematria(hebParts(hm).year % 1000) : ym.y;
  const subTitle = (() => {
    try {
      if (heb) { const a = hm, b = dateOf(len); return `${MONTHS[a.getMonth()]}${a.getMonth() === b.getMonth() ? "" : ` – ${MONTHS[b.getMonth()]}`} ${b.getFullYear()}`; }
      const f = new Intl.DateTimeFormat("he-u-ca-hebrew", { month: "long" });
      const a = f.format(new Date(ym.y, ym.m, 1)), b = f.format(new Date(ym.y, ym.m, dim));
      const y = gematria(hebParts(new Date(ym.y, ym.m, dim)).year % 1000);
      return `${a === b ? a : `${a} – ${b}`} ${y}`;
    } catch { return ""; }
  })();
  const dayText = (n) => heb ? gematria(n) : n;
  const [dir, setDir] = useState(0);
  const touch = useRef(null);
  const swipe = (d) => { setDir(d); move(d); };
  const onTS = (e) => { const t0 = e.touches[0]; touch.current = { x: t0.clientX, y: t0.clientY }; };
  const onTE = (e) => {
    const st = touch.current; touch.current = null; if (!st) return;
    const t1 = e.changedTouches[0], dx = t1.clientX - st.x, dy = t1.clientY - st.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) swipe(dx > 0 ? 1 : -1);
  };
  const goToday = () => { setYm({ y: t.getFullYear(), m: t.getMonth() }); setHm(hebMonthStart(t)); setSel(heb ? hebParts(t).day : t.getDate()); };
  return (
    <div className="cal-swipe" onTouchStart={onTS} onTouchEnd={onTE}>
      <div className="seg-top"><Segmented value={mode} onChange={setMode} options={[["greg", "לוח לועזי"], ["heb", "לוח עברי"]]} /></div>
      <div className="card cal">
        <div className="cal-head">
          <div>
            <div className="cal-month">{monthTitle} <span className="op">{yearTitle}</span></div>
            <div className="cal-heb">{subTitle}</div>
          </div>
          <div className="cal-nav">
            <button onClick={() => swipe(-1)} className="icon-btn"><Ico n="chevR" size={20} stroke={2.6} /></button>
            <button onClick={goToday} className="today-btn">היום</button>
            <button onClick={() => swipe(1)} className="icon-btn"><Ico n="chevL" size={20} stroke={2.6} /></button>
          </div>
        </div>
        <div className="cal-grid wd">{WD.map((d) => <div key={d}>{d}</div>)}</div>
        <div className={`cal-grid ${dir ? (dir > 0 ? "slide-next" : "slide-prev") : ""}`} key={heb ? `h${+hm}` : `${ym.y}-${ym.m}`}>
          {cells.map((d, i) => {
            if (!d) return <div key={"e" + i} />;
            const de = ev.filter((e) => e.day === d), on = sel === d;
            return (
              <button key={d} onClick={() => setSel(on ? null : d)} className="cal-cell">
                <span className={`cal-num ${on ? "sel" : ""} ${isToday(d) ? "today" : ""}`}>{dayText(d)}</span>
                <span className="cal-dots">{de.slice(0, 3).map((e, j) => <i key={j} style={{ background: e.kind === "w" ? "var(--pink)" : famOf(e.p).color }} />)}</span>
              </button>
            );
          })}
        </div>
      </div>
      <Section title={sel ? `${dayText(sel)} ב${monthTitle}` : `כל האירועים ב${monthTitle}`}>
        {shown.length ? shown.map((e, i) => (
          <Row key={i} onClick={() => onOpen(e.p)} chevron
            avatar={<div className="cal-date"><b>{heb ? e.date.getDate() : e.day}</b><span>{WD[e.date.getDay()]}</span></div>}
            title={e.kind === "w" ? `${e.p.firstName}${e.b ? ` ו${e.b.firstName}` : ""}` : fullName(e.p)}
            sub={e.kind === "w" ? `💍 יום נישואין · ${e.age} שנים` : `🎂 יום הולדת ${e.age}`} />
        )) : <div className="row"><span className="row-sub">אין אירועים {sel ? "ביום הזה" : "בחודש הזה"}</span></div>}
      </Section>
    </div>
  );
}

/* =========================================================================
   עץ משפחה
   ========================================================================= */
const kidsOf = (ids, people) => people.filter((c) => (c.parentIds || []).some((pid) => ids.includes(pid))).sort((a, b) => a.birthDate.localeCompare(b.birthDate));

function TreePerson({ x, onOpen, big }) {
  const i = birthdayInfo(x);
  return (
    <button onClick={() => onOpen(x)} className="tp tap-scale">
      <div className="tp-ring" style={{ background: famOf(x).grad }}><Avatar p={x} size={big ? 72 : 54} /></div>
      <div className="tp-name">{x.firstName}</div>
      <div className="tp-sub">{i.age} · {famOf(x).label}</div>
    </button>
  );
}

function Branch({ person, people, byId, onOpen, depth }) {
  const spouse = person.spouseId ? byId[person.spouseId] : null;
  const ids = [person.id, spouse && spouse.id].filter(Boolean);
  const kids = kidsOf(ids, people);
  const [open, setOpen] = useState(null);
  const [showKids, setShowKids] = useState(true);
  const w = person.weddingDate || (spouse && spouse.weddingDate);
  return (
    <div className="branch">
      <div className={`card couple ${depth ? "" : "root"}`}>
        <div className="couple-row">
          <TreePerson x={person} onOpen={onOpen} big={!depth} />
          {spouse && <>
            <div className="couple-link"><span className="heart"><Ico n="heart" size={15} solid style={{ color: "var(--pink)" }} /></span>{w && <span className="couple-years">{birthdayInfo(w).age} שנים</span>}</div>
            <TreePerson x={spouse} onOpen={onOpen} big={!depth} />
          </>}
        </div>
        {kids.length > 0 && <button className="couple-foot" onClick={() => setShowKids(!showKids)}>{kids.length} ילדים <Ico n="chevD" size={12} stroke={2.6} style={{ transform: showKids ? "rotate(180deg)" : "", verticalAlign: "-1px" }} /></button>}
      </div>
      {kids.length > 0 && showKids && <>
        <div className="stem" />
        <div className="kids">
          {kids.map((k) => {
            const ks = k.spouseId ? byId[k.spouseId] : null;
            const kc = kidsOf([k.id, ks && ks.id].filter(Boolean), people).length;
            const i = birthdayInfo(k);
            return (
              <div key={k.id} className={`kid ${open === k.id ? "open" : ""}`}>
                <button onClick={() => onOpen(k)} className="kid-main tap-scale">
                  <Avatar p={k} size={50} />
                  <div className="kid-name">{k.firstName}</div>
                  <div className="kid-sub">{i.age}{i.days <= 7 ? " · 🎂" : ""}</div>
                </button>
                {ks && <button onClick={() => onOpen(ks)} className="kid-spouse"><Ico n="heart" size={11} solid style={{ color: "var(--pink)", flexShrink: 0 }} /><Avatar p={ks} size={18} />{ks.firstName}</button>}
                {kc > 0 && <button onClick={() => setOpen(open === k.id ? null : k.id)} className="kid-more">{kc} ילדים <Ico n="chevD" size={12} stroke={2.6} style={{ transform: open === k.id ? "rotate(180deg)" : "" }} /></button>}
              </div>
            );
          })}
        </div>
        {kids.filter((k) => k.id === open).map((k) => (
          <div key={k.id} className="sub-branch"><Branch person={k} people={people} byId={byId} onOpen={onOpen} depth={depth + 1} /></div>
        ))}
      </>}
    </div>
  );
}

function TreeTab({ people, onOpen }) {
  const [side, setSide] = useState("all");
  const byId = useMemo(() => Object.fromEntries(people.map((p) => [p.id, p])), [people]);
  const hasParents = (p) => (p.parentIds || []).some((id) => byId[id]);
  const roots = useMemo(() => {
    const seen = new Set(), out = [];
    people.slice().sort((a, b) => a.birthDate.localeCompare(b.birthDate)).forEach((p) => {
      if (seen.has(p.id) || hasParents(p)) return;
      const s = p.spouseId && byId[p.spouseId];
      if (s && hasParents(s)) return;
      seen.add(p.id); if (s) seen.add(s.id);
      out.push({ p, lonely: !s && kidsOf([p.id], people).length === 0 });
    });
    return out;
  }, [people, byId]);
  if (!people.length) return <Empty />;
  const match = (p) => side === "all" || p.family === side;
  const connected = new Set();
  const walk = (p) => { if (connected.has(p.id)) return; connected.add(p.id); const sp = p.spouseId && byId[p.spouseId]; if (sp) connected.add(sp.id); kidsOf([p.id, sp && sp.id].filter(Boolean), people).forEach(walk); };
  roots.filter((r) => !r.lonely).forEach((r) => walk(r.p));
  const loose = people.filter((p) => !connected.has(p.id) && match(p));
  const main = roots.filter((r) => !r.lonely && match(r.p));
  const gens = (() => { const d = (p, n = 1, s = new Set()) => { if (s.has(p.id)) return n; s.add(p.id); const ks = kidsOf([p.id, p.spouseId].filter(Boolean), people); return ks.length ? Math.max(...ks.map((k) => d(k, n + 1, s))) : n; }; return roots.length ? Math.max(...roots.map((r) => d(r.p))) : 0; })();
  return (
    <>
      <div className="stats">
        {[[people.length, "אנשים"], [gens, "דורות"], [people.filter((p) => p.spouseId && p.id < p.spouseId).length, "זוגות"]].map(([n, l]) => (
          <div key={l} className="card stat"><b>{n}</b><span>{l}</span></div>
        ))}
      </div>
      <Segmented value={side} onChange={setSide} options={[["all", "הכל"], ["shtauber", "שטאובר"], ["sasson", "ששון"]]} />
      {main.map((r) => <Branch key={r.p.id} person={r.p} people={people} byId={byId} onOpen={onOpen} depth={0} />)}
      {!main.length && <div className="empty-line">אין בצד הזה זוג עם ילדים עדיין</div>}
      {loose.length > 0 && (
        <Section title="עוד לא מחוברים לעץ" footer="כדי לחבר: פותחים את האדם ← עריכה ← הורים או בן/בת זוג.">
          {loose.map((p) => <Row key={p.id} onClick={() => onOpen(p)} chevron avatar={<Avatar p={p} size={34} />} title={fullName(p)} sub={famOf(p).full} />)}
        </Section>
      )}
    </>
  );
}

/* =========================================================================
   מתנות
   ========================================================================= */
function BudgetRing({ pct }) {
  const r = 52, c = 2 * Math.PI * r, v = Math.min(1, pct);
  return (
    <svg viewBox="0 0 130 130" width="130" height="130" className="ring">
      <circle cx="65" cy="65" r={r} stroke="rgba(52,199,89,.18)" strokeWidth="16" fill="none" />
      <circle cx="65" cy="65" r={r} stroke={pct > 1 ? "var(--red)" : "var(--green)"} strokeWidth="16" fill="none" strokeLinecap="round"
        strokeDasharray={`${c * v} ${c}`} transform="rotate(-90 65 65)" style={{ transition: "stroke-dasharray .6s ease" }} />
    </svg>
  );
}

function GiftsTab({ people, gifts, settings, onBudget, onOpen }) {
  const [year, setYear] = useState(new Date().getFullYear());
  const [edit, setEdit] = useState(false), [val, setVal] = useState("");
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));
  const ofYear = gifts.filter((g) => g.year === year);
  const spent = ofYear.filter((g) => g.bought).reduce((s, g) => s + Number(g.price || 0), 0);
  const planned = ofYear.filter((g) => !g.bought).reduce((s, g) => s + Number(g.price || 0), 0);
  const budget = Number(settings.yearly_budget || 0);
  const months = Array.from({ length: 12 }, (_, m) => ofYear.filter((g) => byId[g.person_id] && parseDate(byId[g.person_id].birthDate).getMonth() === m).reduce((s, g) => s + Number(g.price || 0), 0));
  const maxM = Math.max(1, ...months);
  const upcoming = people.map((p) => ({ p, i: birthdayInfo(p) })).filter((x) => x.i.days <= 45).sort((a, b) => a.i.days - b.i.days);
  return (
    <>
      <div className="year-switch">
        <button onClick={() => setYear(year - 1)} className="icon-btn"><Ico n="chevR" size={20} stroke={2.6} /></button>
        <b>{year}</b>
        <button onClick={() => setYear(year + 1)} className="icon-btn"><Ico n="chevL" size={20} stroke={2.6} /></button>
      </div>
      <div className="card budget">
        <div className="budget-ring">
          <BudgetRing pct={budget ? spent / budget : 0} />
          <div className="ring-center"><b>{budget ? `${Math.round((spent / budget) * 100)}%` : "—"}</b><span>מהתקציב</span></div>
        </div>
        <div className="budget-info">
          <div className="kicker">הוצאות על מתנות</div>
          <div className="big-money">{money(spent)}</div>
          <div className="row-sub">{budget ? `מתוך ${money(budget)} · נשארו ${money(Math.max(0, budget - spent))}` : "לא הוגדר תקציב"}</div>
          {planned > 0 && <div className="row-sub">ועוד {money(planned)} ברעיונות</div>}
          <button className="tinted-btn" onClick={() => { setVal(budget || ""); setEdit(!edit); }}>{budget ? "שינוי תקציב" : "הגדרת תקציב"}</button>
        </div>
      </div>
      {edit && (
        <Section>
          <div className="row">
            <input autoFocus value={val} onChange={(e) => setVal(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="תקציב שנתי ב-₪" className="plain-input" />
            <button className="navbtn bold" onClick={async () => { await onBudget(val === "" ? null : +val); setEdit(false); }}>שמירה</button>
          </div>
        </Section>
      )}
      <Section title="לפי חודש יום ההולדת">
        <div className="bars">
          {months.map((v, m) => (
            <div key={m} className="bar-col">
              <span className="bar-v">{v ? (v >= 1000 ? `${Math.round(v / 100) / 10}K` : v) : ""}</span>
              <span className="bar" style={{ height: `${Math.max(v ? 6 : 3, (v / maxM) * 100)}%`, background: v ? "var(--green)" : "var(--fill)" }} />
              <span className="bar-l">{MONTHS[m].slice(0, 3)}</span>
            </div>
          ))}
        </div>
      </Section>
      <Section title="ב-45 הימים הקרובים">
        {upcoming.length ? upcoming.map(({ p, i }) => {
          const g = gifts.filter((x) => x.person_id === p.id && x.year === i.next.getFullYear());
          const bought = g.some((x) => x.bought);
          return <Row key={p.id} onClick={() => onOpen(p)} chevron avatar={<Avatar p={p} size={36} />} title={fullName(p)} sub={`${daysPill(i.days)} · ${shortDate(i.next)}`}
            value={<span className={`status ${bought ? "ok" : g.length ? "mid" : "no"}`}>{bought ? "נקנתה" : g.length ? "יש רעיון" : "אין מתנה"}</span>} />;
        }) : <div className="row"><span className="row-sub">אין ימי הולדת בקרוב</span></div>}
      </Section>
    </>
  );
}

function PersonGifts({ p, gifts, api }) {
  const mine = gifts.filter((g) => g.person_id === p.id).sort((a, b) => b.year - a.year || a.created_at.localeCompare(b.created_at));
  const [year, setYear] = useState(birthdayInfo(p).next.getFullYear());
  const [title, setTitle] = useState(""), [price, setPrice] = useState(""), [busy, setBusy] = useState(false);
  const years = [...new Set(mine.map((g) => g.year))];
  const add = async () => {
    if (!title.trim()) return;
    setBusy(true);
    try { await api.add({ person_id: p.id, year: +year, title: title.trim(), price: price === "" ? null : +price }); setTitle(""); setPrice(""); }
    finally { setBusy(false); }
  };
  return (
    <>
      <Section title="מתנה חדשה">
        <div className="row"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="מה המתנה?" maxLength={200} className="plain-input" /></div>
        <div className="row">
          <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} placeholder="מחיר ₪" inputMode="decimal" className="plain-input" />
          <select value={year} onChange={(e) => setYear(e.target.value)} className="plain-select">
            {[1, 0, -1, -2, -3].map((d) => new Date().getFullYear() + d).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <button onClick={add} disabled={busy || !title.trim()} className="navbtn bold">הוספה</button>
        </div>
      </Section>
      {years.map((y) => (
        <Section key={y} title={`מתנות ${y}`}>
          {mine.filter((g) => g.year === y).map((g) => (
            <div key={g.id} className="row">
              <button onClick={() => api.toggle(g)} className={`check ${g.bought ? "on" : ""}`}>{g.bought && <Ico n="check" size={14} stroke={3} />}</button>
              <span className="row-main"><span className="row-title">{g.title}</span><span className="row-sub">{g.bought ? "נקנתה" : "רעיון"}</span></span>
              {g.price != null && <span className="row-val strong">{money(g.price)}</span>}
              <button onClick={() => api.remove(g)} className="icon-btn danger"><Ico n="trash" size={17} /></button>
            </div>
          ))}
        </Section>
      ))}
    </>
  );
}

/* =========================================================================
   כרטיס אדם (כמו "אנשי קשר")
   ========================================================================= */
function Lightbox({ url, name, onClose }) {
  useEffect(() => { const h = (e) => e.key === "Escape" && (e.stopPropagation(), onClose()); window.addEventListener("keydown", h, true); return () => window.removeEventListener("keydown", h, true); }, []);
  return ReactDOM.createPortal(
    <div className="lightbox" onClick={onClose}>
      <div className="lb-bar"><span>{name}</span><button onClick={onClose}>סגירה</button></div>
      <img src={url} alt={name} />
    </div>, document.body);
}

function PersonSheet({ p, people, gifts, giftApi, onClose, onEdit }) {
  const urls = React.useContext(PhotoCtx);
  const photoUrl = p.photoPreview || (p.photoPath && urls[p.photoPath]);
  const [zoom, setZoom] = useState(false);
  const i = birthdayInfo(p);
  const byId = Object.fromEntries(people.map((x) => [x.id, x]));
  const parents = (p.parentIds || []).map((id) => byId[id]).filter(Boolean);
  const kids = people.filter((x) => (x.parentIds || []).includes(p.id));
  const spouse = p.spouseId && byId[p.spouseId];
  const wd = p.weddingDate || (spouse && spouse.weddingDate);
  const w = wd && birthdayInfo(wd);
  const [tab, setTab] = useState("info");
  const greet = () => sendGreeting(p);
  const mz = mitzvahInfo(p);
  return (
    <Sheet onClose={onClose} right={<NavBtn onClick={onClose}>סגירה</NavBtn>} left={<NavBtn onClick={() => onEdit(p)}>עריכה</NavBtn>}>
      <div className="contact-head">
        {photoUrl ? <button className="av-tap" onClick={() => setZoom(true)} aria-label="הצגת התמונה"><Avatar p={p} size={96} /></button> : <Avatar p={p} size={96} />}
        {zoom && <Lightbox url={photoUrl} name={fullName(p)} onClose={() => setZoom(false)} />}
        <div className="contact-name">{fullName(p)}</div>
        <div className="contact-sub"><span className="dot" style={{ background: famOf(p).color }} />{famOf(p).full} · {RELATIONS[p.relation]}</div>
      </div>
      <div className="actions">
        <button onClick={greet} className="action"><Ico n="message" size={20} /><span>שלח ברכה בוואטסאפ</span></button>
        <button onClick={() => exportIcs([p], p.firstName)} className="action"><Ico n="bell" size={20} /><span>הוסף ליומן</span></button>
        <button onClick={() => setTab("gifts")} className="action"><Ico n="gift" size={20} /><span>מתנות</span></button>
        <button onClick={() => onEdit(p)} className="action"><Ico n="pencil" size={20} /><span>עריכה</span></button>
      </div>
      <div className="countdown card">
        <div><b>{i.days === 0 ? "🎂" : i.days}</b><span>{i.days === 0 ? "היום!" : "ימים"}</span></div>
        <div className="cd-text">
          <div className="row-title">{i.days === 0 ? "יום הולדת שמח!" : `${isHeb(p) ? "יום ההולדת העברי" : "יום ההולדת"} – ${shortDate(i.next)}`}</div>
          <div className="row-sub">{ageLabel(i, p)} · {i.next.toLocaleDateString("he-IL", { weekday: "long" })}</div>
        </div>
      </div>
      <Segmented value={tab} onChange={setTab} options={[["info", "פרטים"], ["gifts", `מתנות${gifts.filter((g) => g.person_id === p.id).length ? ` (${gifts.filter((g) => g.person_id === p.id).length})` : ""}`]]} />
      {tab === "info" ? <>
        <Section>
          <Row title="גיל מדויק" value={exactAge(p.birthDate)} />
          <Row title="תאריך לידה" value={gregText(p.birthDate)} />
          <Row title="תאריך עברי" value={hebrewDate(p.birthDate, p.afterSunset)} />
          {p.afterSunset && <Row title="נולד/ה אחרי השקיעה" value="כן" />}
          {mz && mz.days >= 0 && <Row title={mz.kind} value={`${shortDate(mz.next)} · ${mz.days === 0 ? "היום!" : mz.days > 60 ? `עוד ${Math.round(mz.days / 30)} חודשים` : daysPill(mz.days)}`} />}
        </Section>
        {(spouse || parents.length > 0 || kids.length > 0) && (
          <Section title="משפחה">
            {spouse && <Row title="בן/בת זוג" value={fullName(spouse)} />}
            {w && <Row title="יום נישואין" value={`${gregText(wd)} · ${w.days === 0 ? "היום!" : daysPill(w.days)}`} />}
            {parents.length > 0 && <Row title="הורים" value={parents.map((x) => x.firstName).join(" ו")} />}
            {kids.length > 0 && <Row title="ילדים" value={kids.map((k) => k.firstName).join(", ")} />}
          </Section>
        )}
        {p.giftIdeas && <Section title="רעיונות למתנה"><div className="row"><span className="row-title wrap">{p.giftIdeas}</span></div></Section>}
      </> : <PersonGifts p={p} gifts={gifts} api={giftApi} />}
    </Sheet>
  );
}

/* =========================================================================
   הוספה / עריכה (טופס iOS)
   ========================================================================= */
const EMPTY = { firstName: "", lastName: "שטאובר", family: "shtauber", relation: "close", birthDate: "", parentIds: [], spouseId: null, giftIdeas: "", photoPath: null, celebrateHebrew: false, afterSunset: false, weddingDate: "", gender: "", phone: "" };

function EditSheet({ initial, people, onClose, onSave, onDelete }) {
  const [form, setForm] = useState(() => ({ ...EMPTY, ...(initial || {}) }));
  const [confirmDel, setConfirmDel] = useState(false);
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState({ blob: null, preview: null, remove: false });
  const [pick, setPick] = useState(false);
  const fileRef = useRef(null);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const others = people.filter((p) => p.id !== form.id).sort((a, b) => fullName(a).localeCompare(fullName(b), "he"));
  const pickPhoto = async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; try { const blob = await shrinkImage(f); setPhoto({ blob, preview: URL.createObjectURL(blob), remove: false }); } catch (er) { setErr(er.message); } };
  const toggleParent = (id) => set("parentIds", form.parentIds.includes(id) ? form.parentIds.filter((x) => x !== id) : [...form.parentIds, id].slice(-2));
  const save = async () => {
    if (!form.firstName.trim()) return setErr("צריך שם פרטי");
    if (!form.birthDate) return setErr("צריך תאריך לידה");
    setBusy(true); setErr("");
    try { await onSave({ ...form, firstName: form.firstName.trim(), lastName: form.lastName.trim(), id: form.id || uid() }, photo); }
    catch (er) { setErr(er.message || "השמירה נכשלה"); setBusy(false); }
  };
  const avatarP = { ...form, firstName: form.firstName || "?", photoPreview: photo.preview, photoPath: photo.remove ? null : form.photoPath };
  const hasPhoto = photo.preview || (form.photoPath && !photo.remove);
  return (
    <Sheet onClose={onClose} title={initial ? "עריכה" : "בן משפחה חדש"}
      right={<NavBtn onClick={onClose}>ביטול</NavBtn>} left={<NavBtn bold onClick={save} disabled={busy}>{busy ? "שומר…" : initial ? "סיום" : "הוספה"}</NavBtn>}>
      <div className="photo-edit">
        <Avatar p={avatarP} size={104} />
        <button className="tinted-btn sm" onClick={() => fileRef.current.click()}>{hasPhoto ? "החלפת תמונה" : "הוספת תמונה"}</button>
        {hasPhoto && <button className="link-btn danger" onClick={() => setPhoto({ blob: null, preview: null, remove: true })}>הסרה</button>}
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickPhoto} />
      </div>
      {err && <div className="form-err">{err}</div>}
      <Section>
        <div className="row"><input className="plain-input" placeholder="שם פרטי" value={form.firstName} onChange={(e) => set("firstName", e.target.value)} /></div>
        <div className="row"><input className="plain-input" placeholder="שם משפחה" value={form.lastName} onChange={(e) => set("lastName", e.target.value)} /></div>
      </Section>
      <Section title="שיוך">
        <div className="row"><Segmented value={form.family} onChange={(v) => { set("family", v); if (!form.lastName || form.lastName === "שטאובר" || form.lastName === "ששון") set("lastName", v === "shtauber" ? "שטאובר" : "ששון"); }} options={[["shtauber", "שטאובר"], ["sasson", "ששון"]]} /></div>
        <div className="row"><Segmented value={form.relation} onChange={(v) => set("relation", v)} options={Object.entries(RELATIONS).map(([k, l]) => [k, l.replace("משפחה ", "")])} /></div>
      </Section>
      <Section title="פרטים">
        <div className="row"><Segmented value={form.gender || ""} onChange={(v) => set("gender", v)} options={[["", "לא צוין"], ["m", "זכר"], ["f", "נקבה"]]} /></div>
        <div className="row"><span className="row-main"><span className="row-title">טלפון</span><span className="row-sub">לשליחת ברכה בוואטסאפ</span></span><input type="tel" dir="ltr" className="plain-input num-in" style={{ width: 150 }} placeholder="050-0000000" value={form.phone || ""} onChange={(e) => set("phone", e.target.value)} /></div>
      </Section>
      <Section title="יום הולדת" footer={form.birthDate ? `תאריך עברי: ${hebrewDate(form.birthDate, form.afterSunset)}` : null}>
        <div className="row"><span className="row-main"><span className="row-title">תאריך לידה</span></span><input type="date" className="date-input" value={form.birthDate} onChange={(e) => set("birthDate", e.target.value)} /></div>
        <div className="row"><span className="row-main"><span className="row-title">נולד/ה אחרי השקיעה</span><span className="row-sub">התאריך העברי עובר ליום הבא</span></span><Switch on={form.afterSunset} onChange={(v) => set("afterSunset", v)} /></div>
      </Section>
      {others.length > 0 && (
        <Section title="משפחה">
          <div className="row"><span className="row-main"><span className="row-title">בן/בת זוג</span></span>
            <select className="plain-select end" value={form.spouseId || ""} onChange={(e) => set("spouseId", e.target.value || null)}>
              <option value="">אין</option>{others.map((p) => <option key={p.id} value={p.id}>{fullName(p)}</option>)}
            </select>
          </div>
          {form.spouseId && <div className="row"><span className="row-main"><span className="row-title">תאריך חתונה</span></span><input type="date" className="date-input" value={form.weddingDate || ""} onChange={(e) => set("weddingDate", e.target.value)} /></div>}
          <Row title="הורים" value={form.parentIds.map((id) => others.find((o) => o.id === id)?.firstName).filter(Boolean).join(" ו") || "לא נבחרו"} chevron onClick={() => setPick(!pick)} />
          {pick && <div className="row pick">{others.map((p) => <button key={p.id} type="button" onClick={() => toggleParent(p.id)} className={`chip ${form.parentIds.includes(p.id) ? "on" : ""}`}>{fullName(p)}</button>)}</div>}
        </Section>
      )}
      <Section title="רעיונות למתנה">
        <div className="row"><textarea rows={3} maxLength={1000} className="plain-input area" value={form.giftIdeas || ""} onChange={(e) => set("giftIdeas", e.target.value)} placeholder="אופציונלי" /></div>
      </Section>
      {initial && <Section><button className="row tap center" onClick={() => confirmDel ? onDelete(form.id) : setConfirmDel(true)}><span className="row-title danger">{confirmDel ? "ללחוץ שוב כדי למחוק" : "מחיקת בן משפחה"}</span></button></Section>}
    </Sheet>
  );
}

/* =========================================================================
   הגדרות (כמו אפליקציית ההגדרות)
   ========================================================================= */
function SettingsTab({ people, settings, onHour, onRemind, onWeekly, onBasis, profile, onProfile, onImport, onEdit, onLogout, email }) {
  const [theme, setThemeS] = useState(() => { try { return localStorage.getItem("bd-theme") || "auto"; } catch { return "auto"; } });
  const setTheme = (v) => { setThemeS(v); window.__applyTheme(v); };
  const [showRemind, setShowRemind] = useState(false), [custom, setCustom] = useState("");
  const [pname, setPname] = useState(profile.name), [pmsg, setPmsg] = useState("");
  const avRef = useRef(null);
  const basis = settings.date_basis || "per";
  const rdays = settings.remind_days && settings.remind_days.length ? settings.remind_days : [30, 7, 1, 0];
  const toggleDay = (d) => { const has = rdays.includes(d); if (has && rdays.length === 1) return; onRemind((has ? rdays.filter((x) => x !== d) : [...rdays, d]).sort((a, b) => b - a)); };
  const addCustom = () => { const n = Math.round(Number(custom)); if (!(n >= 0 && n <= 365)) return; if (!rdays.includes(n)) onRemind([...rdays, n].sort((a, b) => b - a)); setCustom(""); };
  const pickAvatar = async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; try { setPmsg("מעלה…"); await onProfile({ photo: { blob: await shrinkImage(f, 256) } }); setPmsg(""); } catch (er) { setPmsg(er.message); } };
  const saveName = async () => { if (pname.trim() !== profile.name) try { await onProfile({ name: pname.trim() }); } catch (er) { setPmsg(er.message); } };
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const [push, setPush] = useState("checking"), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const [members, setMembers] = useState(null), [owner, setOwner] = useState(true);
  const [mEmail, setMEmail] = useState(""), [mPass, setMPass] = useState(""), [mMsg, setMMsg] = useState("");
  const [showPeople, setShowPeople] = useState(false);
  const fileRef = useRef(null);
  useEffect(() => {
    if (supported) navigator.serviceWorker.getRegistration().then(async (r) => setPush(r && (await r.pushManager.getSubscription()) ? "on" : "off")).catch(() => setPush("off")); else setPush("off");
    fnCall("members").then((r) => setMembers(r.members)).catch(() => setOwner(false));
  }, []);
  const enable = async () => {
    setBusy(true); setMsg("");
    try {
      const reg = await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready;
      if ((await Notification.requestPermission()) !== "granted") throw new Error("לא אישרת התראות. אפשר לאשר בהגדרות האייפון ← התראות.");
      const { publicKey } = await fnCall("key");
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(publicKey) });
      const j = sub.toJSON();
      const { error } = await sb.from("bday_push_subs").upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: "endpoint" });
      if (error) throw error;
      setPush("on"); setMsg("ההתראות פעילות במכשיר הזה");
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  const disable = async () => { const r = await navigator.serviceWorker.getRegistration(); const s = r && await r.pushManager.getSubscription(); if (s) { await sb.from("bday_push_subs").delete().eq("endpoint", s.endpoint); await s.unsubscribe(); } setPush("off"); };
  const test = async () => { setBusy(true); try { const r = await fnCall("test"); setMsg(r.sent ? "נשלחה התראת בדיקה" : "לא נמצא מכשיר רשום"); } catch (e) { setMsg(e.message); } finally { setBusy(false); } };
  const addMember = async () => { try { await fnCall("add", { email: mEmail, password: mPass }); setMEmail(""); setMPass(""); setMMsg("נוסף/ה. אפשר להתחבר עם הפרטים האלה."); const r = await fnCall("members"); setMembers(r.members); } catch (e) { setMMsg(e.message); } };
  const removeMember = async (id) => { if (!confirm("להפסיק את השיתוף?")) return; await fnCall("remove", { id }); const r = await fnCall("members"); setMembers(r.members); };
  const importJson = (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(r.result); if (!Array.isArray(d)) throw 0; onImport(d).then(() => alert(`נטענו ${d.length} בני משפחה`)); } catch { alert("הקובץ לא תקין"); } }; r.readAsText(f); };

  return (
    <>
      <Section title="פרופיל" footer={pmsg || null}>
        <div className="prof-row">
          <button className="prof-av" onClick={() => avRef.current.click()} aria-label="שינוי תמונה"><UserAvatar profile={{ ...profile, name: pname }} size={64} /></button>
          <div className="prof-in">
            <input className="plain-input" placeholder="השם שלך" value={pname} onChange={(e) => setPname(e.target.value)} onBlur={saveName} />
            <span className="prof-mail">{email}</span>
          </div>
        </div>
        <input ref={avRef} type="file" accept="image/*" hidden onChange={pickAvatar} />
        <Row title={profile.path ? "החלפת תמונה" : "הוספת תמונת פרופיל"} tint="var(--blue)" onClick={() => avRef.current.click()} />
        {profile.path && <Row title="הסרת התמונה" danger onClick={() => onProfile({ photo: { remove: true } })} />}
      </Section>

      <Section title="ספירה" footer="הספירה לאחור, המיון והתזכורות של כולם לפי התאריך העברי.">
        <div className="row"><span>לפי התאריך העברי</span></div>
      </Section>

      <BackupSection />

      <OfflineRow />

      <Section title="מראה" footer="הבחירה נשמרת במכשיר הזה ומשפיעה על כל האפליקציה מיד.">
        <div className="row"><Segmented value={theme} onChange={setTheme} options={[["auto", "אוטומטי"], ["light", "בהיר"], ["dark", "כהה"]]} /></div>
      </Section>

      <Section title="התראות" footer={isIOS && !standalone ? "באייפון התראות עובדות רק מהאייקון במסך הבית: ב-Safari לוחצים שיתוף ← הוספה למסך הבית, ופותחים משם." : msg || "ההתראות מגיעות לפי ברירת המחדל שבחרת – גם לימי נישואין."}>
        <div className="row row-ic">
          <span className="sq" style={{ background: "var(--red)" }}><Ico n="bell" size={17} stroke={2.2} /></span>
          <span className="row-main"><span className="row-title">התראות לאייפון</span></span>
          {supported && (!isIOS || standalone) ? <Switch on={push === "on"} onChange={(v) => v ? enable() : disable()} /> : <span className="row-val">לא זמין כאן</span>}
        </div>
        <div className="row row-ic">
          <span className="sq" style={{ background: "var(--indigo)" }}><Ico n="clock" size={17} stroke={2.2} /></span>
          <span className="row-main"><span className="row-title">שעת התזכורת</span></span>
          <select value={settings.notify_hour ?? 9} onChange={(e) => onHour(+e.target.value)} className="plain-select end">
            {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
          </select>
        </div>
        <div className="row row-ic">
          <span className="sq" style={{ background: "var(--teal)" }}><Ico n="calendar" size={17} stroke={2.2} /></span>
          <span className="row-main"><span className="row-title">סיכום שבועי</span><span className="row-sub">בימי ראשון, מי חוגג השבוע</span></span>
          <Switch on={settings.weekly_summary !== false} onChange={(v) => onWeekly(v)} />
        </div>
        <Row icon="bell" iconBg="var(--orange)" title="תזכורת מראש" value={remindSummary(rdays)} chevron onClick={() => setShowRemind(true)} />
        {push === "on" && <Row icon="check" iconBg="var(--green)" title="שליחת התראת בדיקה" onClick={busy ? null : test} tint="var(--blue)" />}
      </Section>

      <Section title="שיתוף" footer={owner ? "אביגיל מקבלת משתמש משלה, רואה ועורכת את אותה רשימה ומקבלת התראות משלה." : "הרשימה הזאת משותפת איתך."}>
        {owner ? <>
          {(members || []).map((m) => <Row key={m.id} icon="users" iconBg="var(--blue)" title={<span dir="ltr">{m.email}</span>} value={<button className="link-btn danger" onClick={() => removeMember(m.id)}>הסרה</button>} />)}
          <div className="row"><input className="plain-input" dir="ltr" type="email" placeholder="אימייל" value={mEmail} onChange={(e) => setMEmail(e.target.value)} /></div>
          <div className="row"><input className="plain-input" dir="ltr" placeholder="סיסמה (8 תווים לפחות)" value={mPass} onChange={(e) => setMPass(e.target.value)} />
            <button className="navbtn bold" disabled={!mEmail || mPass.length < 8} onClick={addMember}>הוספה</button></div>
          {mMsg && <div className="row"><span className="row-sub">{mMsg}</span></div>}
        </> : <Row icon="users" iconBg="var(--blue)" title="רשימה משותפת" value="פעיל" />}
      </Section>

      <Section title="יומן וגיבוי" footer="הכל נשמר בענן ומסונכרן בין המכשירים. הגיבוי הוא שכבת ביטחון נוספת.">
        <Row icon="calendar" iconBg="var(--red)" title="הוספת כולם ליומן האייפון" chevron onClick={() => exportIcs(people)} />
        <Row icon="download" iconBg="var(--green)" title="ייצוא גיבוי" chevron onClick={() => downloadFile(JSON.stringify(people.map(({ photoPreview, ...p }) => p), null, 2), `family-backup-${new Date().toISOString().slice(0, 10)}.json`, "application/json")} />
        <Row icon="upload" iconBg="var(--orange)" title="ייבוא גיבוי" chevron onClick={() => fileRef.current.click()} />
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importJson} />
      </Section>

      <Section title={`כל בני המשפחה · ${people.length}`}>
        <Row icon="users" iconBg="var(--gray)" title={showPeople ? "הסתרת הרשימה" : "הצגת הרשימה"} chevron onClick={() => setShowPeople(!showPeople)} />
        {showPeople && people.slice().sort((a, b) => fullName(a).localeCompare(fullName(b), "he")).map((p) =>
          <Row key={p.id} onClick={() => onEdit(p)} chevron avatar={<Avatar p={p} size={32} />} title={fullName(p)} sub={gregText(p.birthDate)} />)}
      </Section>

      <Section footer={email ? `מחובר/ת בתור ${email}` : null}>
        <button className="row tap center" onClick={onLogout}><span className="row-title danger">התנתקות</span></button>
      </Section>

      {showRemind && (
        <Sheet title="תזכורת מראש" onClose={() => setShowRemind(false)} right={<NavBtn bold onClick={() => setShowRemind(false)}>סיום</NavBtn>}>
          <Section footer="בכל יום שסימנת תגיע התראה בשעה שהגדרת, וגם ייצוא היומן יעקוב אחריהן.">
            {[...new Set([...DAY_PRESETS, ...rdays])].sort((a, b) => a - b).map((d) => (
              <Row key={d} title={dayLabel(d)} onClick={() => toggleDay(d)}>{rdays.includes(d) && <Ico n="check" size={18} stroke={2.8} className="chk" />}</Row>
            ))}
          </Section>
          <Section title="בחירה אישית" footer="כמה ימים לפני האירוע (0 עד 365).">
            <div className="row">
              <input className="plain-input" type="number" inputMode="numeric" min="0" max="365" placeholder="מספר ימים לפני" value={custom} onChange={(e) => setCustom(e.target.value)} />
              <button className="navbtn bold" disabled={custom === ""} onClick={addCustom}>הוספה</button>
            </div>
          </Section>
        </Sheet>
      )}
    </>
  );
}

/* =========================================================================
   כניסה
   ========================================================================= */
function Login() {
  const [email, setEmail] = useState(""), [pass, setPass] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const login = async (e) => { e.preventDefault(); setBusy(true); setMsg(""); const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pass }); setBusy(false); if (error) setMsg("האימייל או הסיסמה לא נכונים"); };
  const forgot = async () => { if (!email.trim()) return setMsg("כתוב קודם את האימייל"); const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname }); setMsg(error ? error.message : "נשלח אליך מייל לאיפוס סיסמה"); };
  return (
    <div className="login">
      <form onSubmit={login} className="login-box">
        <img src="icon-192.png" alt="" className="login-icon" />
        <h1 className="large-title center">ימי הולדת</h1>
        <p className="login-sub">שטאובר · ששון</p>
        <div className="group">
          <div className="row"><input className="plain-input" type="email" dir="ltr" placeholder="אימייל" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="row"><input className="plain-input" type="password" dir="ltr" placeholder="סיסמה" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} /></div>
        </div>
        {msg && <div className="form-err">{msg}</div>}
        <button disabled={busy} className="primary-btn">{busy ? "מתחבר…" : "התחברות"}</button>
        <button type="button" onClick={forgot} className="link-btn">שכחתי סיסמה</button>
      </form>
    </div>
  );
}

function Root() {
  // פתיחה מיידית: אם כבר התחברנו בעבר, נכנסים ישר לאפליקציה בלי לחכות לאימות מול השרת
  const [session, setSession] = useState(() => { try { const c = JSON.parse(localStorage.getItem("bd-user") || "null"); return c ? { user: c, optimistic: true } : undefined; } catch { return undefined; } });
  useEffect(() => {
    const cached = () => { try { return JSON.parse(localStorage.getItem("bd-user") || "null"); } catch { return null; } };
    const apply = (s) => {
      if (s) { try { localStorage.setItem("bd-user", JSON.stringify({ id: s.user.id, email: s.user.email })); } catch {} setSession(s); }
      else { const c = cached(); setSession(!navigator.onLine && c ? { user: c, offline: true } : null); }
    };
    sb.auth.getSession().then(({ data }) => { if (data.session || navigator.onLine || !cached()) apply(data.session); }).catch(() => { if (!cached()) apply(null); });
    const { data } = sb.auth.onAuthStateChange((e, s) => { if (e === "SIGNED_OUT") { try { localStorage.removeItem("bd-user"); localStorage.removeItem("bd-data"); } catch {} setSession(null); } else apply(s); });
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <div className="splash"><img src="icon-192.png" alt="" /></div>;
  return session ? <App userId={session.user.id} email={session.user.email} /> : <Login />;
}

/* =========================================================================
   האפליקציה
   ========================================================================= */
const TABS = [
  { id: "birthdays", label: "ימי הולדת", icon: "cake", title: "ימי הולדת" },
  { id: "calendar", label: "לוח", icon: "calendar", title: "לוח שנה" },
  { id: "tree", label: "עץ", icon: "tree", title: "עץ משפחה" },
  { id: "settings", label: "הגדרות", icon: "gear", title: "הגדרות" },
];

const readCache = () => { try { return JSON.parse(localStorage.getItem("bd-data") || "null"); } catch { return null; } };
function App({ userId, email }) {
  const c0 = useMemo(readCache, []);
  const [people, setPeople] = useState(() => c0 ? c0.rows.map(fromRow) : []);
  const [loaded, setLoaded] = useState(!!c0);
  const [photoUrls, setPhotoUrls] = useState({});
  const [tab, setTab] = useState("birthdays");
  const [detailId, setDetailId] = useState(null);
  const [editing, setEditing] = useState(undefined);
  const [gifts, setGifts] = useState(() => (c0 && c0.gifts) || []);
  const [settings, setSettings] = useState(() => (c0 && c0.settings) || { yearly_budget: null, notify_hour: 9, remind_days: [30, 7, 1, 0] });
  const [ownerId, setOwnerId] = useState((c0 && c0.owner) || userId);
  const [offline, setOffline] = useState(false);
  const dayNow = () => { const d = new Date(); return d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate(); };
  const [dayKey, setDayKey] = useState(dayNow);
  const [undo, setUndo] = useState(null);
  const pending = React.useRef(null);
  const [profile, setProfile] = useState({ name: "", path: null, url: null, email });
  const loadProfile = async () => {
    let data = null; try { data = (await sb.auth.getUser()).data; } catch {}
    const m = (data && data.user && data.user.user_metadata) || {};
    let url = null;
    if (m.avatar_path) { const { data: sg } = await sb.storage.from(BUCKET).createSignedUrl(m.avatar_path, 60 * 60 * 24); url = (sg && sg.signedUrl) || null; }
    setProfile({ name: m.name || "", path: m.avatar_path || null, url, email });
  };
  useEffect(() => { loadProfile(); }, []);
  const saveProfile = async ({ name, photo }) => {
    let path = profile.path;
    if (photo && photo.blob) {
      const np = `${ownerId}/profile-${userId}-${Date.now()}.jpg`;
      const { error } = await sb.storage.from(BUCKET).upload(np, photo.blob, { contentType: "image/jpeg" });
      if (error) throw new Error("העלאת התמונה נכשלה: " + error.message);
      if (path) await sb.storage.from(BUCKET).remove([path]);
      path = np;
    } else if (photo && photo.remove) { if (path) await sb.storage.from(BUCKET).remove([path]); path = null; }
    const { error } = await sb.auth.updateUser({ data: { name: name !== undefined ? name : profile.name, avatar_path: path } });
    if (error) throw new Error(error.message);
    await loadProfile();
  };
  const [scrolled, setScrolled] = useState(false);
  const detail = detailId && people.find((p) => p.id === detailId);
  const open = (p) => setDetailId(p ? p.id : null);

  useEffect(() => { const h = () => setScrolled(window.scrollY > 40); window.addEventListener("scroll", h, { passive: true }); return () => window.removeEventListener("scroll", h); }, []);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [tab]);

  const load = async () => {
    let list, g = [], st = null, o = null;
    let res = null, rest = null;
    try {
      [res, ...rest] = await Promise.all([sb.from("birthdays").select("*"), sb.from("bday_gifts").select("*"), sb.from("bday_settings").select("*").maybeSingle(), sb.rpc("bday_owner")]);
    } catch (e) { res = { error: e }; }
    if (res.error) {
      let c = null; try { c = JSON.parse(localStorage.getItem("bd-data") || "null"); } catch {}
      if (!c) { setLoaded(true); if (navigator.onLine) alert("שגיאה בטעינה: " + (res.error.message || "")); return; }
      setOffline(true); list = c.rows.map(fromRow); g = c.gifts || []; st = c.settings || null; o = c.owner || null;
    } else {
      setOffline(false); list = res.data.map(fromRow);
      g = rest[0].data || []; st = rest[1].data; o = rest[2].data;
      try { localStorage.setItem("bd-data", JSON.stringify({ rows: res.data, gifts: g, settings: st, owner: o, at: Date.now() })); } catch {}
    }
    setGifts(g); if (st) setSettings(st); if (o) setOwnerId(o);
    setPeople(list); setLoaded(true);
    let paths = list.map((p) => p.photoPath).filter((x) => x && !photoUrls[x]);
    // 1) תמונות ששמורות כבר על המכשיר – מוצגות מיד, בלי הורדה
    let cache = null;
    try { cache = "caches" in window ? await caches.open("bd-photos-v1") : null; } catch {}
    if (cache && paths.length) {
      const got = {};
      await Promise.all(paths.map(async (p) => { try { const r = await cache.match("/photo/" + encodeURIComponent(p)); if (r) got[p] = URL.createObjectURL(await r.blob()); } catch {} }));
      if (Object.keys(got).length) setPhotoUrls((u) => ({ ...u, ...got }));
      paths = paths.filter((p) => !got[p]);
    }
    // 2) השאר – מהענן, ובמקביל נשמרות על המכשיר לפעם הבאה
    if (paths.length) {
      let signed = null; try { signed = (await sb.storage.from(BUCKET).createSignedUrls(paths, 60 * 60 * 24)).data; } catch {}
      setPhotoUrls((u) => { const n = { ...u }; (signed || []).forEach((s) => { if (s.signedUrl) n[s.path] = s.signedUrl; }); return n; });
      if (cache) (signed || []).forEach(async (sg) => { try { if (!sg.signedUrl) return; const r = await fetch(sg.signedUrl); if (r.ok) await cache.put("/photo/" + encodeURIComponent(sg.path), r); } catch {} });
    }
  };
  useEffect(() => { load().then(() => { if (navigator.onLine) setTimeout(() => prepareOffline(true), 4000); }); }, []);
  useEffect(() => {
    const vis = () => { if (document.visibilityState === "visible" && dayNow() !== dayKey) { setDayKey(dayNow()); if (navigator.onLine) load(); } };
    document.addEventListener("visibilitychange", vis); window.addEventListener("focus", vis);
    return () => { document.removeEventListener("visibilitychange", vis); window.removeEventListener("focus", vis); };
  }, [dayKey]);
  useEffect(() => { const on = () => load(); window.addEventListener("online", on); const off = () => setOffline(true); window.addEventListener("offline", off); return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); }; }, []);
  const needNet = () => { if (offline || !navigator.onLine) { alert("אין חיבור לאינטרנט. במצב הזה אפשר רק לצפות."); return true; } return false; };

  const save = async (person, photo) => {
    if (needNet()) throw new Error("אין חיבור לאינטרנט");
    const prev = people.find((p) => p.id === person.id);
    const oldPath = prev && prev.photoPath;
    let photoPath = person.photoPath || null;
    if (photo && photo.blob) {
      const path = `${ownerId}/${person.id}-${Date.now()}.jpg`;
      const { error } = await sb.storage.from(BUCKET).upload(path, photo.blob, { contentType: "image/jpeg" });
      if (error) throw new Error("העלאת התמונה נכשלה: " + error.message);
      photoPath = path;
    } else if (photo && photo.remove) photoPath = null;
    const { error } = await sb.from("birthdays").upsert(toRow({ ...person, photoPath }));
    if (error) throw new Error("השמירה נכשלה: " + error.message);
    const oldSpouse = prev && prev.spouseId;
    if (oldSpouse && oldSpouse !== person.spouseId) await sb.from("birthdays").update({ spouse_id: null }).eq("id", oldSpouse).eq("spouse_id", person.id);
    if (person.spouseId) {
      const sp = people.find((p) => p.id === person.spouseId);
      if (sp && sp.spouseId && sp.spouseId !== person.id) await sb.from("birthdays").update({ spouse_id: null }).eq("id", sp.spouseId);
      await sb.from("birthdays").update({ spouse_id: person.id, wedding_date: person.weddingDate || null }).eq("id", person.spouseId);
    }
    if (oldPath && oldPath !== photoPath) await sb.storage.from(BUCKET).remove([oldPath]);
    setEditing(undefined); setDetailId(person.id);
    await load();
  };
  const doRemove = async (id, snapshot, reload = true) => {
    const p = snapshot.find((x) => x.id === id);
    const { error } = await sb.from("birthdays").delete().eq("id", id);
    if (error) { alert(error.message); await load(); return; }
    for (const c of snapshot.filter((x) => (x.parentIds || []).includes(id))) await sb.from("birthdays").update({ parent_ids: c.parentIds.filter((x) => x !== id) }).eq("id", c.id);
    if (p && p.photoPath) await sb.storage.from(BUCKET).remove([p.photoPath]);
    if (reload) await load();
  };
  const flushPending = () => { const pd = pending.current; if (pd) { clearTimeout(pd.timer); pending.current = null; setUndo(null); pd.run(false); } };
  const remove = async (id) => {
    if (needNet()) return;
    flushPending();
    const snapshot = people, p = people.find((x) => x.id === id);
    setPeople(people.filter((x) => x.id !== id)); setEditing(undefined); setDetailId(null);
    const run = (reload = true) => doRemove(id, snapshot, reload);
    const timer = setTimeout(() => { pending.current = null; setUndo(null); run(true); }, 7000);
    pending.current = { timer, run };
    setUndo({ name: p ? p.firstName : "", back: () => { clearTimeout(timer); pending.current = null; setUndo(null); setPeople(snapshot); } });
  };
  const importData = async (data) => {
    if (needNet()) throw new Error("אין חיבור לאינטרנט");
    const { error } = await sb.from("birthdays").upsert(data.map((p) => toRow({ ...p, spouseId: null })));
    if (error) throw error;
    for (const p of data.filter((x) => x.spouseId)) await sb.from("birthdays").update({ spouse_id: p.spouseId }).eq("id", p.id);
    await load();
  };
  const giftApi = {
    add: async (g) => { if (needNet()) return; const { data, error } = await sb.from("bday_gifts").insert(g).select().single(); if (error) return alert(error.message); setGifts((l) => [...l, data]); },
    toggle: async (g) => { if (needNet()) return; const { error } = await sb.from("bday_gifts").update({ bought: !g.bought }).eq("id", g.id); if (!error) setGifts((l) => l.map((x) => x.id === g.id ? { ...x, bought: !g.bought } : x)); },
    remove: async (g) => { if (needNet()) return; const { error } = await sb.from("bday_gifts").delete().eq("id", g.id); if (!error) setGifts((l) => l.filter((x) => x.id !== g.id)); },
  };
  const saveSettings = async (patch) => {
    if (needNet()) return;
    const next = { ...settings, ...patch };
    const { error } = await sb.from("bday_settings").upsert({ user_id: ownerId, yearly_budget: next.yearly_budget, notify_hour: next.notify_hour, remind_days: next.remind_days || [30, 7, 1, 0], weekly_summary: next.weekly_summary !== false, date_basis: "hebrew" });
    if (error) return alert(error.message);
    setSettings(next);
  };
  const edit = (p) => { setDetailId(null); setEditing(p || null); };
  DATE_BASIS = "hebrew";
  ICS_PREF = { days: settings.remind_days && settings.remind_days.length ? settings.remind_days : [30, 7, 0], hour: settings.notify_hour ?? 9 };
  const T = TABS.find((t) => t.id === tab);
  const idx = TABS.findIndex((t) => t.id === tab);

  if (!loaded) return <div className="splash"><img src="icon-192.png" alt="" /></div>;
  return (
    <PhotoCtx.Provider value={photoUrls}>
      <header className={`topbar ${scrolled ? "scrolled" : ""}`}>
        <div className="topbar-in"><span className="topbar-title">{T.title}</span>
          <button className="topbar-add" onClick={() => edit(null)} aria-label="הוספה"><Ico n="plus" size={20} stroke={2.6} /></button></div>
      </header>
      {offline && <div className="offline-bar">אין חיבור לאינטרנט · מוצגים הנתונים השמורים במכשיר</div>}
      <main className="page">
        <div className="large-head">
          <div className="lh-text">
            <h1 className="large-title">{T.title}</h1>
            <div className="today-line">{todayLine()}</div>
          </div>
          <div className="head-actions">
            <button className="head-btn glass" onClick={() => edit(null)} aria-label="הוספת בן משפחה"><Ico n="plus" size={22} stroke={2.6} /></button>
            <button className="head-btn head-av" onClick={() => setTab("settings")} aria-label="פרופיל והגדרות"><UserAvatar profile={profile} size={48} /></button>
          </div>
        </div>
        <div key={`${tab}-${dayKey}`} className="fade">
          {tab === "birthdays" && <BirthdaysTab people={people} onOpen={open} />}
          {tab === "calendar" && <CalendarTab people={people} gifts={gifts} settings={settings} onBudget={(v) => saveSettings({ yearly_budget: v })} onOpen={open} />}
          {tab === "tree" && <TreeTab people={people} onOpen={open} />}
          {tab === "settings" && <SettingsTab people={people} settings={settings} email={email} onHour={(h) => saveSettings({ notify_hour: h })} onRemind={(d) => saveSettings({ remind_days: d })} onWeekly={(v) => saveSettings({ weekly_summary: v })} onBasis={(b) => saveSettings({ date_basis: b })} profile={profile} onProfile={saveProfile} onImport={importData} onEdit={edit} onLogout={() => sb.auth.signOut()} />}
        </div>
      </main>

      <nav className="tabbar-wrap">
        <div className="tabbar glass">
          <span className="tab-lens" style={{ "--i": idx }} />
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`tab ${tab === t.id ? "on" : ""}`}>
              <TabIcon n={t.icon} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {undo && <div className="undo-toast"><span>{undo.name ? `${undo.name} נמחק/ה` : "נמחק"}</span><button onClick={undo.back}>ביטול</button></div>}
      {detail && <PersonSheet p={detail} people={people} gifts={gifts} giftApi={giftApi} onClose={() => setDetailId(null)} onEdit={edit} />}
      {editing !== undefined && <EditSheet initial={editing} people={people} onClose={() => setEditing(undefined)} onSave={save} onDelete={remove} />}
    </PhotoCtx.Provider>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<Root />);

