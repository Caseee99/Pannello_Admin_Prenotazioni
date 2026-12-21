import { useEffect, useMemo, useState } from 'react';
import api from '../lib/api';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Loader2, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ConfirmModal, { type ConfirmState, STATUS_LABELS, romeDate, romeTime, routeLabel } from '../components/ConfirmModal';

const COLORS:Record<string,string>={CONFIRMED:'bg-amber-100 text-amber-800',ASSIGNED:'bg-blue-100 text-blue-800',COMPLETED:'bg-emerald-100 text-emerald-800',CANCELLED:'bg-red-100 text-red-700'};
const addDays=(d:Date,n:number)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x;};
const monday=(d:Date)=>{const x=new Date(d);const dow=x.getDay();x.setDate(x.getDate()-(dow===0?6:dow-1));return x;};

export default function CalendarView(){
 const role=sessionStorage.getItem('role'); const isAdmin=role!=='agency';
 const [view,setView]=useState<'day'|'week'|'month'>('week');
 const [anchor,setAnchor]=useState(new Date());
 const [bookings,setBookings]=useState<any[]>([]); const [drivers,setDrivers]=useState<any[]>([]);
 const [loading,setLoading]=useState(true); const [confirm,setConfirm]=useState<ConfirmState>(null);
 const [f,setF]=useState({status:'',driverId:'',agency:'',q:''});
 const load=async()=>{try{const [b,d]=await Promise.all([api.get('/bookings'),api.get('/drivers').catch(()=>({data:[]}))]);setBookings(b.data||[]);setDrivers((d.data||[]).filter((x:any)=>x.active));}catch(e){console.error(e);}finally{setLoading(false);}};
 useEffect(()=>{load();},[]);
 const filtered=useMemo(()=>bookings.filter(b=>{
   if(f.status&&b.status!==f.status)return false;
   if(f.driverId==='none'&&b.driverId)return false;
   if(f.driverId&&f.driverId!=='none'&&b.driverId!==f.driverId)return false;
   if(f.agency&&!(b.agency||'').toLowerCase().includes(f.agency.toLowerCase()))return false;
   if(f.q&&!`${b.passengerName||''} ${b.passengerPhone||''} ${b.externalRef||''}`.toLowerCase().includes(f.q.toLowerCase()))return false;
   return true;
 }).sort((a,b)=>new Date(a.pickupAt).getTime()-new Date(b.pickupAt).getTime()),[bookings,f]);
 const days=useMemo(()=>{
   if(view==='day')return[anchor];
   if(view==='week'){const m=monday(anchor);return Array.from({length:7},(_,i)=>addDays(m,i));}
   const first=new Date(anchor.getFullYear(),anchor.getMonth(),1);const start=monday(first);
   return Array.from({length:42},(_,i)=>addDays(start,i));
 },[view,anchor]);
 const move=(n:number)=>setAnchor(d=>view==='month'?new Date(d.getFullYear(),d.getMonth()+n,1):addDays(d,view==='week'?7*n:n));
 const assign=async(b:any,driverId:string)=>{try{await api.patch(`/bookings/${b.id}`,{driverId:driverId||null});await load();}catch(e:any){alert(e.response?.data?.error||'Errore assegnazione (possibile conflitto autista)');}};
 const complete=(b:any)=>setConfirm({title:'Completa corsa',message:`Segnare come completata la corsa di ${b.passengerName||''} alle ${romeTime(b.pickupAt)}?`,confirmLabel:'Completa',onConfirm:async()=>{await api.patch(`/bookings/${b.id}`,{status:'COMPLETED'});await load();}});
 const title=view==='month'?anchor.toLocaleDateString('it-IT',{month:'long',year:'numeric'})
   :view==='week'?`Settimana ${monday(anchor).toLocaleDateString('it-IT')} – ${addDays(monday(anchor),6).toLocaleDateString('it-IT')}`
   :anchor.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
 const Card=({b}:{b:any})=>(<div className="bg-white border border-gray-100 rounded-2xl p-3 shadow-sm space-y-2">
   <div className="flex justify-between gap-2"><b className="text-[#11355a]">{romeTime(b.pickupAt)}</b>
   <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${COLORS[b.status]||'bg-gray-100'}`}>{STATUS_LABELS[b.status]||b.status}</span></div>
   <p className="font-bold text-sm truncate">{b.passengerName||'—'} <span className="text-gray-400 font-medium">· {b.passengers} pax{b.externalRef?` · pr. ${b.externalRef}`:''}</span></p>
   <p className="text-xs text-gray-500">{routeLabel(b)}</p>
   {b.agency&&<p className="text-[11px] text-gray-400">{b.agency}</p>}
   {isAdmin&&b.status!=='CANCELLED'&&b.status!=='COMPLETED'&&<div className="flex gap-2">
     <select aria-label="Assegna autista" className="flex-1 min-w-0 border rounded-lg text-xs p-2 bg-white" value={b.driverId||''} onChange={e=>assign(b,e.target.value)}>
       <option value="">Da assegnare</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
     </select>
     {b.status==='ASSIGNED'&&<button title="Completa" onClick={()=>complete(b)} className="p-2 text-emerald-600 bg-emerald-50 rounded-lg"><CheckCircle2 className="h-5 w-5"/></button>}
   </div>}
   {!isAdmin&&b.driver&&<p className="text-xs font-bold text-blue-600">Autista assegnato</p>}
 </div>);
 if(loading)return <div className="flex justify-center h-64 items-center"><Loader2 className="h-10 w-10 animate-spin text-[#11355a]"/></div>;
 return <div className="space-y-5 animate-in fade-in duration-500">
  <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-4">
   <div className="flex flex-wrap items-center justify-between gap-3">
    <div className="flex items-center gap-3"><div className="bg-blue-50 p-2.5 rounded-xl"><CalendarIcon className="h-6 w-6 text-[#11355a]"/></div>
     <div><h2 className="text-2xl font-bold capitalize">{title}</h2><p className="text-sm text-gray-500">Timeline corse con filtri, assegnazione e completamento</p></div></div>
    <div className="flex items-center gap-2">
     {(['day','week','month'] as const).map(v=><Button key={v} variant={view===v?'default':'outline'} className="rounded-xl" onClick={()=>setView(v)}>{v==='day'?'Giorno':v==='week'?'Settimana':'Mese'}</Button>)}
     <Button variant="outline" className="rounded-xl" onClick={()=>setAnchor(new Date())}>Oggi</Button>
     <button aria-label="Precedente" className="p-2 bg-gray-50 rounded-lg" onClick={()=>move(-1)}><ChevronLeft/></button>
     <button aria-label="Successivo" className="p-2 bg-gray-50 rounded-lg" onClick={()=>move(1)}><ChevronRight/></button>
    </div></div>
   <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
    <select aria-label="Stato" className="border rounded-xl p-2.5 bg-white" value={f.status} onChange={e=>setF({...f,status:e.target.value})}><option value="">Tutti gli stati</option>{Object.entries(STATUS_LABELS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
    {isAdmin&&<select aria-label="Autista" className="border rounded-xl p-2.5 bg-white" value={f.driverId} onChange={e=>setF({...f,driverId:e.target.value})}><option value="">Tutti gli autisti</option><option value="none">Da assegnare</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>}
    <input aria-label="Agenzia" placeholder="Agenzia" className="border rounded-xl p-2.5" value={f.agency} onChange={e=>setF({...f,agency:e.target.value})}/>
    <input aria-label="Cerca" placeholder="Nome, telefono o pratica" className="border rounded-xl p-2.5" value={f.q} onChange={e=>setF({...f,q:e.target.value})}/>
   </div></div>

  {view==='day' ? <div className="space-y-2">{Array.from({length:24},(_,h)=>{
      const rows=filtered.filter(b=>romeDate(b.pickupAt)===romeDate(anchor)&&Number(romeTime(b.pickupAt).slice(0,2))===h);
      return <div key={h} className="grid grid-cols-[52px_1fr] gap-3"><div className="text-xs font-black text-gray-400 pt-3">{String(h).padStart(2,'0')}:00</div>
        <div className="min-h-[44px] border-t border-gray-100 py-2 grid md:grid-cols-2 xl:grid-cols-3 gap-3">{rows.map(b=><Card key={b.id} b={b}/>)}</div></div>;})}
    </div>
  : <div className={`grid gap-3 ${view==='week'?'md:grid-cols-7':'md:grid-cols-7'}`}>{days.map(d=>{
      const rows=filtered.filter(b=>romeDate(b.pickupAt)===romeDate(d));
      const outside=view==='month'&&d.getMonth()!==anchor.getMonth();
      return <div key={d.toISOString()} className={`rounded-2xl p-2 space-y-2 min-h-[140px] ${outside?'bg-gray-50 opacity-50':'bg-gray-50/70'}`}>
        <button className="w-full text-left" onClick={()=>{setAnchor(d);setView('day');}}>
          <span className="text-xs font-black uppercase text-gray-500">{d.toLocaleDateString('it-IT',{weekday:'short'})}</span>
          <span className="block text-lg font-black">{d.getDate()}</span>
          <span className="text-[11px] text-gray-400">{rows.length} corse</span></button>
        {(view==='week'?rows:rows.slice(0,3)).map(b=><Card key={b.id} b={b}/>)}
        {view==='month'&&rows.length>3&&<p className="text-xs text-blue-600 font-bold">+ altre {rows.length-3}</p>}
      </div>;})}</div>}
  <ConfirmModal state={confirm} onClose={()=>setConfirm(null)}/>
 </div>;
}
