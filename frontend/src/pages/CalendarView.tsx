import { useEffect, useMemo, useState } from 'react';
import api from '../lib/api';
import { ChevronLeft, ChevronRight, Loader2, CheckCircle2, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { conflictReasons, errorMessage, isDriverConflict } from '../lib/conflict';
import ConfirmModal, { type ConfirmState, STATUS_LABELS, romeDate, romeTime, routeLabel } from '../components/ConfirmModal';

const COLORS:Record<string,string>={CONFIRMED:'bg-amber-100 text-amber-800',ASSIGNED:'bg-blue-100 text-blue-800',COMPLETED:'bg-emerald-100 text-emerald-800',CANCELLED:'bg-red-100 text-red-700'};
const addDays=(d:Date,n:number)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x;};
const monday=(d:Date)=>{const x=new Date(d);const dow=x.getDay();x.setDate(x.getDate()-(dow===0?6:dow-1));return x;};

export default function CalendarView(){
 const isAdmin=sessionStorage.getItem('role')!=='agency';
 const [view,setView]=useState<'day'|'week'|'month'>('day');
 const [anchor,setAnchor]=useState(new Date());
 const [bookings,setBookings]=useState<any[]>([]); const [drivers,setDrivers]=useState<any[]>([]);
 const [loading,setLoading]=useState(true); const [confirm,setConfirm]=useState<ConfirmState>(null);
 const [showFilters,setShowFilters]=useState(false);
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
 const dayRows=useMemo(()=>filtered.filter(b=>romeDate(b.pickupAt)===romeDate(anchor)),[filtered,anchor]);
 const days=useMemo(()=>{
   if(view==='week'){const m=monday(anchor);return Array.from({length:7},(_,i)=>addDays(m,i));}
   if(view==='month'){const first=new Date(anchor.getFullYear(),anchor.getMonth(),1);const start=monday(first);return Array.from({length:42},(_,i)=>addDays(start,i));}
   return[anchor];
 },[view,anchor]);
 const countFor=(d:Date)=>filtered.filter(b=>romeDate(b.pickupAt)===romeDate(d)).length;
 const move=(n:number)=>setAnchor(d=>view==='month'?new Date(d.getFullYear(),d.getMonth()+n,1):addDays(d,view==='week'?7*n:n));
 const assign=async(b:any,driverId:string)=>{try{await api.patch(`/bookings/${b.id}`,{driverId:driverId||null});await load();}catch(e:any){await load();if(isDriverConflict(e)&&driverId){setConfirm({title:'Conflitto assegnazione',message:`${b.passengerName||'Corsa'} alle ${romeTime(b.pickupAt)}:\n${conflictReasons(e).map(r=>'• '+r).join('\n')}\n\nAssegnare comunque a questo autista?`,confirmLabel:'Assegna comunque',onConfirm:async()=>{try{await api.patch(`/bookings/${b.id}`,{driverId,forceConflict:true});await load();}catch(e2:any){alert(errorMessage(e2,'Errore assegnazione'));await load();}}});}else alert(errorMessage(e,'Errore assegnazione'));}};
 const complete=(b:any)=>setConfirm({title:'Completa corsa',message:`Segnare come completata la corsa di ${b.passengerName||''} alle ${romeTime(b.pickupAt)}?`,confirmLabel:'Completa',onConfirm:async()=>{await api.patch(`/bookings/${b.id}`,{status:'COMPLETED'});await load();}});
 const restore=(b:any)=>setConfirm({title:'Ripristina prenotazione',message:`Ripristinare la corsa annullata di ${b.passengerName||''} alle ${romeTime(b.pickupAt)}? Tornerà in Da assegnare, senza autista.`,confirmLabel:'Ripristina',onConfirm:async()=>{try{await api.post(`/bookings/${b.id}/restore`);await load();}catch(e:any){alert(e.response?.data?.error||'Errore nel ripristino');}}});
 const title=view==='month'?anchor.toLocaleDateString('it-IT',{month:'long',year:'numeric'})
   :view==='week'?`Settimana ${monday(anchor).toLocaleDateString('it-IT')} – ${addDays(monday(anchor),6).toLocaleDateString('it-IT')}`
   :anchor.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'});
 const activeFilters=[f.status,f.driverId,f.agency,f.q].filter(Boolean).length;
 if(loading)return <div className="flex justify-center h-64 items-center"><Loader2 className="h-10 w-10 animate-spin text-[#11355a]"/></div>;
 return <div className="space-y-4 max-w-3xl mx-auto animate-in fade-in duration-500">
  <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 space-y-3">
   <div className="flex flex-wrap items-center justify-between gap-3">
    <h2 className="text-xl font-bold capitalize">{title}</h2>
    <div className="flex items-center gap-2">
     {(['day','week','month'] as const).map(v=><Button key={v} size="sm" variant={view===v?'default':'outline'} className="rounded-xl" onClick={()=>setView(v)}>{v==='day'?'Giorno':v==='week'?'Settimana':'Mese'}</Button>)}
     <Button size="sm" variant="outline" className="rounded-xl" onClick={()=>{setAnchor(new Date());setView('day');}}>Oggi</Button>
     <button aria-label="Precedente" className="p-2 bg-gray-50 rounded-lg" onClick={()=>move(-1)}><ChevronLeft className="h-4 w-4"/></button>
     <button aria-label="Successivo" className="p-2 bg-gray-50 rounded-lg" onClick={()=>move(1)}><ChevronRight className="h-4 w-4"/></button>
     <button aria-label="Filtri" className="p-2 bg-gray-50 rounded-lg relative" onClick={()=>setShowFilters(s=>!s)}>
       <SlidersHorizontal className="h-4 w-4"/>
       {activeFilters>0&&<span className="absolute -top-1 -right-1 bg-blue-600 text-white text-[10px] rounded-full px-1">{activeFilters}</span>}
     </button>
    </div></div>
   {showFilters&&<div className="grid sm:grid-cols-2 gap-2 pt-1">
    <select aria-label="Stato" className="border rounded-xl p-2 bg-white text-sm" value={f.status} onChange={e=>setF({...f,status:e.target.value})}><option value="">Tutti gli stati</option>{Object.entries(STATUS_LABELS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
    {isAdmin&&<select aria-label="Autista" className="border rounded-xl p-2 bg-white text-sm" value={f.driverId} onChange={e=>setF({...f,driverId:e.target.value})}><option value="">Tutti gli autisti</option><option value="none">Da assegnare</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>}
    <input aria-label="Agenzia" placeholder="Agenzia" className="border rounded-xl p-2 text-sm" value={f.agency} onChange={e=>setF({...f,agency:e.target.value})}/>
    <input aria-label="Cerca" placeholder="Nome, telefono o pratica" className="border rounded-xl p-2 text-sm" value={f.q} onChange={e=>setF({...f,q:e.target.value})}/>
   </div>}
  </div>

  {view==='day' ? (
   dayRows.length===0
    ? <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center text-gray-500">Nessuna corsa questo giorno.</div>
    : <div className="bg-white rounded-2xl border border-gray-100 divide-y divide-gray-50">
        {dayRows.map(b=><div key={b.id} className="p-3 flex items-center gap-3">
          <b className="text-[#11355a] w-12 shrink-0">{romeTime(b.pickupAt)}</b>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm truncate">{b.passengerName||'—'} <span className="text-gray-400 font-medium">· {b.passengers} pax</span></p>
            <p className="text-xs text-gray-500 truncate">{routeLabel(b)}</p>
          </div>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${COLORS[b.status]||'bg-gray-100'}`}>{STATUS_LABELS[b.status]||b.status}</span>
          {isAdmin&&b.status==='CANCELLED'&&<button onClick={()=>restore(b)} className="px-2 py-1 text-[11px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 rounded-lg shrink-0">Ripristina</button>}
          {isAdmin&&b.status!=='CANCELLED'&&b.status!=='COMPLETED'&&<>
            <select aria-label="Assegna autista" className="border rounded-lg text-xs p-1.5 bg-white max-w-[130px]" value={b.driverId||''} onChange={e=>assign(b,e.target.value)}>
              <option value="">Da assegnare</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            {b.status==='ASSIGNED'&&<button title="Completa" onClick={()=>complete(b)} className="p-1.5 text-emerald-600 bg-emerald-50 rounded-lg shrink-0"><CheckCircle2 className="h-5 w-5"/></button>}
          </>}
        </div>)}
      </div>
  ) : (
   <div className="bg-white rounded-2xl border border-gray-100 p-3">
    <div className="grid grid-cols-7 gap-1.5">
     {days.map(d=>{const n=countFor(d);const outside=view==='month'&&d.getMonth()!==anchor.getMonth();const isToday=romeDate(d)===romeDate(new Date());
      return <button key={d.toISOString()} onClick={()=>{setAnchor(d);setView('day');}}
        className={`rounded-xl p-2 text-center hover:bg-blue-50 ${outside?'opacity-35':''} ${isToday?'ring-2 ring-blue-500':''} ${n>0?'bg-gray-50':''}`}>
        <span className="block text-[10px] font-bold uppercase text-gray-400">{d.toLocaleDateString('it-IT',{weekday:'short'})}</span>
        <span className="block text-base font-black">{d.getDate()}</span>
        <span className={`block text-[11px] ${n>0?'text-blue-600 font-bold':'text-gray-300'}`}>{n>0?`${n} corse`:'—'}</span>
      </button>;})}
    </div>
    <p className="text-xs text-gray-400 mt-2 text-center">Tocca un giorno per vedere le corse.</p>
   </div>
  )}
  <ConfirmModal state={confirm} onClose={()=>setConfirm(null)}/>
 </div>;
}
