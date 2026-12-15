    const state={csv:'',rows:[],params:{habitSchedules:[],excludedHabits:[],categories:[]},reflections:[],charts:[],period:7,view:'all',archive:'active'};
    const css=name=>getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
    function message(text){document.getElementById('messages').innerHTML=`<div class="card msg message-row">${esc(text)}</div>`}
    function parseCSV(text){
      const rows=[];let row=[],field='',quoted=false;text=text.replace(/^\uFEFF/,'').replace(/\r/g,'');
      for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='\"'&&text[i+1]==='\"'){field+='\"';i++}else if(ch==='\"')quoted=false;else field+=ch}else if(ch==='\"')quoted=true;else if(ch===','){row.push(field);field=''}else if(ch==='\n'){row.push(field);rows.push(row);row=[];field=''}else field+=ch}
      if(field||row.length){row.push(field);rows.push(row)}if(!rows.length)throw new Error('CSV is empty');
      const header=rows.shift().map(v=>v.trim().toLowerCase());const ix=n=>header.findIndex(v=>v===n);
      const ni=ix('habit name'),di=ix('date'),ci=ix('completed');if(ni<0||di<0||ci<0)throw new Error('Required columns: Habit Name, Date, Completed');
      return rows.filter(r=>r.length>=header.length).map(r=>({name:(r[ni]||'').trim(),date:(r[di]||'').trim(),done:(r[ci]||'').trim().toLowerCase()==='true'})).filter(r=>r.name&&/^\d{4}-\d{2}-\d{2}$/.test(r.date));
    }
    const weekdayNames=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    function scheduledOn(habit,date){
      const schedule=state.params.habitSchedules.find(s=>s.habit===habit);
      if(!schedule||!Array.isArray(schedule.days)||!schedule.days.length)return true;
      const day=weekdayNames[new Date(date+'T00:00:00Z').getUTCDay()];
      return schedule.days.includes(day);
    }
    function isExcluded(habit){return state.params.excludedHabits.includes(habit)}
    function addDays(date,days){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
    function weekStart(date){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10)}
    function buildHabits(rows){
      const map=new Map();rows.forEach(r=>{if(!map.has(r.name))map.set(r.name,{name:r.name,days:new Map()});map.get(r.name).days.set(r.date,r.done)});
      return [...map.values()].map(habit=>{
        const dates=[...habit.days.keys()].sort();let considered=dates.filter(d=>scheduledOn(habit.name,d));const done=considered.filter(d=>habit.days.get(d)).length;
        let current=0;for(let i=considered.length-1;i>=0&&habit.days.get(considered[i]);i--)current++;
        let best=0,run=0;considered.forEach(d=>{run=habit.days.get(d)?run+1:0;best=Math.max(best,run)});
        let streak=0;for(let i=considered.length-1;i>=0;i--)if(habit.days.get(considered[i]))streak++;else break;
        return {...habit,dates,considered,total:considered.length,done,best,current,streak,rate:considered.length?done/considered.length:0};
      }).filter(h=>h.total>0&&!isExcluded(h.name));
    }
    function periodRange(latest,days){const end=new Date(latest+'T00:00:00Z');const start=new Date(end);start.setUTCDate(start.getUTCDate()-(days-1));return[start.toISOString().slice(0,10),latest]}
    function destroyCharts(){state.charts.forEach(c=>c.destroy());state.charts=[]}
    function render(csv){
      destroyCharts();state.rows=parseCSV(csv);if(!state.rows.length)throw new Error('No habit rows found');
      const latest=state.rows.reduce((m,r)=>r.date>m?r.date:m,'0');const [start,end]=periodRange(latest,state.period);
      let habits=buildHabits(state.rows).map(h=>{
        const considered=h.considered.filter(d=>d>=start&&d<=end);const done=considered.filter(d=>h.days.get(d)).length;
        let current=0;for(let i=considered.length-1;i>=0&&h.days.get(considered[i]);i--)current++;
        let best=0,run=0;considered.forEach(d=>{run=h.days.get(d)?run+1:0;best=Math.max(best,run)});
        return {...h,considered,total:considered.length,done,current,best,rate:considered.length?done/considered.length:0};
      }).filter(h=>h.total>0);
      if(!habits.length)throw new Error('No planned check-ins in this period');
      document.getElementById('sub').textContent=`Data through ${latest} · ${habits.length} habits · ${start} to ${end}`;
      updateHabitOptions(habits);
      const categories=customCategories(habits);
      document.getElementById('app').innerHTML='';
      if(state.view==='all'){
        renderCategory(habits,'All habits','--accent','all');
        categories.forEach((category,index)=>renderCategory(habits.filter(h=>category.habits.includes(h.name)),category.name,category.color||'--accent2','cat'+index));
      }else{
        const habit=habits.find(h=>h.name===state.view);if(habit)renderCategory([habit],displayName(habit.name),'--accent','habit');
      }
    }
    function displayName(name){return name.startsWith('!')?name.slice(1).trim():name}
    function customCategories(habits){
      const categories=[];
      if(habits.some(h=>h.name.startsWith('!')))categories.push({name:'!',color:'--accent2',habits:habits.filter(h=>h.name.startsWith('!')).map(h=>h.name)});
      state.params.categories.forEach((category,index)=>{if(category&&category.name&&Array.isArray(category.habits))categories.push({...category,color:index%2?'--accent2':'--accent'})});
      return categories;
    }
    function updateHabitOptions(habits){
      const select=document.getElementById('habitView');const current=select.value;const names=[...new Set(habits.map(h=>h.name))].sort();
      select.innerHTML='<option value="all">All habits</option>'+names.map(n=>`<option value="${esc(n)}">${esc(displayName(n))}</option>`).join('');
      select.value=names.includes(current)?current:'all';
    }
    function renderCategory(habits,title,colorVar,id){
      if(!habits.length)return;habits=[...habits].sort((a,b)=>b.rate-a.rate);
      const done=habits.reduce((n,h)=>n+h.done,0),total=habits.reduce((n,h)=>n+h.total,0),longest=Math.max(...habits.map(h=>h.current));
      const section=document.createElement('section');section.innerHTML=`<h2><span class="dot" style="background:var(${colorVar})"></span>${esc(title)}</h2>
        <div class="kpis"><div class="card kpi"><b>${total?Math.round(done/total*100):0}%</b><span>overall completion</span></div>
        <div class="card kpi"><b>${done}/${total}</b><span>planned check-ins</span></div><div class="card kpi"><b>${longest}</b><span>longest streak</span></div>
        <div class="card kpi"><b>${periodComparison(habits)}</b><span>vs previous period</span></div></div>
        <div class="grid2"><div class="card"><h3>Done vs missed</h3><div class="chart"><canvas id="p${id}"></canvas></div></div>
        <div class="card"><h3>Completion by habit (%)</h3><div class="chart"><canvas id="b${id}"></canvas></div></div></div>
        <div class="card wide"><h3>Weekly completion</h3><div class="chart"><canvas id="w${id}"></canvas></div></div>
        <div class="card wide"><h3>Needs attention</h3><ul class="attention">${needsAttention(habits)}</ul></div>
        <div class="card heat"><h3>Day by day</h3><div id="h${id}"></div></div>`;
      document.getElementById('app').appendChild(section);
      const color=css(colorVar),muted=css('--muted'),line=css('--line');
      Chart.defaults.color=muted;
      state.charts.push(new Chart(document.getElementById('p'+id),{type:'doughnut',data:{labels:['Done','Missed'],datasets:[{data:[done,total-done],backgroundColor:[color,css('--miss')],borderWidth:0}]},options:{maintainAspectRatio:false,cutout:'62%'}}));
      state.charts.push(new Chart(document.getElementById('b'+id),{type:'bar',data:{labels:habits.map(h=>displayName(h.name)),datasets:[{data:habits.map(h=>Math.round(h.rate*100)),backgroundColor:color,borderRadius:4}]},options:{indexAxis:'y',maintainAspectRatio:false,scales:{x:{min:0,max:100,grid:{color:line}},y:{grid:{display:false}}},plugins:{legend:{display:false}}}}));
      const weeks=new Map();habits.forEach(h=>h.considered.forEach(d=>{const w=weekStart(d),v=weeks.get(w)||[0,0];v[1]++;if(h.days.get(d))v[0]++;weeks.set(w,v)}));const keys=[...weeks.keys()].sort();
      state.charts.push(new Chart(document.getElementById('w'+id),{type:'line',data:{labels:keys.map(k=>k.slice(5)),datasets:[{data:keys.map(k=>Math.round(weeks.get(k)[0]/weeks.get(k)[1]*100)),borderColor:color,backgroundColor:color+'33',fill:true,tension:.3}]},options:{maintainAspectRatio:false,scales:{y:{min:0,max:100,grid:{color:line}},x:{grid:{display:false}}},plugins:{legend:{display:false}}}}));
      const allDates=[...new Set(habits.flatMap(h=>h.considered))].sort();
      document.getElementById('h'+id).innerHTML=habits.map(h=>{
        const cells=allDates.map(d=>!scheduledOn(h.name,d)?`<span class="cell x" title="${d}: not planned"></span>`:`<span class="cell ${h.days.get(d)?'y':'n'}" title="${d}"></span>`).join('');
        return `<div class="row"><div class="nm">${esc(displayName(h.name))}</div><div class="cells" style="--col:${color}">${cells}</div><div class="metric">${h.done}/${h.total} · streak ${h.current} · best ${h.best}</div></div>`;
      }).join('');
    }
    function periodComparison(habits){
      const latest=state.rows.reduce((m,r)=>r.date>m?r.date:m,'0');const end=addDays(latest,-state.period),start=addDays(end,-state.period+1);
      let current=0,currentTotal=0,previous=0,previousTotal=0;
      habits.forEach(h=>h.considered.forEach(d=>{if(d>=addDays(latest,-state.period+1)&&d<=latest){currentTotal++;if(h.days.get(d))current++}}));
      state.rows.forEach(r=>{if(r.date>=start&&r.date<=end&&!isExcluded(r.name)&&scheduledOn(r.name,r.date)){previousTotal++;if(r.done)previous++}});
      if(!previousTotal)return '—';
      const delta=Math.round(current/currentTotal*100)-Math.round(previous/previousTotal*100);
      return `${delta>0?'↑':'↓'} ${Math.abs(delta)} pts`;
    }
    function needsAttention(habits){
      return [...habits].sort((a,b)=>a.rate-b.rate).slice(0,5).map(h=>{
        const weekday=weekdayPattern(h);const action=h.rate<.5?'Consider simplifying or moving this habit':h.rate<.75?'Protect weak weekdays and recover quickly':'Keep it, and test whether it can support another goal';
        return `<li><strong>${esc(displayName(h.name))}</strong>: ${Math.round(h.rate*100)}% · weakest ${weekday.weak} · ${esc(action)}</li>`;
      }).join('');
    }
    function weekdayPattern(habit){
      const totals=[0,0,0,0,0,0,0],done=[0,0,0,0,0,0,0];habit.considered.forEach(d=>{const w=new Date(d+'T00:00:00Z').getUTCDay();totals[w]++;if(habit.days.get(d))done[w]++});
      const names=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];let weak='—',weakRate=101;totals.forEach((t,i)=>{if(t){const r=done[i]/t;if(r<weakRate){weakRate=r;weak=names[i]}}});
      return{weak};
    }
    async function loadActive(){
      try{const r=await fetch('./habits.csv',{cache:'no-store'});if(!r.ok)throw new Error('habits.csv not found');state.csv=await r.text();render(state.csv)}
      catch(e){document.getElementById('sub').textContent='No dashboard data loaded';document.getElementById('app').innerHTML=`<div class="card">Upload a Habit CSV below.<br><span class="msg">${esc(e.message)}</span></div>`}
    }
    document.getElementById('period').onchange=e=>{state.period=Number(e.target.value);if(state.rows.length)render(state.csv)};
    document.getElementById('habitView').onchange=e=>{state.view=e.target.value;if(state.rows.length)render(state.csv)};
    document.getElementById('csvLoad').onclick=async()=>{const f=document.getElementById('csvFile').files[0];if(!f)return message('Choose a Habit CSV first.');try{state.csv=await f.text();parseCSV(state.csv);render(state.csv);message(`Previewed ${esc(f.name)}. It was not written to GitHub.`)}catch(e){message(e.message)}};
    document.getElementById('paramsLoad').onclick=async()=>{const f=document.getElementById('paramsFile').files[0];if(!f)return message('Choose a Parameters JSON file first.');try{applyParameters(JSON.parse(await f.text()));if(state.rows.length)render(state.csv);message(`Loaded ${esc(f.name)} parameters.`)}catch(e){message('Could not load parameters: '+e.message)}};
    function applyParameters(p){
      state.params={
        habitSchedules:Array.isArray(p.habitSchedules)?p.habitSchedules.filter(s=>s&&typeof s.habit==='string'&&Array.isArray(s.days)):[],
        excludedHabits:Array.isArray(p.excludedHabits)?p.excludedHabits.filter(h=>typeof h==='string'):[],
        categories:Array.isArray(p.categories)?p.categories:[]
      };
    }
    async function loadParameters(){
      try{
        const r=await fetch('./momentum-habits-2026-12-14-parameters.json',{cache:'no-store'});
        if(r.ok)applyParameters(await r.json());
      }catch(e){}
    }
    document.getElementById('reflectionLoad').onclick=async()=>{const f=document.getElementById('reflectionFile').files[0];if(!f)return message('Choose a JSON or Markdown reflection file first.');try{const text=await f.text();if(f.name.toLowerCase().endsWith('.json')){const p=JSON.parse(text);state.reflections=Array.isArray(p)?p:(p.reflections||[])}else{state.reflections.push({month:'',easy:'',blocked:'',next:text,imported:f.name})}renderReflectionTimeline();message(`Imported ${esc(f.name)}.`)}catch(e){message('Could not import reflections: '+e.message)}};
    document.getElementById('reflectionSave').onclick=()=>{const entry={month:document.getElementById('reflectionMonth').value,easy:document.getElementById('reflectionEasy').value.trim(),blocked:document.getElementById('reflectionBlocked').value.trim(),next:document.getElementById('reflectionNext').value.trim(),savedAt:new Date().toISOString()};if(!entry.month)return message('Choose a month for the reflection.');state.reflections=[...state.reflections.filter(r=>r.month!==entry.month),entry].sort((a,b)=>(a.month||'').localeCompare(b.month||''));renderReflectionTimeline();message(`Saved ${entry.month} reflection in this tab.`)};
    function reflectionMarkdown(r){return `# ${r.month||'Imported reflection'}\n\n- Easier: ${r.easy||''}\n- Blocked: ${r.blocked||''}\n- Next: ${r.next||''}\n`}
    function renderReflectionTimeline(){const e=document.getElementById('messages');const latest=state.reflections.slice(-6).map(r=>`<div class="card msg"><strong>${esc(r.month||r.imported||'Imported')}</strong><br>Easier: ${esc(r.easy||'—')}<br>Blocked: ${esc(r.blocked||'—')}<br>Next: ${esc(r.next||'—')}</div>`).join('');if(latest)e.insertAdjacentHTML('beforeend','<section><h2>Reflection timeline</h2>'+latest+'</section>')}
    document.getElementById('reflectionDownload').onclick=()=>{const blob=new Blob([JSON.stringify({version:1,reflections:state.reflections},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='habit-reflections.json';a.click();URL.revokeObjectURL(url)};
    document.getElementById('reflectionMarkdownDownload').onclick=()=>{
      const markdown=state.reflections.map(r=>`# ${r.month||r.imported||'Imported reflection'}\n\n- Easier: ${r.easy||''}\n- Blocked: ${r.blocked||''}\n- Next: ${r.next||''}\n`).join('\n');
      const blob=new Blob([markdown],{type:'text/markdown'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='habit-reflections.md';a.click();URL.revokeObjectURL(url);
    };
    async function loadArchiveManifest(){try{const r=await fetch('./archives/manifest.json',{cache:'no-store'});if(!r.ok)return;const m=await r.json();const select=document.getElementById('archive');m.files.forEach(file=>{const o=document.createElement('option');o.value=file;o.textContent=file;select.appendChild(o)})}catch(e){}}
    document.getElementById('archive').onchange=async e=>{if(e.target.value==='active'){loadActive();return}try{const r=await fetch('./archives/'+encodeURIComponent(e.target.value),{cache:'no-store'});if(!r.ok)throw new Error('Archive not found');state.csv=await r.text();render(state.csv)}catch(err){message(err.message)}};
    loadArchiveManifest();loadParameters().then(loadActive);
