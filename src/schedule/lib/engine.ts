export type Employee={id:string;name:string;role:string;team:'M'|'T';group:'A'|'B';serves:boolean;active:boolean};
export type Shift='M'|'T'|'B'|'D'|'S'|'F';
export type Cell={shift:Shift;breakStart:number};
export type Config={morningStart:number;morningEnd:number;afternoonStart:number;afternoonEnd:number;saturdayAfternoonStart?:number;saturdayAfternoonEnd?:number;sundayStart:number;sundayEnd:number;sundayLateStart:number;breakMinutes:number;minCoverage:number;minSundayStaff?:number;weeklyLimit:number;anchor:string;noSaturdayOff?:boolean;enforceSaturdaySundayRest?:boolean;rulesVersion?:number};
export type Plan={start:string;cells:Record<string,Cell[]>;days?:number;month?:string;rulesVersion?:number};
export const planDays=(p:Plan)=>p.days??14;
export function monthRange(month:string){const first=month+'-01';const d=new Date(first+'T12:00:00Z');const lead=(d.getUTCDay()+6)%7;const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();const days=Math.ceil((lead+last)/7)*7;return {start:dateAt(first,-lead),days,first,last,offset:lead,indices:Array.from({length:last},(_,i)=>lead+i)};}
export function shiftMonth(month:string,delta:number){const d=new Date(month+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+delta);return d.toISOString().slice(0,7);}

export type State={employees:Employee[];config:Config;plans:Plan[];setupVersion?:number};
export const defaults:Config={morningStart:300,morningEnd:840,afternoonStart:690,afternoonEnd:1230,saturdayAfternoonStart:660,saturdayAfternoonEnd:1200,sundayStart:360,sundayEnd:900,sundayLateStart:360,breakMinutes:60,minCoverage:1,minSundayStaff:4,weeklyLimit:40,anchor:'2026-11-09',noSaturdayOff:true,enforceSaturdaySundayRest:false,rulesVersion:6};
export const seedEmployees:Employee[]=[...Array.from({length:5},(_,i)=>({id:'m'+(i+1),name:['Funcionária manhã 1','Funcionária manhã 2','Funcionária manhã 3','Funcionária manhã 4','Funcionária manhã 5'][i],role:'Atendimento',team:'M' as const,group:(i%2?'B':'A') as 'A'|'B',serves:true,active:true})),...Array.from({length:3},(_,i)=>({id:'t'+(i+1),name:['Funcionária tarde 1','Funcionária tarde 2','Funcionária tarde 3'][i],role:'Atendimento',team:'T' as const,group:(i===0?'A':'B') as 'A'|'B',serves:true,active:true}))];
export const initialState:State={employees:seedEmployees,config:defaults,plans:[],setupVersion:6};
export const time=(m:number)=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
export const minutes=(t:string)=>Number(t.slice(0,2))*60+Number(t.slice(3));
export function dateAt(start:string,n:number){let d=new Date(start+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
export function nextMonday(today:string){const d=new Date(today+'T12:00:00Z');return dateAt(today,(8-d.getUTCDay())%7)}
export function dayNumber(s:string){return Math.floor(Date.parse(s+'T00:00:00Z')/86400000)}
export function sundayGroup(start:string,week:number,c:Config){return ((Math.round((dayNumber(start)-dayNumber(c.anchor))/7)+week)%2+2)%2===0?'A':'B'}
export function bounds(shift:Shift,c:Config){if(shift==='M')return [c.morningStart,c.morningEnd];if(shift==='B')return [c.saturdayAfternoonStart??660,c.saturdayAfternoonEnd??1200];if(shift==='T')return [c.afternoonStart,c.afternoonEnd];if(shift==='D')return [c.sundayStart,c.sundayEnd];if(shift==='S')return [c.sundayLateStart,c.sundayEnd];return [0,0]}
export function duration(shift:Shift,c:Config){let [s,e]=bounds(shift,c);return e-s>360?c.breakMinutes:e-s>240?15:0}
export function worked(cell:Cell,c:Config){let [s,e]=bounds(cell.shift,c);return e-s-duration(cell.shift,c)}
export function coverage(plan:Plan,employees:Employee[],c:Config,day:number,t:number,withBreaks=true){return employees.filter(e=>e.active&&e.serves).filter(e=>{const cell=plan.cells[e.id]?.[day];if(!cell||cell.shift==='F')return false;const [s,end]=bounds(cell.shift,c);return t>=s&&t<end&&(!withBreaks||t<cell.breakStart||t>=cell.breakStart+duration(cell.shift,c))}).length}
export type Issue={type:string;message:string;employee?:string;day?:number;severity:'error'|'warning'};
export function validate(plan:Plan,employees:Employee[],c:Config,history:Plan[]=[]):Issue[]{
 const issues:Issue[]=[];const active=employees.filter(e=>e.active);if(!active.length)return [{type:'empty',message:'Cadastre a equipe antes de gerar a escala.',severity:'warning'}];
 for(const e of active){const cells=plan.cells[e.id]||[];for(let w=0;w<planDays(plan)/7;w++){const week=cells.slice(w*7,w*7+7);if(week.length!==7||week.filter(x=>x.shift!=='F').length!==5)issues.push({type:'5x2',employee:e.id,message:e.name+': a semana '+(w+1)+' precisa ter 5 dias de trabalho e 2 folgas.',severity:'error'});const total=week.reduce((s,x)=>s+worked(x,c),0);if(c.weeklyLimit===40&&total<2400)issues.push({type:'hours',employee:e.id,message:e.name+': a semana '+(w+1)+' tem menos de 40 horas efetivas.',severity:'error'});if(total>c.weeklyLimit*60)issues.push({type:'hours',employee:e.id,message:e.name+': carga semanal acima do teto configurado.',severity:'error'});}
  const known=new Map<number,Cell>();for(const h of history.filter(h=>h.start!==plan.start)){for(let i=0;i<planDays(h);i++){const cell=h.cells[e.id]?.[i];if(cell)known.set(dayNumber(h.start)+i,cell)}}for(let i=0;i<planDays(plan);i++)if(cells[i])known.set(dayNumber(plan.start)+i,cells[i]);
  let run=0,lastDay=-1,lastEnd=-Infinity;let sundays:{day:number;work:boolean}[]=[];for(let day=dayNumber(plan.start)-7;day<=dayNumber(plan.start)+planDays(plan)+6;day++){const cell=known.get(day);if(!cell){run=0;lastDay=-1;lastEnd=-Infinity;continue}const isIn=day>=dayNumber(plan.start)&&day<dayNumber(plan.start)+planDays(plan);const dow=new Date(day*86400000).getUTCDay();if(dow===0)sundays.push({day,work:cell.shift!=='F'});if(cell.shift==='F'){if(isIn&&dow===6&&c.noSaturdayOff)issues.push({type:'saturday-off',employee:e.id,day:day-dayNumber(plan.start),message:e.name+': sábado deve ser trabalhado conforme a regra da equipe.',severity:'error'});run=0;continue}run=day===lastDay+1?run+1:1;lastDay=day;const [s,end]=bounds(cell.shift,c);if(run>6&&isIn)issues.push({type:'consecutive',employee:e.id,day:day-dayNumber(plan.start),message:e.name+': mais de 6 dias consecutivos de trabalho.',severity:'error'});if(day*1440+s-lastEnd<660&&isIn){const waived=dow===0&&c.enforceSaturdaySundayRest===false;issues.push({type:'rest',employee:e.id,day:day-dayNumber(plan.start),message:e.name+': descanso entre jornadas inferior a 11 horas.'+(waived?' Aviso: trava de sábado para domingo desativada no planejamento.':''),severity:waived?'warning':'error'});}lastEnd=day*1440+end;if(isIn){if(worked(cell,c)>480)issues.push({type:'daily-hours',employee:e.id,day:day-dayNumber(plan.start),message:e.name+': jornada efetiva acima de 8h; confirme acordo de compensação ou horas extras.',severity:'error'});const required=duration(cell.shift,c);if(required>0&&(cell.breakStart<=s||cell.breakStart+required>=end))issues.push({type:'break',employee:e.id,day:day-dayNumber(plan.start),message:e.name+': intervalo fora da jornada ou junto à entrada/saída.',severity:'error'});if(required>0&&(cell.breakStart-s>360||end-cell.breakStart-required>360))issues.push({type:'continuous',employee:e.id,day:day-dayNumber(plan.start),message:e.name+': bloco contínuo superior a 6 horas; ajuste o intervalo.',severity:'error'});if(dow===0&&cell.shift==='T')issues.push({type:'sunday-shift',employee:e.id,message:e.name+': turno da tarde comum em domingo; use um turno de domingo.',severity:'error'});}}
  for(let i=1;i<sundays.length;i++)if(sundays[i].day-sundays[i-1].day===7&&sundays[i].work&&sundays[i-1].work)issues.push({type:'sunday',employee:e.id,message:e.name+': dois domingos consecutivos trabalhados.',severity:'error'});
 }
 for(let d=0;d<planDays(plan);d++){if(d%7===6){const n=active.filter(e=>plan.cells[e.id]?.[d]&&plan.cells[e.id][d].shift!=='F').length;if(n<(c.minSundayStaff??4))issues.push({type:'sunday-staff',day:d,message:dateAt(plan.start,d).split('-').reverse().join('/')+': domingo com '+n+' funcionárias escaladas; mínimo de '+(c.minSundayStaff??4)+'.',severity:'error'});}let excess=false;for(let t=0;t<1440;t+=15){const n=active.filter(e=>{const cell=plan.cells[e.id]?.[d];return cell&&cell.shift!=='F'&&t>=cell.breakStart&&t<cell.breakStart+duration(cell.shift,c)}).length;if(n>2&&!excess)issues.push({type:'simultaneous-breaks',day:d,message:dateAt(plan.start,d).split('-').reverse().join('/')+': mais de duas funcionárias em intervalo ao mesmo tempo.',severity:'error'});excess=n>2;}let ranges:{s:number;e:number}[]=[];let start=-1;const end=d%7===6?780:1200;for(let t=360;t<end;t+=15){if(coverage(plan,employees,c,d,t)<c.minCoverage){if(start<0)start=t}else if(start>=0){ranges.push({s:start,e:t});start=-1}}if(start>=0)ranges.push({s:start,e:end});for(const r of ranges)issues.push({type:'coverage',day:d,message:dateAt(plan.start,d).split('-').reverse().join('/')+': atendimento abaixo do mínimo entre '+time(r.s)+' e '+time(r.e)+'.',severity:'error'});}
 return issues;
}
export function allocateBreaks(plan:Plan,employees:Employee[],c:Config,locked:Record<string,Record<number,Cell>>={}){
 for(let d=0;d<planDays(plan);d++){
  const workers=employees.filter(e=>e.active&&plan.cells[e.id]?.[d]&&plan.cells[e.id][d].shift!=='F');
  const assigned=new Map<string,number>();for(const e of workers)if(locked[e.id]?.[d])assigned.set(e.id,locked[e.id][d].breakStart);
  const count=(t:number)=>workers.filter(e=>assigned.has(e.id)&&t>=assigned.get(e.id)!&&t<assigned.get(e.id)!+duration(plan.cells[e.id][d].shift,c)).length;
  const remaining=workers.filter(e=>!assigned.has(e.id)).sort((a,b)=>bounds(plan.cells[a.id][d].shift,c)[0]-bounds(plan.cells[b.id][d].shift,c)[0]);
  let visits=0;
  function place(i:number):boolean{
   if(i===remaining.length)return true;if(++visits>30000)return false;
   const e=remaining[i],cell=plan.cells[e.id][d],[start,end]=bounds(cell.shift,c),len=duration(cell.shift,c);
   if(!len){assigned.set(e.id,start);return place(i+1)}
   const options:{b:number;score:number}[]=[];
   for(let b=Math.max(start+60,end-len-360);b+len<=end-60&&b<=start+360;b+=15){let score=0,valid=true;
    for(let t=b;t<b+len;t+=15){if(count(t)>=2){valid=false;break}
     const present=workers.filter(o=>{const [s,e]=bounds(plan.cells[o.id][d].shift,c);return t>=s&&t<e});
     const serving=present.filter(o=>o.serves&&o.id!==e.id&&!(assigned.has(o.id)&&t>=assigned.get(o.id)!&&t<assigned.get(o.id)!+duration(plan.cells[o.id][d].shift,c))).length;
     if(t>=360&&t<(d%7===6?780:1200)&&serving<c.minCoverage){valid=false;break}
     const overlap=present.some(o=>o.team==='M')&&present.some(o=>o.team==='T');
     score+=overlap?0:100;score+=count(t)*2;
    }
    if(valid)options.push({b,score:score+Math.abs(b-(start+240))*.001});
   }
   options.sort((a,b)=>a.score-b.score||a.b-b.b);
   for(const option of options){assigned.set(e.id,option.b);if(place(i+1))return true;assigned.delete(e.id)}return false;
  }
  if(place(0)){for(const e of workers)plan.cells[e.id][d].breakStart=assigned.get(e.id)!;}
  else {for(const e of workers){const cell=plan.cells[e.id][d];cell.breakStart=locked[e.id]?.[d]?.breakStart??bounds(cell.shift,c)[0]+180;}}
 }
}
function scoreWork(plan:Plan,employees:Employee[],c:Config,history:Plan[]){let score=0;for(let d=0;d<planDays(plan);d++){const end=d%7===6?780:1200;for(let t=360;t<end;t+=60){const n=coverage(plan,employees,c,d,t,false);score+=Math.max(0,c.minCoverage+1-n)**2*100}for(const team of ['M','T']){const n=employees.filter(e=>e.active&&e.team===team&&plan.cells[e.id]?.[d]?.shift!=='F').length;score+=n*n*.1;}}const structural=validate({...plan,cells:Object.fromEntries(Object.entries(plan.cells).map(([id,cells])=>[id,cells.map(cell=>({...cell,breakStart:bounds(cell.shift,c)[0]+120}))]))},employees,c,history).filter(x=>x.severity==='error'&&['consecutive','rest','sunday','saturday-off'].includes(x.type));return score+structural.length*10000}
export function generate(start:string,employees:Employee[],c:Config,history:Plan[]=[],days=14,locked:Record<string,Record<number,Cell>>={},variant=0):Plan{
 let randomState=variant>>>0;const random=()=>{randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;return randomState/4294967296};const active=employees.filter(e=>e.active);let best:Plan={start,cells:{},days,rulesVersion:c.rulesVersion??1},bestScore=Infinity;
 for(let attempt=0;attempt<5;attempt++){let plan:Plan={start,cells:{},days,rulesVersion:c.rulesVersion??1};for(const e of active){plan.cells[e.id]=Array.from({length:days},(_,d)=>({shift:(d%7===6?(e.group===sundayGroup(start,Math.floor(d/7),c)?(e.team==='M'?'D':'S'):'F'):d%7===5&&e.team==='T'?'B':e.team) as Shift,breakStart:0}));for(let w=0;w<planDays(plan)/7;w++){let choices=[];const sundayWorks=e.group===sundayGroup(start,w,c);for(let a=0;a<6;a++)for(let b=a+1;b<7;b++){if(c.noSaturdayOff&&(a===5||b===5))continue;if(sundayWorks&&b===6)continue;if(!sundayWorks&&b!==6)continue;choices.push([a,b])}const pair=choices[variant?Math.floor(random()*choices.length):(attempt*7+active.indexOf(e)*3+w*5)%choices.length];for(const d of pair)plan.cells[e.id][w*7+d]={shift:'F',breakStart:0}}for(const [d,cell]of Object.entries(locked[e.id]||{}))plan.cells[e.id][Number(d)]={...cell};}
  for(let pass=0;pass<3;pass++)for(let n=0;n<active.length;n++){const e=active[(n+attempt+pass)%active.length];for(let w=0;w<planDays(plan)/7;w++){const works=e.group===sundayGroup(start,w,c);let choiceBest=plan.cells[e.id].slice(w*7,w*7+7),sBest=Infinity;for(let a=0;a<6;a++)for(let b=a+1;b<7;b++){if(c.noSaturdayOff&&(a===5||b===5))continue;if(works&&b===6||!works&&b!==6)continue;let cells=Array.from({length:7},(_,d)=>({shift:(d===a||d===b?'F':d===6?(e.team==='M'?'D':'S'):d%7===5&&e.team==='T'?'B':e.team) as Shift,breakStart:0}));if(cells.some((cell,d)=>locked[e.id]?.[w*7+d]&&locked[e.id][w*7+d].shift!==cell.shift))continue;plan.cells[e.id].splice(w*7,7,...cells);const score=scoreWork(plan,active,c,history)+(variant?random()*.001:0);if(score<sBest){sBest=score;choiceBest=cells}}plan.cells[e.id].splice(w*7,7,...choiceBest)}}
  allocateBreaks(plan,active,c,locked);const result=validate(plan,active,c,history);const score=result.filter(x=>x.severity==='error').length*10000+scoreWork(plan,active,c,history);if(score<bestScore){bestScore=score;best=structuredClone(plan)}if(!result.some(x=>x.severity==='error'))break;
 }return best;
}
export function validateState(value:any):State{
 if(!value||!Array.isArray(value.employees)||value.employees.length>60||!Array.isArray(value.plans)||value.plans.length>60)throw Error('Dados do planejamento inválidos.');const ids=new Set<string>();for(const e of value.employees){if(!e||typeof e.id!=='string'||!/^[-a-zA-Z0-9]{1,80}$/.test(e.id)||ids.has(e.id)||typeof e.name!=='string'||!e.name.trim()||e.name.length>100||typeof e.role!=='string'||e.role.length>100||!['M','T'].includes(e.team)||!['A','B'].includes(e.group)||typeof e.serves!=='boolean'||typeof e.active!=='boolean')throw Error('Dados da funcionária inválidos.');ids.add(e.id)}const c=value.config;if(c?.minSundayStaff!==undefined&&(!Number.isInteger(c.minSundayStaff)||c.minSundayStaff<1||c.minSundayStaff>60))throw Error('Mínimo de domingo inválido.');for(const k of ['saturdayAfternoonStart','saturdayAfternoonEnd'])if(c?.[k]!==undefined&&(!Number.isInteger(c[k])||c[k]<0||c[k]>=1440||c[k]%15))throw Error('Horário de sábado inválido.');if((c?.saturdayAfternoonEnd??1200)-(c?.saturdayAfternoonStart??660)!==540)throw Error('O sábado deve ter 8h efetivas e 1h de intervalo.');if((c?.noSaturdayOff!==undefined&&typeof c.noSaturdayOff!=='boolean')||(c?.enforceSaturdaySundayRest!==undefined&&typeof c.enforceSaturdaySundayRest!=='boolean')||(c?.rulesVersion!==undefined&&![1,2,3,4,5,6].includes(c.rulesVersion)))throw Error('Regras inválidas.');for(const k of ['morningStart','morningEnd','afternoonStart','afternoonEnd','sundayStart','sundayEnd','sundayLateStart'])if(!Number.isInteger(c?.[k])||c[k]<0||c[k]>=1440||c[k]%15!==0)throw Error('Use horários em blocos de 15 minutos.');if(c.morningEnd-c.morningStart<240||c.afternoonEnd-c.afternoonStart<240||c.sundayEnd-c.sundayStart<240||c.sundayEnd-c.sundayLateStart<240||c.morningEnd-c.morningStart>720||c.afternoonEnd-c.afternoonStart>720||c.sundayEnd-c.sundayStart>720)throw Error('Revise a duração dos turnos.');if(![60,90,120].includes(c.breakMinutes)||!Number.isInteger(c.minCoverage)||c.minCoverage<1||c.minCoverage>30||![35,40,42,44].includes(c.weeklyLimit)||!/^\d{4}-\d{2}-\d{2}$/.test(c.anchor)||new Date(c.anchor+'T12:00:00Z').getUTCDay()!==1)throw Error('Revise as regras da escala.');for(const p of value.plans){if(p.rulesVersion!==undefined&&![1,2,3,4,5,6].includes(p.rulesVersion))throw Error('Versão de regras inválida.');if(!/^\d{4}-\d{2}-\d{2}$/.test(p.start)||new Date(p.start+'T12:00:00Z').getUTCDay()!==1||!p.cells||typeof p.cells!=='object')throw Error('O período deve começar em uma segunda-feira.');if(p.days!==undefined&&![14,28,35,42].includes(p.days))throw Error('Duração do período inválida.');if(p.month!==undefined){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month))throw Error('Mês inválido.');const range=monthRange(p.month);if(range.start!==p.start||range.days!==p.days)throw Error('O período não cobre todas as semanas do mês.');}for(const [id,cells]of Object.entries(p.cells) as [string,any][]){if(!ids.has(id)||!Array.isArray(cells)||cells.length!==planDays(p)||cells.some((x:any)=>!['M','T','D','S','B','F'].includes(x.shift)||!Number.isInteger(x.breakStart)||x.breakStart<0||x.breakStart>=1440||x.breakStart%15))throw Error('Horários inválidos na escala.')}}return value;
}

// Month borders include whole Monday–Sunday weeks so 5×2 is checked across month boundaries.
export function generateMonth(month:string,employees:Employee[],c:Config,history:Plan[]=[],variant=0):Plan{
 const range=monthRange(month);const locked:Record<string,Record<number,Cell>>={};
 for(const old of history.filter(p=>p.month!==month&&(p.rulesVersion??1)===(c.rulesVersion??1))){for(const e of employees.filter(e=>e.active)){for(let i=0;i<planDays(old);i++){const d=dayNumber(old.start)+i-dayNumber(range.start);const cell=old.cells[e.id]?.[i];if(d>=0&&d<range.days&&cell){locked[e.id]??={};locked[e.id][d]={...cell};}}}}
 const plan=generate(range.start,employees,c,history.filter(p=>p.month!==month),range.days,locked,variant);plan.month=month;return plan;
}
export function mergePlan(state:State,plan:Plan):State{
 const others=state.plans.filter(p=>plan.month?p.month!==plan.month:p.start!==plan.start||p.month);
 const plans=others.map(old=>{const copy=structuredClone(old);for(const [id,cells]of Object.entries(plan.cells)){if(!copy.cells[id])continue;for(let d=0;d<cells.length;d++){const i=dayNumber(plan.start)+d-dayNumber(copy.start);if(i>=0&&i<planDays(copy))copy.cells[id][i]={...cells[d]};}}return copy});
 return {...state,plans:[...plans,plan].sort((a,b)=>a.start.localeCompare(b.start))};
}

export function planChanges(before:Plan,after:Plan,employees:Employee[]){
 const indices=after.month?monthRange(after.month).indices:Array.from({length:planDays(after)},(_,i)=>i);let shifts=0,breaks=0;
 for(const e of employees.filter(e=>e.active))for(const d of indices){const a=before.cells[e.id]?.[d],b=after.cells[e.id]?.[d];if(!a||!b||a.shift!==b.shift)shifts++;else if(a.shift!=='F'&&a.breakStart!==b.breakStart)breaks++;}
 return {shifts,breaks};
}

// Apply the requested operational change once per saved workspace, without deleting names or prior schedules.
export function upgradeState(value:State):State{
 if((value.setupVersion??1)>=6)return value;
 const next=structuredClone(value);
 if((value.setupVersion??1)<2){
 next.config={...next.config,morningStart:300,morningEnd:840,afternoonStart:690,afternoonEnd:1230,breakMinutes:60,noSaturdayOff:true,enforceSaturdaySundayRest:false};
 if(next.employees.filter(e=>e.active&&e.team==='M').length<5){let id='m5',n=1;while(next.employees.some(e=>e.id===id))id='m5-'+n++;next.employees.push({id,name:'Funcionária manhã 5',role:'Atendimento',team:'M',group:'A',serves:true,active:true});}
 }
 if((value.setupVersion??1)<3){
 next.config={...next.config,sundayStart:360,sundayEnd:900,sundayLateStart:360,breakMinutes:60,weeklyLimit:40,rulesVersion:6};
 const names={M:['Funcionária manhã 1','Funcionária manhã 2','Funcionária manhã 3','Funcionária manhã 4','Funcionária manhã 5'],T:['Funcionária tarde 1','Funcionária tarde 2','Funcionária tarde 3']};
 next.employees=['M','T'].flatMap(team=>next.employees.filter(e=>e.team===team).map((e,i)=>({...e,name:names[team as 'M'|'T'][i]??e.name})));
 }
 if((value.setupVersion??1)<4){
 next.config={...next.config,saturdayAfternoonStart:660,saturdayAfternoonEnd:1200,rulesVersion:6};
 for(const plan of next.plans){for(let d=0;d<planDays(plan);d++){if(new Date(dateAt(plan.start,d)+'T12:00:00Z').getUTCDay()!==6)continue;for(const e of next.employees.filter(e=>e.team==='T')){const cell=plan.cells[e.id]?.[d];if(cell?.shift==='T')plan.cells[e.id][d]={shift:'B',breakStart:cell.breakStart-30};}}if(plan.rulesVersion===3)plan.rulesVersion=4;}
 }
 if((value.setupVersion??1)<5){
 next.config.rulesVersion=5;
 for(const plan of next.plans){allocateBreaks(plan,next.employees,next.config);if((plan.rulesVersion??1)>=3)plan.rulesVersion=5;}
 }
 next.config={...next.config,minSundayStaff:4,rulesVersion:6};
 const active=next.employees.filter(e=>e.active);
 // Preserve existing groups whenever they already meet the four-per-Sunday requirement.
 if(active.length>=8){for(const group of ['A','B'] as const){const other=group==='A'?'B':'A';while(active.filter(e=>e.group===group).length<4&&active.filter(e=>e.group===other).length>4){const e=[...active].reverse().find(e=>e.group===other)!;e.group=group;}}}
 next.setupVersion=6;
 return next;
}
