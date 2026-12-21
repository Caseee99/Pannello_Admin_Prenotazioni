import { useEffect, useState } from 'react';
import api from '../lib/api';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MapPin, PlusCircle, Loader2, Mail, Euro, ScrollText } from 'lucide-react';
import ConfirmModal, { type ConfirmState } from '../components/ConfirmModal';
import NotificationToggle from '@/components/NotificationToggle';

export default function Settings() {
    const [locations, setLocations] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [smtpStatus, setSmtpStatus] = useState<any>(null);
    const [fares,setFares]=useState<any[]>([]); const [fareForm,setFareForm]=useState({originId:'',destinationId:'',amount:''}); const [health,setHealth]=useState<any>(null); const [confirm,setConfirm]=useState<ConfirmState>(null);

    useEffect(() => {
        loadSettings();
    }, []);

    async function checkSmtp() {
        try {
            const res = await api.get('/bookings/smtp-check');
            setSmtpStatus(res.data);
        } catch (e: any) {
            setSmtpStatus({ error: e.response?.data || e.message });
        }
    }

    async function sendTestEmail() {
        const to = prompt("Inserisci l'email a cui inviare il test:");
        if (!to) return;
        try {
            setSmtpStatus({ message: "Invio in corso..." });
            const res = await api.post('/bookings/test-email', { to });
            setSmtpStatus(res.data);
            alert("Email di test inviata!");
        } catch (e: any) {
            setSmtpStatus({ error: e.response?.data || e.message });
            alert("Errore durante l'invio del test");
        }
    }

    async function loadSettings() {
        try {
            const [locRes,fareRes,healthRes] = await Promise.all([
                api.get('/locations'), api.get('/fares').catch(()=>({data:[]})),
                api.get('/system/health').catch(()=>({data:null}))
            ]);
            setLocations(locRes.data); setFares(fareRes.data||[]); setHealth(healthRes.data);
        } catch (e) {
            console.error("Errore caricamento impostazioni", e);
        } finally {
            setLoading(false);
        }
    }



    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 space-y-4">
                <Loader2 className="h-10 w-10 text-[#11355a] animate-spin" />
                <p className="text-gray-500 font-medium italic">Caricamento in corso...</p>
            </div>
        );
    }

    return (
        <div className="space-y-8">
            <div>
                <h2 className="text-2xl font-bold tracking-tight">Impostazioni Sistema</h2>
                <p className="text-muted-foreground">Gestisci le notifiche del mattino, i punti d'interesse e le tariffe predefinite.</p>
            </div>

            {/* Notifiche del Mattino & PWA */}
            <NotificationToggle />

            <div className="grid gap-6 md:grid-cols-2">
                {/* Locations Settings */}
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2 bg-gray-50 border-b">
                        <CardTitle className="text-lg font-medium flex items-center">
                            <MapPin className="mr-2 h-5 w-5 text-red-500" />
                            Locations (Scali)
                        </CardTitle>
                        <Button size="sm" variant="outline" className="h-8 gap-1" onClick={async () => {
                            const name = prompt("Nome scalo (es. Stazione Centrale):");
                            if (!name) return;
                            const type = prompt("Tipo (HUB, PORT, AIRPORT, CUSTOM):", "CUSTOM");
                            if (!type) return;
                            try {
                                await api.post('/locations', { name, type, active: true });
                                loadSettings();
                            } catch (e) {
                                alert("Errore");
                            }
                        }}>
                            <PlusCircle className="h-4 w-4" /> Nuovo
                        </Button>
                    </CardHeader>
                    <CardContent className="pt-4">
                        <ul className="space-y-3">
                            {locations.map((loc) => (
                                <li key={loc.id} className="flex justify-between items-center text-sm border-b pb-2 last:border-0 last:pb-0">
                                    <div className="font-medium">{loc.name}</div>
                                    <Badge variant="secondary" className="text-xs">{loc.type}</Badge>
                                </li>
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            </div>


            {/* Tariffe */}
            <Card><CardHeader className="bg-gray-50 border-b"><CardTitle className="text-lg font-medium flex items-center"><Euro className="mr-2 h-5 w-5 text-emerald-600"/>Tariffe tratte</CardTitle></CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div className="grid sm:grid-cols-4 gap-3">
                <select aria-label="Partenza tariffa" className="border rounded-xl p-2.5 bg-white" value={fareForm.originId} onChange={e=>setFareForm({...fareForm,originId:e.target.value})}><option value="">Partenza</option>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select>
                <select aria-label="Destinazione tariffa" className="border rounded-xl p-2.5 bg-white" value={fareForm.destinationId} onChange={e=>setFareForm({...fareForm,destinationId:e.target.value})}><option value="">Destinazione</option>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select>
                <input aria-label="Importo tariffa" type="number" min="0" step="0.50" placeholder="€ a tratta" className="border rounded-xl p-2.5" value={fareForm.amount} onChange={e=>setFareForm({...fareForm,amount:e.target.value})}/>
                <Button className="rounded-xl bg-[#11355a] text-white" onClick={async()=>{try{await api.post('/fares',{originId:fareForm.originId,destinationId:fareForm.destinationId,amount:Number(fareForm.amount)});setFareForm({originId:'',destinationId:'',amount:''});loadSettings();}catch(e:any){alert(e.response?.data?.error||'Errore tariffa');}}}>Salva tariffa</Button>
              </div>
              <ul className="divide-y">{fares.map((f:any)=><li key={f.id} className="py-3 flex flex-wrap items-center gap-3 text-sm">
                <span className="flex-1 font-medium">{f.origin?.name} → {f.destination?.name}</span><b>€{Number(f.amount).toFixed(2)}</b>
                <button className="text-blue-600 font-bold" onClick={async()=>{const v=prompt('Nuovo importo €',String(f.amount));if(!v)return;try{await api.patch(`/fares/${f.id}`,{amount:Number(v)});loadSettings();}catch{alert('Errore modifica tariffa');}}}>Modifica</button>
                <button className="text-red-600 font-bold" onClick={()=>setConfirm({title:'Disattiva tariffa',message:`Disattivare ${f.origin?.name} → ${f.destination?.name}?`,confirmLabel:'Disattiva',danger:true,onConfirm:async()=>{await api.delete(`/fares/${f.id}`);loadSettings();}})}>Disattiva</button>
              </li>)}{!fares.length&&<li className="py-4 text-gray-400 text-sm">Nessuna tariffa configurata. Tariffa Gogò Dashboard: €18 fino a 4 pax, €23 per 6–7 pax.</li>}</ul>
            </CardContent></Card>

            {/* Audit recente */}
            <Card><CardHeader className="bg-gray-50 border-b"><CardTitle className="text-lg font-medium flex items-center"><ScrollText className="mr-2 h-5 w-5 text-purple-600"/>Audit recente</CardTitle></CardHeader>
            <CardContent className="pt-4 space-y-2 text-sm">
              <p className="text-xs text-gray-400">Ultime modifiche da avvio backend (in memoria, senza dati personali). Storico permanente: richiede tabella AuditLog con migrazione separata approvata.</p>
              {(health?.audit||[]).slice(0,15).map((a:any,i:number)=><div key={i} className="flex gap-3 border-b pb-2"><span className="text-gray-400">{new Date(a.at).toLocaleString('it-IT')}</span><b>{a.action}</b><span className="flex-1 truncate">{a.path}</span><span>{a.actorRole} · {a.statusCode}</span></div>)}
              {!health?.audit?.length&&<p className="text-gray-400">Nessun evento registrato da avvio backend.</p>}
            </CardContent></Card>

            {/* Email Diagnostics */}
            <Card>
                <CardHeader className="bg-gray-50 border-b">
                    <CardTitle className="text-lg font-medium flex items-center">
                        <Mail className="mr-2 h-5 w-5 text-blue-600" />
                        Diagnostica Email (SMTP)
                    </CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-4">
                    <div className="flex items-center gap-4">
                        <Button variant="outline" onClick={checkSmtp}>Verifica Configurazione</Button>
                        <Button variant="outline" onClick={sendTestEmail}>Invia Email di Test</Button>
                    </div>
                    {smtpStatus && (
                        <div className="p-4 bg-gray-50 rounded-lg text-xs font-mono whitespace-pre-wrap border overflow-auto max-h-64">
                            {JSON.stringify(smtpStatus, null, 2)}
                        </div>
                    )}
                </CardContent>
            </Card>
            <ConfirmModal state={confirm} onClose={()=>setConfirm(null)}/>
        </div>
    );
}
