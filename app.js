import { HDate, HebrewCalendar } from "https://esm.sh/@hebcal/core@5.10.1";

const S = window.HABIT_SETTINGS;
const $ = (s, r = document) => r.querySelector(s);
const app = $("#app");
const state = {
  page: "home",
  calendar: "gregorian",
  period: "Month",
  chartView: "raw",
  ordinaryOnly: false,
  rows: [],
  categories: new Map(),
  holidays: new Map(),
  records: new Map(),
  exportDates: new Map(),
  warnings: [],
  dataThrough: null
};

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};

function addDays(date, n) {
  const d = typeof date === "string" ? new Date(date + "T00:00:00Z") : new Date(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function daysSince(a, b) {
  return Math.round((Date.parse(b+"T00:00:00Z") - Date.parse(a+"T00:00:00Z")) / 86400000);
}
function enumDates(start, end) {
  const out = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}
function parseCode(name) {
  if (!name) return null;
  const matches = name.match(/[A-Z]\d{3}(?!\d)/g);
  if (!matches) return null;
  const code = matches[0];
  if (matches.length > 1) state.warnings.push(`${name}: two codes; using ${code}`);
  return code;
}
function validIsoDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value+"T00:00:00Z")); }

function csvText(text) {
  text = text.replace(/^\uFEFF/, "");
  const parsed = Papa.parse(text, { header: true, skipEmptyLines: true, transformHeader: h => h.trim() });
  if (parsed.errors.length) parsed.errors.forEach(e => state.warnings.push(`CSV line ${e.row+2}: ${e.message}`));
  return parsed.data;
}

async function fetchText(path, optional = false) {
  const r = await fetch(path);
  if (!r.ok) {
    if (!optional) throw new Error(`Missing ${path}`);
    return null;
  }
  return r.text();
}

async function load() {
  try {
    const indexText = await fetchText("data/index.json", true);
    let exports = indexText ? JSON.parse(indexText) : [];
    if (!Array.isArray(exports)) exports = [];

    for (const file of exports) {
      const match = file.match(/(\d{4}-\d{2}-\d{2})\.csv$/);
      if (!match) { state.warnings.push(`Export ${file}: file name has no export date`); continue; }
      const exportDate = match[1];
      const text = await fetchText(`data/exports/${encodeURIComponent(file)}`, true);
      if (!text) { state.warnings.push(`Export ${file}: file could not be read`); continue; }
      for (const row of csvText(text)) {
        const code = parseCode(row["Habit Name"]);
        if (!code) { state.warnings.push(`Export ${file}: habit name has no valid code: ${row["Habit Name"] || "(blank)"}`); continue; }
        if (!validIsoDate(row.Date)) { state.warnings.push(`Export ${file}: invalid Date for ${code}`); continue; }
        const existing = state.exportDates.get(`${code}|${row.Date}`);
        if (existing && existing.exportDate > exportDate) continue;
        state.exportDates.set(`${code}|${row.Date}`, { exportDate });
        state.records.set(`${code}|${row.Date}`, {
          completed: String(row.Completed || "").toUpperCase() === "TRUE",
          count: row.Count !== "" && Number.isFinite(Number(row.Count)) ? Number(row.Count) : null
        });
      }
    }
    if (state.exportDates.size) {
      const dates = [...state.exportDates.values()].map(v => v.exportDate);
      const latest = dates.sort().at(-1);
      state.dataThrough = addDays(latest, -1);
    }

    const paramsText = await fetchText("data/habit_parameters.csv", true);
    if (!paramsText) state.warnings.push("habit_parameters.csv: missing parameters file");
    else {
      for (const [i, row] of csvText(paramsText).entries()) {
        const line = i + 2;
        const code = String(row.code || "").trim();
        if (!/^[A-Z]\d{3}$/.test(code)) { state.warnings.push(`habit_parameters.csv line ${line}: invalid code`); continue; }
        if (!validIsoDate(row.start_date)) { state.warnings.push(`habit_parameters.csv line ${line}: invalid start_date for ${code}`); continue; }
        if (row.end_date && !validIsoDate(row.end_date)) { state.warnings.push(`habit_parameters.csv line ${line}: invalid end_date for ${code}`); continue; }
        if (!/^[1234567]+$/.test(row.days || "")) { state.warnings.push(`habit_parameters.csv line ${line}: invalid days for ${code}`); continue; }
        if (!["yes","no"].includes(String(row.yom_tov||"").toLowerCase()) ||
            !["yes","no"].includes(String(row.chol_hamoed||"").toLowerCase()) ||
            !["0","-1"].includes(String(row.log_offset))) {
          state.warnings.push(`habit_parameters.csv line ${line}: invalid yes/no or log_offset for ${code}`); continue;
        }
        const normalized = {
          code, name: row.name || code, category: row.category ? String(row.category).trim() : "",
          type: row.type, days: row.days,
          yom_tov: String(row.yom_tov).toLowerCase(), chol_hamoed: String(row.chol_hamoed).toLowerCase(),
          log_offset: Number(row.log_offset), start_date: row.start_date, end_date: row.end_date || "",
          ready_score: row.ready_score ? Number(row.ready_score) : 90
        };
        state.rows.push(normalized);
      }
    }

    const catText = await fetchText("data/categories.csv", true);
    if (catText) {
      for (const row of csvText(catText)) if (row.category) state.categories.set(String(row.category).trim(), row.name);
    } else state.warnings.push("categories.csv: missing; all habits will be uncategorized");

    let holidayText = await fetchText("data/holidays.csv", true);
    if (!holidayText) holidayText = await fetchText("data/holdays.csv", true);
    if (!holidayText) state.warnings.push("holidays.csv: missing; holidays were not included");
    else {
      for (const [i,row] of csvText(holidayText).entries()) {
        const raw = row["Start Date"];
        if (!raw) continue;
        const parts = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (!parts) { state.warnings.push(`holidays.csv line ${i+2}: invalid date ${raw}`); continue; }
        const date = `${parts[3]}-${parts[1].padStart(2,"0")}-${parts[2].padStart(2,"0")}`;
        const type = String(row.Type ?? "").trim();
        const existing = state.holidays.get(date) || [];
        if (["0","1","2",""].includes(type)) existing.push(type);
        else state.warnings.push(`holidays.csv line ${i+2}: invalid type ${type}`);
        state.holidays.set(date, existing);
      }
    }

    for (const code of new Set(state.rows.map(r => r.code))) {
      if (![...state.records.keys()].some(k => k.startsWith(code+"|"))) {
        state.warnings.push(`Code ${code}: no export records (No data)`);
      } else if (!state.rows.some(r => r.code === code)) {
        state.warnings.push(`Code ${code}: export code has no parameters row`);
      }
    }
  } catch (e) {
    state.warnings.push(e.message);
  }
  renderWarnings();
  render();
}

function rowFor(code, date) {
  return state.rows.find(r => r.code === code && r.start_date <= date && (!r.end_date || date <= r.end_date));
}
function numberOf(code) { return code.slice(1); }
function countingCode(number, date) {
  return state.rows.map(r => r.code).filter(code => numberOf(code) === number && rowFor(code, date)).sort()[0] || null;
}
function dayType(date) {
  const types = state.holidays.get(date) || [];
  if (types.includes("2")) return "excused";
  if (types.includes("1")) return "yomTov";
  if (types.includes("0")) return "cholHamoed";
  return "ordinary";
}
function shabbat(date) { return new Date(date+"T00:00:00Z").getUTCDay() === 6; }
function isRequired(code, date) {
  const row = rowFor(code, date);
  if (!row || !state.dataThrough || date > state.dataThrough) return false;
  const weekday = new Date(date+"T00:00:00Z").getUTCDay()+1;
  if (!row.days.includes(String(weekday))) return false;
  const type = dayType(date);
  if (type === "excused") return false;
  if (type === "yomTov") return row.yom_tov === "yes";
  if (type === "cholHamoed") return row.chol_hamoed === "yes";
  return true;
}
function isDone(code, date) {
  const row = rowFor(code, date);
  if (!row) return false;
  const loggedDate = addDays(date, -row.log_offset);
  return state.records.get(`${code}|${loggedDate}`)?.completed === true;
}
function score(pairs) {
  const required = pairs.filter(p => isRequired(p.code,p.date));
  if (!required.length) return null;
  return 100 * required.filter(p => isDone(p.code,p.date)).length / required.length;
}
function habitDays(number, dates) {
  return dates.map(date => ({ code: countingCode(number,date), date })).filter(p => p.code);
}
function nameForNumber(number) {
  const code = countingCode(number,state.dataThrough) || state.rows.filter(r => numberOf(r.code)===number).sort((a,b)=>b.start_date.localeCompare(a.start_date))[0]?.code;
  const row = code && rowFor(code,state.dataThrough);
  return row?.name || state.rows.find(r=>r.code===code)?.name || number;
}
function uniqueNumbers(checkOnly = true) {
  return [...new Set(state.rows.filter(r => !checkOnly || r.type !== "hours").map(r=>numberOf(r.code)))];
}

function getStatus(number) {
  const rows = state.rows.filter(r=>numberOf(r.code)===number);
  if (!state.dataThrough) return "steady";
  if (rows.every(r=>r.start_date>state.dataThrough)) return "new";
  const code = countingCode(number,state.dataThrough);
  if (!code) return "retired";
  const last10 = [];
  for (let d=state.dataThrough, n=0; d>=rows.map(r=>r.start_date).sort()[0] && n<10; d=addDays(d,-1)) {
    const c=countingCode(number,d);
    if (c && isRequired(c,d)) { last10.push({code:c,date:d}); n++; }
  }
  if (last10.length===10 && last10.every(p=>!isDone(p.code,p.date))) return "dead";
  const recent=habitDays(number,daysEnding(state.dataThrough,30));
  const earlier=habitDays(number,daysEnding(addDays(state.dataThrough,-30),30));
  const enough=d=>d.filter(p=>isRequired(p.code,p.date)).length>=S.minimumRequiredDays;
  const now=score(recent);
  const before=enough(earlier)?score(earlier):null;
  const row=rowFor(code,state.dataThrough);
  const start=row?.start_date;
  const age=start?daysSince(start,state.dataThrough)+1:0;
  const hasTrial=rows.some(r=>r.code!==code&&rowFor(r.code,state.dataThrough));
  if (!hasTrial && age>=S.trialDays && now!==null && now>=((row?.ready_score)||90)) return "ready";
  if (enough(recent)&&(now<S.attentionThreshold||(before!==null&&before-now>=S.attentionDrop))) {
    return before!==null&&before-now>=S.attentionDrop && now>=S.attentionThreshold ? `Down ${Math.round(before-now)} points` : "Below 70%";
  }
  return "steady";
}

function periodDates(period, end=today()) {
  const map = { Week:7, "14 days":14, Month:31, Quarter:93, Semester:183, Year:365 };
  if (period==="YTD") {
    if (state.calendar==="gregorian") {
      const y=new Date(end+"T00:00:00Z").getUTCFullYear();
      return enumDates(`${y}-01-01`, end);
    }
    const hd=new HDate(new Date(end+"T00:00:00Z"));
    const start=new HDate(hd.getFullYear(), hd.getMonth(), 1).greg().toISOString().slice(0,10);
    return enumDates(start,end);
  }
  if (period==="Month") return enumDaysCalendar(end,1);
  if (period==="14 days") return enumDates(addDays(end,-13),end);
  if (period==="Week") return enumDates(addDays(end,-6),end);
  if (period==="Quarter") return enumDaysCalendar(end,3);
  if (period==="Semester") return enumDaysCalendar(end,6);
  if (period==="Year") return enumDaysCalendar(end,12);
  return enumDates(addDays(end,map[period]-1),end);
}
function enumDaysCalendar(end, months) {
  if (state.calendar==="gregorian") {
    const d=new Date(end+"T00:00:00Z");
    d.setUTCMonth(d.getUTCMonth()-months);
    d.setUTCDate(d.getUTCDate()+1);
    return enumDates(d.toISOString().slice(0,10),end);
  }
  const hd=new HDate(new Date(end+"T00:00:00Z"));
  let gy=hd.getFullYear(), gm=hd.getMonth();
  for(let i=0;i<months;i++) {
    gm--;
    if(gm<1){gy--; gm=HDate.monthsInYear(gy);}
  }
  const start=new HDate(gy,gm,hd.getDate()).greg();
  const iso=start.toISOString().slice(0,10);
  return enumDates(iso,end);
}
function daysEnding(end,n) {
  return enumDates(addDays(end,-n+1),end);
}

function overallDates(dates) {
  return uniqueNumbers(true).flatMap(number => habitDays(number,dates).filter(p=>isRequired(p.code,p.date)).map(p=>({code:p.code,date:p.date})));
}
function overallScore(dates) { return score(overallDates(dates)); }

function renderWarnings() {
  const panel=$("#warningPanel");
  if (!state.warnings.length) { panel.hidden=true; return; }
  panel.hidden=false;
  panel.innerHTML=`<button aria-label="Close warnings">×</button><strong>Data warnings</strong><br>`+state.warnings.map(w=>`• ${escapeHtml(w)}`).join("<br>");
  panel.querySelector("button").onclick=()=>panel.hidden=true;
}
function escapeHtml(v) { return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c])); }

function renderNav() {
  document.querySelectorAll("[data-page]").forEach(b=>{
    b.classList.toggle("active",b.dataset.page===state.page);
  });
  $("#calendarToggle").textContent=state.calendar==="gregorian"?"Gregorian":"Jewish";
  $("#dataThrough").textContent=state.dataThrough?`Data through ${state.dataThrough}`:"No data";
}

function pageHeading(title, subtitle="", controls="") {
  return `<div class="page-heading"><div><h1>${title}</h1>${subtitle?`<p>${subtitle}</p>`:""}</div>${controls}</div>`;
}
function periodControls() {
  return `<div class="period-controls"><button data-period-arrow="-1" aria-label="Previous period">‹</button><select id="periodSelect">${["Week","14 days","Month","Quarter","Semester","Year","YTD"].map(p=>`<option ${p===state.period?"selected":""}>${p}</option>`).join("")}</select><button data-period-arrow="1" aria-label="Next period">›</button></div>`;
}

function bell(number) {
  const status=getStatus(number);
  let cls="blue", label="Steady";
  if(status==="ready"){cls="green";label="Ready";}
  else if(status==="attention"||status==="Below 70%"||status.startsWith("Down")){cls="amber";label=status==="steady"?"Attention":status;}
  else if(status==="dead"){cls="amber";label="Dead";}
  else if(status==="retired"){cls="muted";label="Retired";}
  else if(status==="new"){cls="blue";label="New";}
  return `<span class="bell ${cls}"><span class="bell-dot ${cls}-bg"></span>${label}</span>`;
}

function render() {
  renderNav();
  if (!state.rows.length || !state.dataThrough) {
    app.innerHTML=pageHeading("No data yet")+`<div class="empty card"><h2>No data yet</h2><p>Add parameters and export files, then rebuild the data index.</p></div>`;
    return;
  }
  if (state.page==="home") renderHome();
  if (state.page==="habits") renderHabits();
  if (state.page==="compare") renderCompare();
  if (state.page==="patterns") renderPatterns();
  if (state.page==="sleep") renderSleep();
  bindGlobal();
}

function bindGlobal() {
  document.querySelectorAll("[data-period-arrow]").forEach(b=>b.onclick=()=>{ shiftPeriod(Number(b.dataset.periodArrow)); });
  const ps=$("#periodSelect"); if(ps) ps.onchange=e=>{state.period=e.target.value;render();};
}
function shiftPeriod(dir) {
  const end=today();
  state.periodEnd=addDays(state.periodEnd||end,dir*({Week:7,"14 days":14,Month:30,Quarter:90,Semester:180,Year:365,YTD:30}[state.period]||30));
  render();
}

function renderHome() {
  const end=new Date(state.dataThrough+"T00:00:00Z");
  let dates;
  if(state.calendar==="gregorian"){
    const d=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth(),1));
    d.setUTCMonth(d.getUTCMonth()-1);
    const last=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth(),0)).toISOString().slice(0,10);
    const start=addDays(last,-27);
    dates=enumDates(start,last);
  } else {
    const hd=new HDate(end);
    const y=hd.getFullYear(), m=hd.getMonth();
    const first=new HDate(y,m,1).greg();
    const prev=new HDate(y,m-1,30).greg();
    const last=new Date(first); last.setUTCDate(last.getUTCDate()-1);
    dates=enumDates(addDays(last.toISOString().slice(0,10),-27),last.toISOString().slice(0,10));
  }
  const overall=overallScore(dates);
  const cats=[...new Set(state.rows.filter(r=>r.category).map(r=>r.category))];
  app.innerHTML=pageHeading("Home","Your recent month")+
    `<div class="grid grid-2"><section class="card card-pad"><h2>Overall</h2><div class="score-block"><span class="score-large">${overall==null?"—":Math.round(overall)}<small>%</small></span></div><div class="chart-wrap chart-small"><canvas id="homeChart"></canvas></div></section>
    <section class="card card-pad"><h2>Needs attention</h2><div class="compact-list">${numbersWithStatus("attention").map(n=>`<button data-habit="${n}">${nameForNumber(n)}<span>${bell(n)}</span></button>`).join("")||'<p class="muted">None</p>'}</div></section></div>
    <div class="list-section"><h2>Categories</h2><div class="grid grid-3">${cats.map(c=>categoryCard(c,dates)).join("")}</div></div>
    ${statusLists()}`;
  chartDaily("homeChart",dates);
  bindHabitButtons();
}
function categoryPairs(category,dates) {
  return state.rows.filter(r=>r.category===category&&r.type!=="hours").flatMap(r=>dates.map(date=>({code:r.code,date}))).filter(p=>countingCode(numberOf(p.code),p.date)===p.code);
}
function categoryCard(category,dates) {
  const scoreVal=score(categoryPairs(category,dates));
  return `<button class="card category-card" data-category="${category}" style="border:1px solid var(--line);text-align:left"><h3>${escapeHtml(state.categories.get(category)||`Category ${category}`)}</h3><span class="score-large">${scoreVal==null?"—":Math.round(scoreVal)}<small>%</small></span></button>`;
}
function numbersWithStatus(label) {
  return uniqueNumbers().filter(n=>{const s=getStatus(n);return label==="attention"?(s==="attention"||s==="Below 70%"||s.startsWith("Down")):s===label});
}
function statusLists() {
  const ready=numbersWithStatus("ready"), trials=uniqueNumbers().filter(n=>state.rows.filter(r=>numberOf(r.code)==n&&rowFor(r.code,state.dataThrough)).length>1);
  return `<div class="grid grid-2"><section class="list-section card card-pad"><h2>Ready</h2><div class="compact-list">${ready.map(n=>`<button data-habit="${n}">${nameForNumber(n)}<span>${bell(n)}</span></button>`).join("")||'<p class="muted">None</p>'}</div></section>
  <section class="list-section card card-pad"><h2>Trials</h2><div class="compact-list">${trials.map(n=>`<button data-habit="${n}">${nameForNumber(n)}<span>Trial</span></button>`).join("")||'<p class="muted">None</p>'}</div></section></div>`;
}

function renderHabits() {
  const end=state.periodEnd||state.dataThrough||today();
  const dates=periodDates(state.period,end);
  const grouped=new Map();
  uniqueNumbers().forEach(n=>{
    const row=state.rows.find(r=>numberOf(r.code)==n&&r.category);
    const cat=row?.category||"";
    if(!grouped.has(cat)) grouped.set(cat,[]);
    grouped.get(cat).push(n);
  });
  app.innerHTML=pageHeading("Habits","",periodControls())+
    `<div class="habits-layout"><div>${[...grouped.entries()].filter(([c])=>c).map(([c,nums])=>`<section class="list-section"><h2>${escapeHtml(state.categories.get(c)||`Category ${c}`)}</h2><div class="grid grid-3">${nums.map(n=>habitCard(n,dates)).join("")}</div></section>`).join("")}
    ${grouped.has("")?`<section class="list-section"><h2>Other habits</h2><div class="grid grid-3">${grouped.get("").map(n=>habitCard(n,dates)).join("")}</div></section>`:""}</div>
    <aside class="aside card card-pad"><h2>Dead</h2>${deadSection()}</aside></div>`;
  bindHabitButtons();
}
function habitCard(n,dates) {
  const code=countingCode(n,state.dataThrough||today());
  const val=code?score(habitDays(n,dates)):null;
  const row=code&&rowFor(code,state.dataThrough||today());
  return `<button class="habit-card" data-habit="${n}"><div class="top"><span class="level">${code?code[0]:""}</span>${bell(n)}</div><h3>${escapeHtml(row?.name||nameForNumber(n))}</h3><div class="score-large">${val==null?"—":Math.round(val)}<small>%</small></div></button>`;
}
function deadSection() {
  const dead=uniqueNumbers().filter(n=>["dead","retired"].includes(getStatus(n)));
  return dead.map(n=>`<button class="habit-card" data-habit="${n}"><span>${nameForNumber(n)}</span><span class="muted" style="float:right">${getStatus(n)==="retired"?"Retired":"Dead"}</span></button>`).join("")||'<p class="muted">None</p>';
}

function bindHabitButtons() {
  document.querySelectorAll("[data-habit]").forEach(b=>b.onclick=()=>renderHabitPage(b.dataset.habit));
  document.querySelectorAll("[data-category]").forEach(b=>b.onclick=()=>renderCategoryPage(b.dataset.category));
}

function renderHabitPage(n) {
  const end=state.periodEnd||state.dataThrough||today();
  const dates=periodDates(state.period,end);
  const code=countingCode(n,end);
  const name=nameForNumber(n);
  app.innerHTML=pageHeading(name,code?`Level ${code[0]} · ${bell(n)}`:"",periodControls())+
    `<section class="card card-pad"><div class="chart-wrap"><canvas id="habitChart"></canvas></div></section><section class="list-section"><h2>Levels</h2><div class="ladder">${ladder(n)}</div></section>`;
  chartHabit("habitChart",n,dates);
  bindGlobal();
  $("#periodSelect").onchange=e=>{state.period=e.target.value;renderHabitPage(n)};
}
function ladder(n) {
  return [...new Set(state.rows.filter(r=>numberOf(r.code)==n).map(r=>r.code))].sort().map(code=>{
    const rs=state.rows.filter(r=>r.code===code).sort((a,b)=>a.start_date.localeCompare(b.start_date));
    const active=rs.some(r=>rowFor(r.code,state.dataThrough));
    const stopped=rs.every(r=>r.end_date);
    const cls=active?(state.rows.filter(r=>numberOf(r.code)==n&&r.code!==countingCode(n,state.dataThrough)&&rowFor(r.code,state.dataThrough)).length?"trial": "counting"):stopped?"stopped":"";
    const r=rs.at(-1);
    return `<button class="step ${cls}" data-code="${code}"><strong>${code[0]}</strong><br><span class="muted">${r.name}</span></button>`;
  }).join("");
}

function renderCategoryPage(cat) {
  const end=state.periodEnd||state.dataThrough||today();
  let dates=periodDates(state.period,end);
  if(dates.length>92) {
    const weeks=[];
    for(let i=dates[0];i<=dates.at(-1);i=addDays(i,7)){
      const w=enumDates(i,Math.min(addDays(i,6),dates.at(-1)));
      if(w.length) weeks.push(w);
    }
    dates=weeks.map(w=>w[0]);
  }
  const nums=uniqueNumbers().filter(n=>state.rows.some(r=>numberOf(r.code)==n&&r.category===cat));
  app.innerHTML=pageHeading(state.categories.get(cat)||`Category ${cat}`,"",periodControls())+
    `<section class="card card-pad"><div class="chart-wrap chart-small"><canvas id="categoryChart"></canvas></div></section>
    <section class="list-section card card-pad table-wrap"><table><thead><tr><th>Habit</th>${dates.map(d=>`<th>${d.slice(5)}</th>`).join("")}</tr></thead><tbody>${nums.map(n=>`<tr><td>${escapeHtml(nameForNumber(n))}</td>${dates.map(d=>daySquare(n,d)).join("")}</tr>`).join("")}</tbody></table></section>`;
  chartCategory("categoryChart",cat,periodDates(state.period,end));
  bindGlobal();
}
function daySquare(n,d) {
  const code=countingCode(n,d);
  if(!code||!isRequired(code,d)) return `<td style="background:#eee;color:transparent">·</td>`;
  return `<td style="text-align:center;color:${isDone(code,d)?'var(--green)':'var(--amber)'}">${isDone(code,d)?"●":"○"}</td>`;
}

function renderCompare() {
  const later=state.periodEnd||state.dataThrough||today();
  const earlier=addDays(later,-30);
  const laterDates=periodDates(state.period,later);
  const earlierDates=periodDates(state.period,earlier);
  const change=overallScore(laterDates)-overallScore(earlierDates);
  app.innerHTML=pageHeading("Compare","")+`<section class="card card-pad">
    <div class="period-controls" style="justify-content:flex-end"><label>Period <select id="comparePeriod">${["Week","14 days","Month","Quarter","Semester","Year","YTD"].map(p=>`<option ${p===state.period?"selected":""}>${p}</option>`).join("")}</select></label><button id="compareEarlier">‹</button><span>Earlier</span><button id="compareLater">›</button></div>
    <div class="grid grid-3"><div><div class="muted">Earlier</div><div class="score-large">${Math.round(overallScore(earlierDates)||0)}%</div></div><div><div class="muted">Later</div><div class="score-large">${Math.round(overallScore(laterDates)||0)}%</div></div><div><div class="muted">Change</div><div class="score-large">${change>0?"+" : ""}${Math.round(change)}</div></div></div>
    <div class="chart-wrap"><canvas id="compareChart"></canvas></div></section>`;
  $("#comparePeriod").onchange=e=>{state.period=e.target.value;render();};
  $("#compareEarlier").onclick=()=>{state.periodEnd=addDays(state.periodEnd||later,-30);render();};
  $("#compareLater").onclick=()=>{state.periodEnd=addDays(state.periodEnd||later,30);render();};
  chartCompare("compareChart",earlierDates,laterDates);
}

function renderPatterns() {
  if(!state.dataThrough) {app.innerHTML=pageHeading("Patterns")+`<div class="empty card">No data</div>`;return;}
  const first=[...new Set([...state.records.keys()].map(k=>k.split("|")[1]))].sort()[0];
  const weeks=Math.max(0,Math.floor(daysSince(first,state.dataThrough)/7));
  app.innerHTML=pageHeading("Patterns","")+`<div class="pattern-text">These habits tend to move together. This does not prove that one causes the other.</div>`+
    (weeks<S.patternsWeeks?`<div class="empty card"><h2>Not enough data yet</h2><p>Patterns need ${S.patternsWeeks} weeks and you have ${weeks}.</p></div>`:patternsContent());
}
function patternsContent() {
  const chains=chainResults();
  return `<section class="list-section card card-pad"><h2>Chains</h2>${chains.length?chains.map(c=>`<p>${escapeHtml(c)}</p>`).join(""):'<p class="muted">No strong chains found.</p>'}</section>`;
}
function chainResults() {
  const nums=uniqueNumbers(), results=[];
  for(const xn of nums) for(const yn of nums) if(xn!==yn) {
    const done=[], missed=[];
    for(const date of enumDates(state.rows.find(r=>numberOf(r.code)==xn)?.start_date||state.dataThrough,state.dataThrough)) {
      const xc=countingCode(xn,date), yc=countingCode(yn,addDays(date,1));
      if(!xc||!yc||!isRequired(xc,date)||!isRequired(yc,addDays(date,1))) continue;
      (isDone(xc,date)?done:missed).push(isDone(yc,addDays(date,1)));
    }
    if(done.length>=S.chainMinimumGroup&&missed.length>=S.chainMinimumGroup){
      const ds=100*done.filter(Boolean).length/done.length, ms=100*missed.filter(Boolean).length/missed.length;
      if(Math.abs(ds-ms)>=S.chainDifference) results.push({d:Math.abs(ds-ms),text:`${nameForNumber(yn)} the next day: ${Math.round(ds)}% after ${nameForNumber(xn)} was done, ${Math.round(ms)}% after it was missed.`});
    }
  }
  return results.sort((a,b)=>b.d-a.d).slice(0,S.chainResults).map(r=>r.text);
}

function renderSleep() {
  const row=state.rows.find(r=>r.type==="hours");
  if(!row){app.innerHTML=pageHeading("Sleep")+`<div class="empty card"><h2>No sleep data</h2></div>`;return;}
  const end=state.periodEnd||state.dataThrough||today();
  const dates=periodDates(state.period,end);
  const nights=dates.map(date=>{const logged=addDays(date,row.log_offset*-1);const rec=state.records.get(`${row.code}|${logged}`);return {date,hours:rec?.count};}).filter(n=>n.hours>0);
  const avg=nights.length?nights.reduce((a,n)=>a+n.hours,0)/nights.length:null;
  const variation=avg&&nights.length? nights.reduce((a,n)=>a+Math.abs(n.hours-avg),0)/nights.length:null;
  app.innerHTML=pageHeading("Sleep","",periodControls())+
    `<div class="grid grid-3"><div class="card sleep-metric"><strong>${avg?avg.toFixed(1):"—"}</strong>Average hours</div><div class="card sleep-metric"><strong>${nights.length}</strong>Nights recorded</div><div class="card sleep-metric"><strong>${nights.filter(n=>n.hours>=S.sleepTarget).length}</strong>Nights of ${S.sleepTarget} hours or more</div></div>
    ${variation!==null?`<p class="muted" style="text-align:center">Usually within ${variation.toFixed(1)} hours of average</p>`:""}
    <section class="card card-pad" style="margin-top:16px"><div class="chart-wrap"><canvas id="sleepHours"></canvas></div></section>
    <section class="card card-pad" style="margin-top:16px"><div class="chart-wrap chart-small"><canvas id="sleepScores"></canvas></div></section>`;
  chartSleep("sleepHours",dates,row);
  chartSleepScores("sleepScores",dates);
  bindGlobal();
}

function chartBase(canvasId,datasets,labels,extra={}) {
  const canvas=$(canvasId); if(!canvas)return;
  if(canvas._chart)canvas._chart.destroy();
  canvas._chart=new Chart(canvas,{type:"line",data:{labels,datasets},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:datasets.length>1},tooltip:{mode:"index",intersect:false}},scales:{y:{beginAtZero:true,max:extra.max??100,grid:{color:"#eee9df"}},x:{grid:{display:false}}},...extra.options}});
}
function chartDaily(id,dates) {
  chartBase("#"+id,[{data:dates.map(d=>overallScore([d])),borderColor:S.color.sky,backgroundColor:"rgba(59,110,168,.12)",fill:true,tension:.35,pointRadius:0}],dates,{max:100});
}
function chartHabit(id,n,dates) {
  const vals=dates.map(d=>{const c=countingCode(n,d);return c?isRequired(c,d)?(isDone(c,d)?100:0):null:null});
  chartBase("#"+id,[{label:nameForNumber(n),data:vals,borderColor:S.color.sky,backgroundColor:"rgba(59,110,168,.12)",fill:true,tension:.35,pointRadius:0}],dates,{max:100});
}
function chartCategory(id,cat,dates) {
  const nums=uniqueNumbers().filter(n=>state.rows.some(r=>numberOf(r.code)==n&&r.category===cat));
  const vals=dates.map(d=>score(nums.flatMap(n=>{const c=countingCode(n,d);return c?[{code:c,date:d}]:[]})));
  chartBase("#"+id,[{label:state.categories.get(cat)||cat,data:vals,borderColor:S.color.sky,fill:false,tension:.35,pointRadius:0}],dates,{max:100});
}
function chartCompare(id,earlier,later) {
  const len=Math.max(earlier.length,later.length);
  const labels=Array.from({length:len},(_,i)=>i+1);
  chartBase("#"+id,[{label:"Earlier",data:earlier.map(d=>overallScore([d])),borderColor:S.color.muted,tension:.35,pointRadius:0},{label:"Later",data:later.map(d=>overallScore([d])),borderColor:S.color.sky,tension:.35,pointRadius:0}],labels,{max:100});
}
function chartSleep(id,dates,row) {
  const vals=dates.map(date=>{const logged=addDays(date,row.log_offset*-1);return state.records.get(`${row.code}|${logged}`)?.count||null});
  chartBase("#"+id,[{label:"Hours",data:vals,borderColor:S.color.sky,backgroundColor:"rgba(59,110,168,.12)",fill:false,pointRadius:2},{label:`${S.sleepTarget} hour target`,data:vals.map(()=>S.sleepTarget),borderColor:S.color.gold,borderDash:[6,6],pointRadius:0}],dates,{max:12});
}
function chartSleepScores(id,dates) {
  const vals=dates.map(d=>overallScore([d]));
  chartBase("#"+id,[{label:"Habit score",data:vals,borderColor:S.color.sky,tension:.35,pointRadius:0}],dates,{max:100});
}

document.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{state.page=b.dataset.page;render();});
$("#calendarToggle").onclick=()=>{state.calendar=state.calendar==="gregorian"?"jewish":"gregorian";render();};
window.addEventListener("hashchange",()=>{});

load();
