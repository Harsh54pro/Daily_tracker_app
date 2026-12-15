export type State = 'FOCUSING' | 'DISTRACTED' | 'SCHEDULED_BREAK' | 'COMPLETED' | 'CANCELLED'
export interface Event { at:number; state:State; type:string; reason?:string }
export interface Session { id:string; date:string; subject:string; project:string; aim:string; method:string; tags:string[]; notes:string; source:'timer'|'manual'|'historical'; events:Event[]; gross?:number; focus?:number|null; distraction?:number|null; breaks?:number; start?:string; end?:string; secondary?:boolean; raw?:unknown; originalFormulas?:unknown; config?:{focus:number; rest:number; cycles:number}; cycle?:number; lowReason?:LowReason; /** Last edit after completion (epoch ms); newer wins when merging backups. */ modifiedAt?:number; /** Knowledge-graph node picked at start (see graph.ts). subject/project/aim/tags hold the snapshot taken then. */ nodeId?:string; aimId?:string; tagIds?:string[]; /** One line: what this session should finish. */ intention?:string; /** Where to pick up next time. */ nextStep?:string }
/** Why a session fell below the low-productivity threshold. Recorded after the fact; never alters timer events. */
export interface LowReason { reasons:string[]; note:string; at:number }
export interface Goal {id:string;name:string;target:number;start:string;end:string;subject:string;secondary:boolean;createdAt:number;aim?:string}
export const zone='Asia/Kolkata'
export function day(t:number=Date.now()){return new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(t)}
export function shift(d:string,n:number){return new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10)}
export function week(d:string){const wd=new Date(d+'T12:00:00Z').getUTCDay();return shift(d,-((wd+6)%7))}
export const seconds=(n:number)=>Math.max(0,Math.floor(n/1000))
export function segments(s:Session,now=Date.now()){return s.events.flatMap((e,i)=>{if(e.state==='COMPLETED'||e.state==='CANCELLED')return [];const end=s.events[i+1]?.at??now;return [{...e,end,duration:Math.max(0,end-e.at)}]})}
export function totals(s:Session,now=Date.now()){
 if(s.source!=='timer')return {gross:s.gross??0,focus:s.focus??null,distraction:s.distraction??null,breaks:s.breaks??0}
 const seg=segments(s,now);const sum=(state:State)=>seconds(seg.filter(e=>e.state===state).reduce((a,b)=>a+b.duration,0));return {gross:seconds(seg.reduce((a,b)=>a+b.duration,0)),focus:sum('FOCUSING'),distraction:sum('DISTRACTED'),breaks:sum('SCHEDULED_BREAK')}
}
export function transition(s:Session,state:State,at=Date.now(),type?:string):Session{
 const current=s.events.at(-1)?.state
 if(current==='COMPLETED'||current==='CANCELLED'||current===state) return s
 if(at<(s.events.at(-1)?.at??0))throw new Error('Clock moved backwards. Restore your system clock before continuing.')
 return {...s,events:[...s.events,{at,state,type:type??({FOCUSING:current==='DISTRACTED'?'FOCUS_RESUMED':'FOCUS_STARTED',DISTRACTED:'DISTRACTION_STARTED',SCHEDULED_BREAK:'BREAK_STARTED',COMPLETED:'SESSION_COMPLETED',CANCELLED:'SESSION_CANCELLED'}[state])}]}
}
export function intervalUsed(s:Session,now:number){let start=0;for(let i=s.events.length-1;i>=0;i--)if(s.events[i].state==='SCHEDULED_BREAK'){start=i+1;break}return segments({...s,events:s.events.slice(start)},now).filter(e=>e.state==='FOCUSING').reduce((a,b)=>a+b.duration,0)}
// Recover each scheduled boundary at its timestamp, even after browser suspension.
export function recover(session:Session,now=Date.now()):Session{
 let s=session;if(!s.config)return s
 for(let i=0;i<1000;i++){
  const e=s.events.at(-1)!;let due=0;let next:State
  if(e.state==='FOCUSING'){const remaining=s.config!.focus*1000-intervalUsed(s,e.at);due=e.at+Math.max(0,remaining);next=(s.cycle??1)>=s.config!.cycles?'COMPLETED':'SCHEDULED_BREAK'}
  else if(e.state==='SCHEDULED_BREAK'){due=e.at+s.config!.rest*1000;next='FOCUSING'}else return s
  if(due>now)return s
  if(next==='FOCUSING')s={...s,cycle:(s.cycle??1)+1}
  s=transition(s,next,due)
 }return s
}
export function daily(sessions:Session[],date:string,now=Date.now()){
 let focus=0,gross=0,distraction=0,breaks=0,secondary=0,knownGross=0
 const lo=Date.parse(date+'T00:00:00+05:30'),hi=lo+86400000
 for(const s of sessions){
  if(s.source==='timer')for(const e of segments(s,now)){const n=Math.max(0,Math.min(hi,e.end)-Math.max(lo,e.at))/1000;gross+=n;if(e.state==='FOCUSING')focus+=n;if(e.state==='DISTRACTED')distraction+=n;if(e.state==='SCHEDULED_BREAK')breaks+=n;knownGross+=n}
  else if(s.date===date){const t=totals(s);if(s.secondary){secondary+=t.gross;continue}gross+=t.gross;if(t.focus!==null){focus+=t.focus;distraction+=t.distraction??0;knownGross+=t.gross}breaks+=t.breaks}
 }return {focus,gross,distraction,breaks,secondary,knownGross,productivity:focus+distraction?focus/(focus+distraction):null}
}
export function requiredDays(h:number,d:number,t:number,p:number){if(d<=0||t<=0||p<0)return null;if(h/d>=t)return 0;if(p<=t)return Infinity;return Math.ceil((t*d-h)/(p-t))}
export function hours(n:number){return (n/3600).toFixed(1)}
export function duration(n:number){const sec=Math.floor(Math.max(0,n));return `${Math.floor(sec/3600).toString().padStart(2,'0')}:${Math.floor(sec%3600/60).toString().padStart(2,'0')}:${(sec%60).toString().padStart(2,'0')}`}
