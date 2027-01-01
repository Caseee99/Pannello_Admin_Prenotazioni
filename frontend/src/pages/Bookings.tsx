// Deploy trigger: updated UI and responsive filters
import React, { useEffect, useState, useMemo, useRef } from 'react';
import api from '../lib/api';
import { X, Car, Plus, Edit2, Info, Search, Loader2, FileDown, Download, CheckSquare, Square, ChevronLeft, ChevronRight, Users, TrendingUp, Euro, AlertTriangle, Send, ChevronDown, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ConfirmModal, { type ConfirmState } from '../components/ConfirmModal';
import { conflictReasons, errorMessage, isDriverConflict, skippedLabel } from '../lib/conflict';

const COUNTRY_CODES = [
    { code: '+39', name: 'Italia', flag: '🇮🇹' },
    { code: '+1', name: 'Stati Uniti / Canada', flag: '🇺🇸' },
    { code: '+44', name: 'Regno Unito', flag: '🇬🇧' },
    { code: '+33', name: 'Francia', flag: '🇫🇷' },
    { code: '+49', name: 'Germania', flag: '🇩🇪' },
    { code: '+34', name: 'Spagna', flag: '🇪🇸' },
    { code: '+41', name: 'Svizzera', flag: '🇨🇭' },
    { code: '+43', name: 'Austria', flag: '🇦🇹' },
    { code: '+32', name: 'Belgio', flag: '🇧🇪' },
    { code: '+31', name: 'Paesi Bassi', flag: '🇳🇱' },
    { code: '+40', name: 'Romania', flag: '🇷🇴' },
    { code: '+48', name: 'Polonia', flag: '🇵🇱' },
    { code: '+355', name: 'Albania', flag: '🇦🇱' },
    { code: '+373', name: 'Moldavia', flag: '🇲🇩' },
    { code: '+380', name: 'Ucraina', flag: '🇺🇦' },
    { code: '+30', name: 'Grecia', flag: '🇬🇷' },
    { code: '+351', name: 'Portogallo', flag: '🇵🇹' },
    { code: '+356', name: 'Malta', flag: '🇲🇹' },
    { code: '+353', name: 'Irlanda', flag: '🇮🇪' },
    { code: '+385', name: 'Croazia', flag: '🇭🇷' },
    { code: '+90', name: 'Turchia', flag: '🇹🇷' },
    { code: '+971', name: 'Emirati Arabi Uniti', flag: '🇦🇪' },
    { code: '+966', name: 'Arabia Saudita', flag: '🇸🇦' },
    { code: '+55', name: 'Brasile', flag: '🇧🇷' },
    { code: '+52', name: 'Messico', flag: '🇲🇽' },
    { code: '+54', name: 'Argentina', flag: '🇦🇷' },
    { code: '+61', name: 'Australia', flag: '🇦🇺' },
    { code: '+81', name: 'Giappone', flag: '🇯🇵' },
    { code: '+86', name: 'Cina', flag: '🇨🇳' },
    { code: '+91', name: 'India', flag: '🇮🇳' },
    { code: '+20', name: 'Egitto', flag: '🇪🇬' }
];

export default function Bookings() {
    const [bookings, setBookings] = useState<any[]>([]);
    const [drivers, setDrivers] = useState<any[]>([]);
    const [locations, setLocations] = useState<any[]>([]);
    const [partnerAgencies, setPartnerAgencies] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    // Filtri Rapidi e Mobile
    const [quickDateFilter, setQuickDateFilter] = useState('MONTH');
    const [selectedMonth, setSelectedMonth] = useState(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    });
    const [showFiltersMobile, setShowFiltersMobile] = useState(false);

    const monthOptions = useMemo(() => {
        const options = [];
        const today = new Date();
        for (let i = -24; i <= 24; i++) {
            const d = new Date(today.getFullYear(), today.getMonth() + i, 1);
            const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            const label = d.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
            options.push({ value: val, label: label.charAt(0).toUpperCase() + label.slice(1) });
        }
        return options;
    }, []);

    const navigateMonth = (direction: 1 | -1) => {
        const [year, month] = selectedMonth.split('-').map(Number);
        let newDate = new Date(year, month - 1 + direction, 1);
        setSelectedMonth(`${newDate.getFullYear()}-${String(newDate.getMonth() + 1).padStart(2, '0')}`);
        setQuickDateFilter('MONTH');
    };

    // Filtri
    const [filters, setFilters] = useState<{
        status: string[];
        driverId: string;
        originId: string;
        startDate: string;
        endDate: string;
        passengerName: string;
    }>({
        status: [],
        driverId: '',
        originId: '',
        startDate: '',
        endDate: '',
        passengerName: ''
    });
    const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
    const statusDropdownRef = useRef<HTMLDivElement>(null);

    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [confirm,setConfirm]=useState<ConfirmState>(null); const [bulkDriverId,setBulkDriverId]=useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const ITEMS_PER_PAGE = 15;

    const [showAddModal, setShowAddModal] = useState(false);
    const [showDetailModal, setShowDetailModal] = useState(false);
    const [selectedBooking, setSelectedBooking] = useState<any>(null);
    const [editingBooking, setEditingBooking] = useState<any>(null);
    const [duplicateWarning, setDuplicateWarning] = useState<any | null>(null);
    const [showSendModal, setShowSendModal] = useState(false);
    const [sendModalBooking, setSendModalBooking] = useState<any>(null);
    const [selectedDriverIdForSend, setSelectedDriverIdForSend] = useState('');
    const [sendingEmail, setSendingEmail] = useState(false);
    const [isCheckingDuplicate, setIsCheckingDuplicate] = useState(false);
    const [showImportModal,setShowImportModal]=useState(false);
    const [importText,setImportText]=useState(''); const [importPreview,setImportPreview]=useState<any>(null);
    const [importBusy,setImportBusy]=useState(false); const [importForce,setImportForce]=useState(false);
    const [importResolved,setImportResolved]=useState(false); const [groupContacts,setGroupContacts]=useState('');
    const analyzeImport=async(file?:File)=>{
      setImportBusy(true);
      try{ let payload:any={text:importText};
        if(file){ const buf=await file.arrayBuffer(); let bin=''; const bytes=new Uint8Array(buf);
          for(let i=0;i<bytes.length;i+=8192) bin+=String.fromCharCode(...bytes.subarray(i,i+8192));
          payload=file.name.toLowerCase().endsWith('.pdf')?{pdfBase64:btoa(bin)}:{text:new TextDecoder().decode(buf)}; }
        const r=await api.post('/bookings/import/gogo/preview',payload); setImportPreview(r.data); setImportResolved(false); setImportForce(false);
      }catch(e:any){alert(e.response?.data?.error||'Analisi PDF non riuscita: incolla il testo del PDF');}
      finally{setImportBusy(false);} };
    const confirmImport=async()=>{ if(!importPreview) return; setImportBusy(true);
      try{ await api.post('/bookings/import/gogo/confirm',{...importPreview,groupContacts,force:importForce,discrepanciesResolved:importResolved});
        setShowImportModal(false); setImportPreview(null); setImportText(''); setGroupContacts(''); fetchData();
        alert('Importazione completata: andata/ritorno collegati dalla pratica.');
      }catch(e:any){alert(e.response?.data?.error||'Importazione non riuscita');}
      finally{setImportBusy(false);} };
    const [formData, setFormData] = useState({
        pickupDate: '',
        pickupTime: '',
        agencyId: '',
        agency: '',
        passengers: 1,
        price: '',
        passengerName: '',
        passengerPhone: '',
        notes: '', externalRef: '',
        originId: '',
        destinationId: '',
        originRaw: '',
        destinationRaw: '',
        isRoundTrip: false,
        returnDate: '',
        returnTime: ''
    });

    const [phonePrefix, setPhonePrefix] = useState('+39');
    const [phoneInput, setPhoneInput] = useState('');

    const parsePhoneNumber = (phone: string) => {
        if (!phone) return { prefix: '+39', number: '' };
        const trimmed = phone.trim();
        let target = trimmed;
        if (trimmed.startsWith('00')) {
            target = '+' + trimmed.slice(2);
        }
        if (target.startsWith('+')) {
            const sortedCodes = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length);
            const match = sortedCodes.find(c => target.startsWith(c.code));
            if (match) {
                return {
                    prefix: match.code,
                    number: target.slice(match.code.length).trim()
                };
            }
            const m = target.match(/^\+(\d+)/);
            if (m) {
                const code = '+' + m[1];
                return {
                    prefix: code,
                    number: target.slice(code.length).trim()
                };
            }
        }
        return { prefix: '+39', number: trimmed };
    };

    const handlePhoneChange = (inputVal: string, prefixVal: string = phonePrefix) => {
        let cleanVal = inputVal;
        let newPrefix = prefixVal;

        if (cleanVal.trim().startsWith('00')) {
            cleanVal = '+' + cleanVal.trim().slice(2);
        }
        if (cleanVal.trim().startsWith('+')) {
            const sortedCodes = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length);
            const match = sortedCodes.find(c => cleanVal.trim().startsWith(c.code));
            if (match) {
                newPrefix = match.code;
                cleanVal = cleanVal.trim().slice(match.code.length).trim();
            } else {
                const m = cleanVal.trim().match(/^\+(\d+)/);
                if (m) {
                    newPrefix = '+' + m[1];
                    cleanVal = cleanVal.trim().slice(newPrefix.length).trim();
                }
            }
        }

        const digitsOnly = cleanVal.replace(/\D/g, '');
        setPhonePrefix(newPrefix);
        setPhoneInput(digitsOnly);

        const combined = `${newPrefix}${digitsOnly}`;
        setFormData(prev => ({ ...prev, passengerPhone: combined }));
    };

    const getPassengerWhatsAppLink = (booking: any) => {
        if (!booking || !booking.passengerPhone) return '#';
        let phone = booking.passengerPhone.trim();
        let cleanPhone = phone.replace(/\D/g, '');
        if (!phone.startsWith('+') && !phone.startsWith('00')) {
            if (cleanPhone.startsWith('3') && cleanPhone.length === 10) {
                cleanPhone = '39' + cleanPhone;
            }
        }
        const message = `Gentile ${booking.passengerName || ''}, La contattiamo in merito alla Sua prenotazione del ${new Date(booking.pickupAt).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit' })} alle ore ${new Date(booking.pickupAt).toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' })}. Dettagli del servizio: da ${booking.origin?.name || booking.originRaw || ''} a ${booking.destination?.name || booking.destinationRaw || ''} per ${booking.passengers || 1} pax. Le chiediamo gentilmente di confermare la correttezza dei dati. Restiamo a Sua disposizione.`;
        return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
    };

    const role = typeof window !== 'undefined' ? sessionStorage.getItem('role') : null;
    const isAgency = role === 'agency';
    const agencyName = typeof window !== 'undefined' ? sessionStorage.getItem('agencyName') || '' : '';

    const fetchData = async (silent = false) => {
        try {
            if (!silent) setLoading(true);

            const params: any = {};
            if (filters.status && filters.status.length > 0) params.status = filters.status.join(',');
            if (filters.driverId) params.driverId = filters.driverId;
            if (filters.originId) params.originId = filters.originId;
            if (filters.passengerName) params.passengerName = filters.passengerName;

            let start = filters.startDate;
            let end = filters.endDate;

            if (!start && !end && quickDateFilter !== 'ALL') {
                const today = new Date();
                const year = today.getFullYear();
                const month = today.getMonth();
                const day = today.getDate();

                if (quickDateFilter === 'MONTH') {
                    const [selYear, selMonth] = selectedMonth.split('-');
                    start = `${selYear}-${selMonth}-01`;
                    end = new Date(Number(selYear), Number(selMonth), 0).toLocaleDateString('en-CA');
                } else if (quickDateFilter === 'TODAY') {
                    start = today.toLocaleDateString('en-CA');
                    end = start;
                } else if (quickDateFilter === 'TOMORROW') {
                    const tmr = new Date(year, month, day + 1);
                    start = tmr.toLocaleDateString('en-CA');
                    end = start;
                } else if (quickDateFilter === 'NEXT_7_DAYS') {
                    start = today.toLocaleDateString('en-CA');
                    const next7 = new Date(year, month, day + 7);
                    end = next7.toLocaleDateString('en-CA');
                } else if (quickDateFilter === 'PAST') {
                    const yesterday = new Date(year, month, day - 1);
                    end = yesterday.toLocaleDateString('en-CA');
                }
            }

            if (start) params.startDate = start;
            if (end) params.endDate = end;

            const fetchTasks: Promise<any>[] = [
                api.get('/bookings', { params }),
                api.get('/locations')
            ];

            // Solo admin carica tutto il resto
            if (!isAgency) {
                fetchTasks.push(api.get('/drivers'));
                fetchTasks.push(api.get('/agencies'));
            }

            const results = await Promise.allSettled(fetchTasks);

            const bookingsRes = results[0];
            const locationsRes = results[1];

            if (bookingsRes?.status === 'fulfilled') setBookings(bookingsRes.value.data);
            if (locationsRes?.status === 'fulfilled') setLocations(locationsRes.value.data.filter((l: any) => l.active));

            if (!isAgency) {
                const driversRes = results[2];
                const agenciesRes = results[3];
                if (driversRes?.status === 'fulfilled') setDrivers(driversRes.value.data.filter((d: any) => d.active));
                if (agenciesRes?.status === 'fulfilled') setPartnerAgencies(agenciesRes.value.data.filter((a: any) => a.active));
            }
        } catch (e) {
            console.error(e);
        } finally {
            if (!silent) setLoading(false);
        }
    };

    const handleAddClick = () => {
        setEditingBooking(null);
        setFormData({
            pickupDate: '', pickupTime: '', agencyId: '', agency: isAgency ? agencyName : '', passengers: 1, price: '',
            passengerName: '', passengerPhone: '', notes: '', externalRef: '',
            originId: '', destinationId: '', originRaw: '', destinationRaw: '',
            isRoundTrip: false, returnDate: '', returnTime: ''
        });
        setPhonePrefix('+39');
        setPhoneInput('');
        setShowAddModal(true);
    };

    const handleEditClick = (b: any) => {
        const pickupAt = new Date(b.pickupAt);
        const matchedAgency = partnerAgencies.find(a => a.name === b.agency);

        // Converte l'ora UTC dal DB in ora di Roma per pre-popolare il form
        const romeDate = pickupAt.toLocaleDateString('en-CA', { timeZone: 'Europe/Rome' }); // YYYY-MM-DD
        const romeTime = pickupAt.toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });

        setEditingBooking(b);
        setFormData({
            pickupDate: romeDate,
            pickupTime: romeTime,
            agencyId: isAgency ? (b.agencyId || '') : (matchedAgency ? matchedAgency.id : (b.agency ? 'OTHER' : '')),
            agency: b.agency || (isAgency ? agencyName : '') || '',
            passengers: b.passengers || 1,
            price: b.price || '',
            passengerName: b.passengerName || '',
            passengerPhone: b.passengerPhone || '',
            notes: b.notes || '', externalRef: b.externalRef || '',
            originId: b.originId || (b.originRaw ? 'OTHER' : ''),
            destinationId: b.destinationId || (b.destinationRaw ? 'OTHER' : ''),
            originRaw: b.originRaw || '',
            destinationRaw: b.destinationRaw || '',
            isRoundTrip: false,
            returnDate: '',
            returnTime: ''
        });
        const parsed = parsePhoneNumber(b.passengerPhone || '');
        setPhonePrefix(parsed.prefix);
        setPhoneInput(parsed.number);
        setShowAddModal(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            // Invia stringa ISO naive (senza Z) così il backend la interpreta come ora di Roma
            const pickupAt = `${formData.pickupDate}T${formData.pickupTime}:00`;

            // Risolvi correttamente il nome agenzia dall'ID selezionato
            let resolvedAgencyName = formData.agency;
            let resolvedAgencyId: string | null = null;

            if (isAgency) {
                // Se è un'agenzia, usa sempre i suoi dati (o quelli originali presi da editingBooking)
                resolvedAgencyName = formData.agency || agencyName;
                resolvedAgencyId = formData.agencyId || null;
            } else if (formData.agencyId === 'OTHER') {
                // Inserimento manuale: usa il testo scritto, nessun ID
                resolvedAgencyName = formData.agency;
                resolvedAgencyId = null;
            } else if (formData.agencyId) {
                // Agenzia selezionata dal dropdown: recupera il nome dalla lista
                const found = partnerAgencies.find(a => a.id === formData.agencyId);
                resolvedAgencyName = found ? found.name : formData.agency;
                resolvedAgencyId = formData.agencyId;
            } else {
                // Nessuna agenzia selezionata (privato)
                resolvedAgencyName = formData.agency || '';
                resolvedAgencyId = null;
            }

            const payload = {
                ...formData,
                pickupAt,
                agency: resolvedAgencyName,
                agencyId: resolvedAgencyId,
                originId: formData.originId === 'OTHER' ? null : (formData.originId || null),
                destinationId: formData.destinationId === 'OTHER' ? null : (formData.destinationId || null),
            };

            let stage: string = 'main';
            const doSave = async (forceConflict: boolean, onlyReturn = false) => {
                if (editingBooking) {
                    await api.patch(`/bookings/${editingBooking.id}`, { ...payload, forceConflict });
                } else {
                    if (!onlyReturn) await api.post('/bookings', { ...payload, forceConflict });
                    if (formData.isRoundTrip && formData.returnDate && formData.returnTime) {
                        stage = 'return';
                        const returnAt = `${formData.returnDate}T${formData.returnTime}:00`;
                        const returnPayload = {
                            ...payload,
                            pickupAt: returnAt,
                            originId: payload.destinationId,
                            destinationId: payload.originId,
                            originRaw: payload.destinationRaw,
                            destinationRaw: payload.originRaw,
                            isRoundTrip: false,
                            notes: `[RITORNO] ${payload.notes || ''}`.trim()
                        };
                        await api.post('/bookings', { ...returnPayload, forceConflict });
                    }
                }
                setShowAddModal(false);
                fetchData();
            };
            try {
                await doSave(false);
            } catch (e: any) {
                if (isDriverConflict(e)) {
                    const onlyReturn = stage === 'return';
                    setConfirm({ title: 'Conflitto assegnazione', message: `${conflictReasons(e).map(r => '• ' + r).join('\n')}\n\nSalvare comunque forzando il conflitto?`, confirmLabel: 'Salva comunque', onConfirm: async () => {
                        try { await doSave(true, onlyReturn); }
                        catch (e2: any) { alert(`Errore nel salvataggio della prenotazione: ${errorMessage(e2, 'Errore sconosciuto')}`); }
                    } });
                } else {
                    alert(`Errore nel salvataggio della prenotazione: ${errorMessage(e, 'Errore sconosciuto')}`);
                }
            }
        } catch (e: any) {
            console.error(e);
            alert(`Errore nel salvataggio della prenotazione: ${errorMessage(e, 'Errore sconosciuto')}`);
        }
    };



    const handleShowDetail = (b: any) => {
        setSelectedBooking(b);
        setShowDetailModal(true);
    };

    const handleComplete = (b: any) => setConfirm({title:'Completa corsa',message:`Segnare come COMPLETATA la corsa di ${b.passengerName||''}?`,confirmLabel:'Completa',onConfirm:async()=>{
        try{await api.patch(`/bookings/${b.id}`,{status:'COMPLETED'});fetchData(true);}catch{alert('Errore aggiornamento stato');}}});

    useEffect(() => {
        fetchData(true);
        setCurrentPage(1); // Reset alla prima pagina quando cambiano i filtri rapidi
    }, [quickDateFilter, selectedMonth]);

    const handleSearch = () => {
        // La ricerca ora è reattiva tramite useEffect su [bookings, filters]
        // ma manteniamo il pulsante per "scatenare" il refresh se servisse
        fetchData(true);
    };

    const handleSendClick = (b: any) => {
        setSendModalBooking(b);
        setSelectedDriverIdForSend(b.driverId || '');
        setShowSendModal(true);
    };

    const getDriverWhatsAppLink = (booking: any, driver: any) => {
        if (!driver || !driver.phone) return '#';
        const formattedDate = new Date(booking.pickupAt).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit' });
        const formattedTime = new Date(booking.pickupAt).toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });
        const originName = booking.origin?.name || booking.originRaw || 'Non specificato';
        const destName = booking.destination?.name || booking.destinationRaw || 'Non specificato';
        
        const message = `Ciao ${driver.name}, ti giro i dettagli per la corsa:
📅 Data/Ora: ${formattedDate} alle ore ${formattedTime}
📍 Partenza: ${originName}
🏁 Destinazione: ${destName}
👤 Passeggero: ${booking.passengerName || 'N/D'} (tel: ${booking.passengerPhone || 'N/D'})
👥 Pax: ${booking.passengers || 1}
📝 Note: ${booking.notes || 'Nessuna'}
💰 Prezzo: €${booking.price ? Number(booking.price).toFixed(0) : '0'}

Facci sapere se è tutto confermato, grazie!`;

        const cleanPhone = driver.phone.replace(/\D/g, '');
        const finalPhone = cleanPhone.startsWith('3') && cleanPhone.length === 10 ? '39' + cleanPhone : cleanPhone;
        
        return `https://wa.me/${finalPhone}?text=${encodeURIComponent(message)}`;
    };

    const handleSendEmail = async () => {
        if (!sendModalBooking) return;
        if (!selectedDriverIdForSend) {
            alert('Seleziona un autista per inviare l\'email.');
            return;
        }

        const selectedDriver = drivers.find(d => d.id === selectedDriverIdForSend);
        if (!selectedDriver) {
            alert('Autista non trovato.');
            return;
        }

        if (!selectedDriver.email) {
            alert(`L'autista selezionato (${selectedDriver.name}) non ha un indirizzo email configurato.`);
            return;
        }

        setSendingEmail(true);
        try {
            await api.post(`/bookings/${sendModalBooking.id}/send-manual-notification`, {
                driverId: selectedDriverIdForSend
            });

            if (sendModalBooking.driverId === selectedDriverIdForSend) {
                setBookings(prev => prev.map(book =>
                    book.id === sendModalBooking.id ? { ...book, driverNotified: true } : book
                ));
                if (selectedBooking && selectedBooking.id === sendModalBooking.id) {
                    setSelectedBooking((prev: any) => ({ ...prev, driverNotified: true }));
                }
            }
            alert('Email inviata con successo all\'autista.');
            setShowSendModal(false);
        } catch (error: any) {
            console.error('Errore nell\'invio dell\'email:', error);
            const msg = error.response?.data?.message || error.message || 'Errore sconosciuto';
            alert(`Errore nell'invio dell'email: ${msg}`);
        } finally {
            setSendingEmail(false);
        }
    };

    const cancelBooking = (id: string) => setConfirm({title:'Annulla prenotazione',message:'Annullare questa prenotazione? Resterà visibile come annullata.',confirmLabel:'Annulla corsa',danger:true,onConfirm:async()=>{
        try{await api.delete(`/bookings/${id}`);fetchData();}catch{alert('Errore nella cancellazione');}}});
    const restoreBooking = (id: string) => setConfirm({title:'Ripristina prenotazione',message:'Ripristinare questa corsa annullata? Tornerà in Da assegnare, senza autista, con gli stessi orari e dati.',confirmLabel:'Ripristina',onConfirm:async()=>{
        try{await api.post(`/bookings/${id}/restore`);fetchData(true);}catch(e:any){alert(e.response?.data?.error||'Errore nel ripristino');}}});
    const assignDriver=async(b:any,driverId:string)=>{
        const selectedDriver=drivers.find((d:any)=>d.id===driverId);
        setBookings((prev:any[])=>prev.map((book:any)=>book.id===b.id?{...book,driverId:driverId||null,driver:selectedDriver||null,status:driverId?'ASSIGNED':'CONFIRMED'}:book));
        try{await api.patch(`/bookings/${b.id}`,{driverId:driverId||null});fetchData(true);}
        catch(e:any){fetchData(true);
          if(isDriverConflict(e)&&driverId){
            setConfirm({title:'Conflitto assegnazione',message:`${b.passengerName||'Corsa'}:\n${conflictReasons(e).map(r=>'• '+r).join('\n')}\n\nAssegnare comunque a ${selectedDriver?.name||'questo autista'}?`,confirmLabel:'Assegna comunque',onConfirm:async()=>{
              try{await api.patch(`/bookings/${b.id}`,{driverId,forceConflict:true});fetchData(true);}
              catch(e2:any){alert(errorMessage(e2,'Errore assegnazione'));fetchData(true);}}});
          }else alert(errorMessage(e,'Errore assegnazione'));
        }
    };
    const bulkAction=(action:string)=>{
        const labels:any={assign:'assegnare',unassign:'rimuovere l\'autista da',complete:'completare',cancel:'annullare',restore:'ripristinare'};
        if(action==='assign'&&!bulkDriverId){alert('Seleziona un autista per l\'azione bulk');return;}
        setConfirm({title:'Azione su più corse',message:`Vuoi ${labels[action]} ${selectedIds.length} corse selezionate? Le righe in conflitto verranno segnalate con il motivo e potrai confermare l'assegnazione forzata.`,confirmLabel:'Esegui',danger:action==='cancel',onConfirm:async()=>{
          try{const r=await api.post('/bookings/bulk',{ids:selectedIds,action,driverId:bulkDriverId||undefined});
            const skipped=r.data.skipped||[];
            const conflictSkipped=action==='assign'?skipped.filter((x:any)=>x.conflicts?.length):[];
            const otherSkipped=skipped.filter((x:any)=>!conflictSkipped.includes(x));
            fetchData(true);
            if(conflictSkipped.length){
              // setTimeout: la modale corrente si chiude dopo onConfirm, poi apriamo quella di override.
              setTimeout(()=>setConfirm({title:'Conflitti in assegnazione bulk',message:`${r.data.updatedCount} aggiornate.${otherSkipped.length?'\nSaltate:\n'+otherSkipped.map((x:any)=>'• '+skippedLabel(x)).join('\n'):''}\n\nIn conflitto (${conflictSkipped.length}):\n${conflictSkipped.map((x:any)=>'• '+skippedLabel(x)).join('\n')}\n\nAssegnare comunque queste corse all'autista selezionato?`,confirmLabel:'Assegna comunque',onConfirm:async()=>{
                try{const r2=await api.post('/bookings/bulk',{ids:conflictSkipped.map((x:any)=>x.id),action:'assign',driverId:bulkDriverId,forceConflict:true});
                  alert(`Bulk forzata: ${r2.data.updatedCount} aggiornate, ${r2.data.skippedCount} saltate${r2.data.skipped?.length?'\n'+r2.data.skipped.map((x:any)=>'• '+skippedLabel(x)).join('\n'):''}`);
                  setSelectedIds([]);fetchData(true);
                }catch(e2:any){alert(errorMessage(e2,'Errore azione bulk'));fetchData(true);}}}),0);
            }else{
              alert(`Bulk: ${r.data.updatedCount} aggiornate, ${r.data.skippedCount} saltate${skipped.length?'\n'+skipped.map((x:any)=>'• '+skippedLabel(x)).join('\n'):''}`);
              setSelectedIds([]);
            }
          }catch(e:any){alert(errorMessage(e,'Errore azione bulk'));}}});
    };

    const handleExport = async (format: 'excel' | 'pdf') => {
        try {
            const response = await api.post('/bookings/export', {
                ids: selectedIds,
                format,
                ...filters
            }, { responseType: 'blob' });

            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `prenotazioni.${format === 'excel' ? 'xlsx' : 'pdf'}`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (e) {
            console.error(e);
            alert('Errore durante l\'esportazione');
        }
    };

    const toggleSelectAll = () => {
        if (selectedIds.length === bookings.length) {
            setSelectedIds([]);
        } else {
            setSelectedIds(bookings.map(b => b.id));
        }
    };

    const toggleSelectOne = (id: string) => {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        );
    };

    useEffect(() => {
        fetchData();
    }, []);

    // Chiudi il dropdown stato quando si clicca fuori
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (statusDropdownRef.current && !statusDropdownRef.current.contains(e.target as Node)) {
                setStatusDropdownOpen(false);
            }
        };
        if (statusDropdownOpen) document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [statusDropdownOpen]);

    useEffect(() => {
        // Controllo se dobbiamo aprire il modale in automatico (es. da Dashboard)
        const params = new URLSearchParams(window.location.search);
        if (params.get('openModal') === 'true') {
            handleAddClick();
            // Pulisco l'URL per evitare riaperture indesiderate al refresh
            window.history.replaceState({}, '', window.location.pathname);
        }

        const detailId = params.get('openDetail');
        if (detailId && bookings.length > 0) {
            const found = bookings.find(b => b.id === detailId);
            if (found) {
                handleShowDetail(found);
            }
            window.history.replaceState({}, '', window.location.pathname);
        }
    }, [bookings]);

    useEffect(() => {
        if (!showAddModal) {
            setDuplicateWarning(null);
            setIsCheckingDuplicate(false);
        }
    }, [showAddModal]);

    useEffect(() => {
        // Se non abbiamo la data o mancano sia nome che telefono, resettiamo il warning ed usciamo
        if (!formData.pickupDate || (!formData.passengerName && !formData.passengerPhone)) {
            setDuplicateWarning(null);
            return;
        }

        const delayDebounceFn = setTimeout(async () => {
            setIsCheckingDuplicate(true);
            try {
                const res = await api.get('/bookings/check-duplicate', {
                    params: {
                        passengerName: formData.passengerName,
                        passengerPhone: formData.passengerPhone,
                        pickupDate: formData.pickupDate,
                        bookingId: editingBooking?.id || null
                    }
                });
                if (res.data.duplicate) {
                    setDuplicateWarning(res.data.booking);
                } else {
                    setDuplicateWarning(null);
                }
            } catch (err) {
                console.error("Errore nel controllo duplicati:", err);
            } finally {
                setIsCheckingDuplicate(false);
            }
        }, 500);

        return () => clearTimeout(delayDebounceFn);
    }, [formData.pickupDate, formData.passengerName, formData.passengerPhone, editingBooking]);

    const STATUS_COLORS: Record<string, string> = {
        CONFIRMED: 'bg-amber-100 text-amber-800 border-amber-300',
        ASSIGNED: 'bg-[#2a9d8f]/10 text-[#2a9d8f] border-[#2a9d8f]/20',
        COMPLETED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        CANCELLED: 'bg-red-100 text-red-800 border-red-200',
    };

    const STATUS_LABELS: Record<string, string> = {
        CONFIRMED: 'Da assegnare',
        ASSIGNED: 'Assegnata',
        COMPLETED: 'Completata',
        CANCELLED: 'Annullata',
    };

    if (loading) return (
        <div className="flex flex-col items-center justify-center p-20 space-y-4">
            <Loader2 className="h-12 w-12 text-[#11355a] animate-spin" />
            <p className="text-gray-500 font-medium">Caricamento in corso...</p>
        </div>
    );

    // Paginazione
    const totalPages = Math.ceil(bookings.length / ITEMS_PER_PAGE);
    const paginatedBookings = bookings.slice(
        (currentPage - 1) * ITEMS_PER_PAGE,
        currentPage * ITEMS_PER_PAGE
    );

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-3xl font-bold tracking-tight text-gray-900 dark:text-white">
                        {isAgency ? 'Le mie Prenotazioni' : 'Gestione Prenotazioni'}
                    </h2>
                    <p className="text-gray-500 mt-1">
                        {isAgency
                            ? 'Inserisci e controlla le prenotazioni della tua agenzia.'
                            : 'Inserisci e gestisci le prenotazioni manuali e assegna gli autisti.'}
                    </p>
                </div>
                <div className="flex gap-2">{!isAgency&&<Button onClick={()=>setShowImportModal(true)} variant="outline" className="rounded-xl h-11 px-5"><FileDown className="mr-2 h-5 w-5"/> Importa PDF Gogò</Button>}
                <Button onClick={handleAddClick} className="bg-[#11355a] hover:bg-[#11355a]/90 text-white rounded-xl h-11 px-6 shadow-sm">
                    <Plus className="mr-2 h-5 w-5" /> Nuova Prenotazione
                </Button></div>
            </div>

            <div className="space-y-6">

                {/* Quick Filters e Controlli Mobile */}
                <div className="flex flex-col gap-4">
                    {/* Filtri Data (Mese + Rapidi) */}
                    <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                        {/* Selector Mese */}
                        <div className={`flex items-center bg-white rounded-full border shadow-sm p-1 transition-all ${quickDateFilter === 'MONTH' ? 'border-[#11355a] ring-1 ring-[#11355a]/10' : 'border-gray-200'}`}>
                            <button
                                onClick={(e) => { e.preventDefault(); navigateMonth(-1); }}
                                title="Mese precedente"
                                className="p-1.5 text-gray-400 hover:text-[#11355a] hover:bg-gray-50 rounded-full transition-colors"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>

                            <select
                                title="Seleziona mese"
                                className="appearance-none bg-transparent font-bold text-sm text-[#11355a] px-2 focus:outline-none text-center cursor-pointer min-w-[130px]"
                                value={selectedMonth}
                                onChange={(e) => {
                                    setSelectedMonth(e.target.value);
                                    setQuickDateFilter('MONTH');
                                }}
                            >
                                {monthOptions.map(opt => (
                                    <option key={opt.value} value={opt.value} className="bg-white text-gray-800">{opt.label}</option>
                                ))}
                            </select>

                            <button
                                onClick={(e) => { e.preventDefault(); navigateMonth(1); }}
                                title="Mese successivo"
                                className="p-1.5 text-gray-400 hover:text-[#11355a] hover:bg-gray-50 rounded-full transition-colors"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Quick Filters Pills */}
                        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar flex-1 sm:justify-end w-full sm:w-auto">
                            {['MONTH', 'TODAY', 'TOMORROW', 'PAST', 'ALL', 'NEXT_7_DAYS'].map(f => {
                                const labels = { MONTH: 'Mese', TODAY: 'Oggi', TOMORROW: 'Domani', PAST: 'Passate', ALL: 'Tutte', NEXT_7_DAYS: 'Prossimi 7 giorni' };
                                return (
                                    <button
                                        key={f}
                                        onClick={() => setQuickDateFilter(f)}
                                        className={`whitespace-nowrap px-4 py-2 rounded-full text-sm font-semibold transition-all shadow-sm ${quickDateFilter === f ? 'bg-[#11355a] text-white' : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-200'}`}
                                    >
                                        {labels[f as keyof typeof labels]}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Dashboard KPI cards */}
                    {bookings.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 animate-in zoom-in-95 duration-300">
                            {/* Card 1: Total Bookings */}
                            <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between hover:shadow-md transition-all duration-300 group">
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Prenotazioni Totali</p>
                                    <p className="text-3xl font-black text-gray-900 group-hover:text-[#11355a] transition-colors">{bookings.length}</p>
                                </div>
                                <div className="bg-blue-50 text-[#11355a] p-3 rounded-xl group-hover:bg-[#11355a] group-hover:text-white transition-all duration-300">
                                    <Car className="h-6 w-6" />
                                </div>
                            </div>
                            {/* Card 2: Revenue */}
                            <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between hover:shadow-md transition-all duration-300 group">
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Volume d'Affari</p>
                                    <p className="text-3xl font-black text-gray-900 group-hover:text-emerald-600 transition-colors">
                                        € {bookings.reduce((acc, b) => acc + (Number(b.price) || 0), 0).toLocaleString('it-IT')}
                                    </p>
                                </div>
                                <div className="bg-emerald-50 text-emerald-600 p-3 rounded-xl group-hover:bg-emerald-600 group-hover:text-white transition-all duration-300">
                                    <TrendingUp className="h-6 w-6" />
                                </div>
                            </div>
                            {/* Card 3: Avg Price */}
                            <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between hover:shadow-md transition-all duration-300 group">
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Prezzo Medio</p>
                                    <p className="text-3xl font-black text-gray-900 group-hover:text-indigo-600 transition-colors">
                                        € {Math.round(bookings.reduce((acc, b) => acc + (Number(b.price) || 0), 0) / bookings.length || 0)}
                                    </p>
                                </div>
                                <div className="bg-indigo-50 text-indigo-600 p-3 rounded-xl group-hover:bg-indigo-600 group-hover:text-white transition-all duration-300">
                                    <Euro className="h-6 w-6" />
                                </div>
                            </div>
                            {/* Card 4: Persone Totali */}
                            <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between hover:shadow-md transition-all duration-300 group">
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Persone Totali</p>
                                    <p className="text-3xl font-black text-gray-900 group-hover:text-violet-600 transition-colors">
                                        {bookings.reduce((acc, b) => acc + (Number(b.passengers) || 1), 0)}
                                    </p>
                                </div>
                                <div className="bg-violet-50 text-violet-600 p-3 rounded-xl group-hover:bg-violet-600 group-hover:text-white transition-all duration-300">
                                    <Users className="h-6 w-6" />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Bottone Filtri Mobile */}
                    <div className="md:hidden">
                        <Button
                            variant="outline"
                            className="w-full justify-between border-gray-200 text-gray-700 bg-white rounded-xl h-11"
                            onClick={() => setShowFiltersMobile(!showFiltersMobile)}
                        >
                            <span className="flex items-center font-semibold"><Search className="w-4 h-4 mr-2" /> Ricerca e Filtri</span>
                            <span className="text-xs bg-gray-100 text-gray-600 px-3 py-1 rounded-full font-bold">{showFiltersMobile ? 'Nascondi' : 'Mostra'}</span>
                        </Button>
                    </div>

                    {/* Filters Box */}
                    <div className={`rounded-2xl bg-white shadow-sm border border-gray-100 p-4 md:p-5 transition-all duration-300 ${showFiltersMobile ? 'block' : 'hidden md:block'}`}>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
                            {/* Multi-select Stato */}
                            <div className="col-span-1 lg:col-span-2" ref={statusDropdownRef}>
                                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 pl-1">Stato</label>
                                <div className="relative">
                                    <button
                                        type="button"
                                        onClick={() => setStatusDropdownOpen(o => !o)}
                                        className={`w-full flex items-center justify-between border rounded-xl px-3 py-2 text-sm transition-all outline-none focus:ring-2 focus:ring-[#11355a]/10 min-h-[38px] ${
                                            filters.status.length > 0
                                                ? 'border-[#11355a]/40 bg-[#11355a]/5 text-[#11355a]'
                                                : 'border-gray-100 bg-gray-50/30 text-gray-500'
                                        }`}
                                    >
                                        <span className="flex items-center gap-1.5 flex-wrap flex-1 min-w-0">
                                            {filters.status.length === 0 ? (
                                                <span className="text-gray-400">Tutti gli stati</span>
                                            ) : (
                                                filters.status.map(s => {
                                                    const cfg: any = {
                                                        CONFIRMED: { label: 'Da assegnare', cls: 'bg-amber-100 text-amber-800' },
                                                        ASSIGNED:  { label: 'Assegnata',    cls: 'bg-teal-100 text-teal-800' },
                                                        COMPLETED: { label: 'Completata',   cls: 'bg-emerald-100 text-emerald-800' },
                                                        CANCELLED: { label: 'Annullata',    cls: 'bg-red-100 text-red-800' },
                                                    };
                                                    const c = cfg[s] || { label: s, cls: 'bg-gray-100 text-gray-700' };
                                                    return (
                                                        <span key={s} className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${c.cls}`}>
                                                            {c.label}
                                                            <span
                                                                role="button"
                                                                onClick={e => { e.stopPropagation(); setFilters(prev => ({ ...prev, status: prev.status.filter(x => x !== s) })); }}
                                                                className="cursor-pointer opacity-60 hover:opacity-100 leading-none"
                                                            >×</span>
                                                        </span>
                                                    );
                                                })
                                            )}
                                        </span>
                                        <ChevronDown className={`w-4 h-4 ml-2 shrink-0 transition-transform duration-200 ${statusDropdownOpen ? 'rotate-180' : ''}`} />
                                    </button>

                                    {statusDropdownOpen && (
                                        <div className="absolute z-[999] top-full left-0 mt-1 min-w-[220px] w-full bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden">
                                            {/* Seleziona / Deseleziona tutti */}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const all = ['CONFIRMED', 'ASSIGNED', 'COMPLETED', 'CANCELLED'];
                                                    const allSelected = all.every(v => filters.status.includes(v));
                                                    setFilters(prev => ({ ...prev, status: allSelected ? [] : all }));
                                                }}
                                                className="w-full flex items-center gap-2 px-3 py-2.5 text-xs font-bold text-[#11355a] hover:bg-[#11355a]/5 border-b border-gray-100 transition-colors"
                                            >
                                                {['CONFIRMED','ASSIGNED','COMPLETED','CANCELLED'].every(v => filters.status.includes(v))
                                                    ? '☐ Deseleziona tutti'
                                                    : '☑ Seleziona tutti'}
                                            </button>

                                            {([
                                                { value: 'CONFIRMED', label: 'Da assegnare', color: 'text-amber-700 bg-amber-50 border-amber-200' },
                                                { value: 'ASSIGNED',  label: 'Assegnata',    color: 'text-teal-700 bg-teal-50 border-teal-200' },
                                                { value: 'COMPLETED', label: 'Completata',   color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
                                                { value: 'CANCELLED', label: 'Annullata',    color: 'text-red-700 bg-red-50 border-red-200' },
                                            ] as const).map(({ value, label, color }) => {
                                                const checked = filters.status.includes(value);
                                                return (
                                                    <button
                                                        key={value}
                                                        type="button"
                                                        onClick={() => {
                                                            setFilters(prev => ({
                                                                ...prev,
                                                                status: checked
                                                                    ? prev.status.filter(s => s !== value)
                                                                    : [...prev.status, value]
                                                            }));
                                                        }}
                                                        className={`w-full flex items-center gap-3 px-3 py-3 hover:bg-gray-50 transition-colors ${checked ? 'bg-gray-50' : ''}`}
                                                    >
                                                        {/* Checkbox custom */}
                                                        <span className={`flex items-center justify-center w-4 h-4 rounded border-2 transition-all shrink-0 ${
                                                            checked ? 'bg-[#11355a] border-[#11355a]' : 'border-gray-300 bg-white'
                                                        }`}>
                                                            {checked && <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />}
                                                        </span>
                                                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${color}`}>{label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>
                            {!isAgency && (
                                <div className="col-span-1">
                                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 pl-1">Autista</label>
                                    <select
                                        title="Filtra per Autista"
                                        className="w-full border border-gray-100 rounded-xl p-2 text-sm text-gray-600 bg-gray-50/30 hover:bg-white focus:bg-white transition-all outline-none focus:ring-2 focus:ring-[#11355a]/10"
                                        value={filters.driverId}
                                        onChange={e => setFilters({ ...filters, driverId: e.target.value })}
                                    >
                                        <option value="">Tutti</option>
                                        {drivers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                                    </select>
                                </div>
                            )}
                            <div className="col-span-1">
                                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 pl-1">Partenza</label>
                                <select
                                    title="Filtra per Tratta"
                                    className="w-full border border-gray-100 rounded-xl p-2 text-sm text-gray-600 bg-gray-50/30 hover:bg-white focus:bg-white transition-all outline-none focus:ring-2 focus:ring-[#11355a]/10"
                                    value={filters.originId}
                                    onChange={e => setFilters({ ...filters, originId: e.target.value })}
                                >
                                    <option value="">Tutte le tratte</option>
                                    {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                                </select>
                            </div>
                            <div className="col-span-1 lg:col-span-2">
                                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 pl-1">Cerca cliente / pratica</label>
                                <div className="relative">
                                    <input
                                        type="text"
                                        placeholder="Nome, telefono, pratica o email..."
                                        className="w-full border border-gray-100 rounded-xl p-2 pl-9 text-sm text-gray-600 bg-gray-50/30 hover:bg-white focus:bg-white transition-all outline-none focus:ring-2 focus:ring-[#11355a]/10"
                                        value={filters.passengerName}
                                        onChange={e => setFilters({ ...filters, passengerName: e.target.value })}
                                    />
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                                </div>
                            </div>
                            <div className="col-span-1">
                                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 pl-1">Da Data</label>
                                <input
                                    type="date"
                                    title="Da Data"
                                    className="w-full border border-gray-100 rounded-xl p-2 text-sm text-gray-600 bg-gray-50/30 hover:bg-white focus:bg-white transition-all outline-none focus:ring-2 focus:ring-[#11355a]/10"
                                    value={filters.startDate}
                                    onChange={e => setFilters({ ...filters, startDate: e.target.value })}
                                />
                            </div>
                            <div className="col-span-1">
                                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 pl-1">A Data</label>
                                <input
                                    type="date"
                                    title="A Data"
                                    className="w-full border border-gray-100 rounded-xl p-2 text-sm text-gray-600 bg-gray-50/30 hover:bg-white focus:bg-white transition-all outline-none focus:ring-2 focus:ring-[#11355a]/10"
                                    value={filters.endDate}
                                    onChange={e => setFilters({ ...filters, endDate: e.target.value })}
                                />
                            </div>
                        </div>

                        {/* Search and Export Buttons */}
                        <div className="mt-4 flex flex-col sm:flex-row justify-between items-center gap-3 border-t border-gray-50 pt-4">
                            <div className="flex gap-2 w-full sm:w-auto">
                                <Button onClick={handleSearch} className="bg-[#11355a] hover:bg-[#11355a]/90 text-white rounded-xl h-9 px-5 flex-1 sm:flex-none text-xs font-semibold">
                                    Applica Filtri
                                </Button>
                                <Button
                                    onClick={() => {
                                        setFilters({ status: [], driverId: '', originId: '', startDate: '', endDate: '', passengerName: '' });
                                        setStatusDropdownOpen(false);
                                        setQuickDateFilter('MONTH');
                                        const d = new Date();
                                        setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
                                    }}
                                    variant="ghost"
                                    className="text-gray-400 rounded-xl h-9 px-4 hover:bg-gray-50 flex-1 sm:flex-none text-xs font-semibold"
                                >
                                    Resetta
                                </Button>
                            </div>
                            <div className="flex gap-2 w-full sm:w-auto">
                                <Button
                                    onClick={() => handleExport('excel')}
                                    variant="outline"
                                    className="border-gray-100 text-gray-500 rounded-xl h-9 px-4 hover:bg-emerald-50 hover:text-emerald-600 hover:border-emerald-100 flex-1 sm:flex-none text-xs"
                                >
                                    <Download className="h-3.5 w-3.5 mr-2 text-emerald-500" /> Excel
                                </Button>
                                <Button
                                    onClick={() => handleExport('pdf')}
                                    variant="outline"
                                    className="border-gray-100 text-gray-500 rounded-xl h-9 px-4 hover:bg-red-50 hover:text-red-600 hover:border-red-100 flex-1 sm:flex-none text-xs"
                                >
                                    <FileDown className="h-3.5 w-3.5 mr-2 text-red-500" /> PDF
                                </Button>
                            </div>
                        </div>
                    </div>

                </div>

                {!isAgency&&selectedIds.length>0&&<div className="flex flex-wrap items-center gap-2 bg-[#11355a] text-white rounded-2xl p-3">
                    <b className="text-sm">{selectedIds.length} selezionate</b>
                    <select aria-label="Autista bulk" className="text-gray-900 rounded-xl p-2 text-sm" value={bulkDriverId} onChange={e=>setBulkDriverId(e.target.value)}><option value="">Scegli autista</option>{drivers.map((d:any)=><option key={d.id} value={d.id}>{d.name}</option>)}</select>
                    <Button size="sm" className="bg-white text-[#11355a] rounded-xl" onClick={()=>bulkAction('assign')}>Assegna</Button>
                    <Button size="sm" variant="outline" className="bg-white text-[#11355a] border-transparent rounded-xl hover:bg-gray-100 hover:text-[#11355a]" onClick={()=>bulkAction('unassign')}>Rimuovi autista</Button>
                    <Button size="sm" className="bg-emerald-600 text-white rounded-xl" onClick={()=>bulkAction('complete')}>Completa</Button>
                    <Button size="sm" className="bg-red-600 text-white rounded-xl" onClick={()=>bulkAction('cancel')}>Annulla</Button>
                    <Button size="sm" className="bg-amber-500 text-white rounded-xl" onClick={()=>bulkAction('restore')}>Ripristina</Button>
                    <button className="text-xs underline" onClick={()=>setSelectedIds([])}>Deseleziona</button>
                </div>}
                <div className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left hidden md:table">
                            <thead className="text-gray-400 text-xs font-semibold uppercase tracking-wider border-b border-gray-100 bg-gray-50/50">
                                <tr>
                                    <th className="px-4 py-3 font-semibold text-left w-10">
                                        <button onClick={toggleSelectAll} title="Seleziona tutto" className="text-gray-300 hover:text-[#11355a] transition-colors">
                                            {selectedIds.length === bookings.length && bookings.length > 0 ? (
                                                <CheckSquare className="h-4 w-4 text-[#11355a]" />
                                            ) : (
                                                <Square className="h-4 w-4" />
                                            )}
                                        </button>
                                    </th>
                                    <th className="px-4 py-3 font-semibold">Data/Ora</th>
                                    {!isAgency && <th className="px-4 py-3 font-semibold">Agenzia</th>}
                                    <th className="px-4 py-3 font-semibold">Tratta</th>
                                    <th className="px-4 py-3 font-semibold text-center">Pax</th>
                                    <th className="px-4 py-3 font-semibold">Passeggero</th>
                                    {!isAgency && <th className="px-4 py-3 font-semibold">Autista</th>}
                                    <th className="px-4 py-3 font-semibold">Prezzo</th>
                                    <th className="px-4 py-3 font-semibold">Stato</th>
                                    <th className="px-4 py-3 font-semibold text-right">Azioni</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 hidden md:table-row-group">
                                {paginatedBookings.length > 0 ? paginatedBookings.map((b, index) => {
                                    const bDate = new Date(b.pickupAt).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', weekday: 'long', day: '2-digit', month: 'long' });
                                    const prevDate = index > 0 ? new Date(paginatedBookings[index - 1].pickupAt).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', weekday: 'long', day: '2-digit', month: 'long' }) : null;
                                    const showDateHeader = bDate !== prevDate;

                                    return (
                                        <React.Fragment key={b.id}>
                                            {showDateHeader && (
                                                <tr className="bg-gray-50/80 border-y border-gray-100/50">
                                                    <td colSpan={10} className="px-4 py-2">
                                                        <span className="text-[10px] font-black uppercase tracking-widest text-[#11355a]/50">
                                                            {bDate}
                                                        </span>
                                                    </td>
                                                </tr>
                                            )}
                                            <tr className={`hover:bg-[#11355a]/[0.02] transition-colors group ${b.status === 'COMPLETED' ? 'bg-emerald-50/10' : ''} ${selectedIds.includes(b.id) ? 'bg-blue-50/50' : ''}`}>
                                                <td className="px-4 py-3">
                                                    <button onClick={() => toggleSelectOne(b.id)} title="Seleziona riga" className="text-gray-300 hover:text-[#11355a] transition-colors">
                                                        {selectedIds.includes(b.id) ? (
                                                            <CheckSquare className="h-4 w-4 text-[#11355a]" />
                                                        ) : (
                                                            <Square className="h-4 w-4" />
                                                        )}
                                                    </button>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <div className="flex flex-col">
                                                        <span className="text-gray-900 font-bold text-sm">{new Date(b.pickupAt).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit' })}</span>
                                                        <span className="text-gray-400 text-xs">{new Date(b.pickupAt).toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' })}</span>
                                                    </div>
                                                </td>
                                                {!isAgency && (
                                                    <td className="px-4 py-3">
                                                        <span className="text-xs font-bold text-[#11355a]/70 uppercase">{b.agency || 'Privato'}</span>
                                                    </td>
                                                )}
                                                <td className="px-4 py-3">
                                                    <div className="flex flex-col gap-1 max-w-[260px] pl-3 border-l-2 border-blue-400">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-gray-400 shrink-0"></span>
                                                            <span className="text-xs font-semibold text-gray-600 truncate">{b.origin?.name || b.originRaw || '---'}</span>
                                                        </div>
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-[#11355a] shrink-0"></span>
                                                            <span className="text-xs font-bold text-[#11355a] truncate">{b.destination?.name || b.destinationRaw || '---'}</span>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 text-xs font-bold px-2.5 py-0.5 rounded-full">
                                                        <Users className="w-3.5 h-3.5" />
                                                        {b.passengers || 1}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex flex-col group/phone">
                                                        <span className="text-gray-900 font-bold text-sm truncate max-w-[140px]">{b.passengerName || '---'}</span>{b.externalRef&&<span className="text-[10px] font-bold text-blue-600">Pratica {b.externalRef}{String(b.notes||'').includes('[COLLEGATA:')?' • collegata':''}</span>}
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="text-gray-400 text-xs truncate">{b.passengerPhone || '---'}</span>
                                                            {b.passengerPhone && (
                                                                <a
                                                                    href={getPassengerWhatsAppLink(b)}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="opacity-0 group-hover/phone:opacity-100 transition-opacity bg-green-500 text-white rounded-full p-0.5 hover:bg-green-600 shadow-sm"
                                                                    title="Contatta su WhatsApp"
                                                                >
                                                                    <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor">
                                                                        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
                                                                    </svg>
                                                                </a>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                {!isAgency && (
                                                    <td className="px-4 py-3">
                                                        {b.status === 'COMPLETED' || b.status === 'CANCELLED' ? (
                                                            <span className="inline-flex items-center gap-1.5 text-xs bg-gray-50 text-gray-500 border border-gray-200 rounded-full px-2.5 py-1 font-semibold">
                                                                <Car className="w-3.5 h-3.5 text-gray-400" />
                                                                {b.driver?.name || '---'}
                                                            </span>
                                                        ) : (
                                                            <div className="relative inline-block">
                                                                <select
                                                                    title="Assegna un autista"
                                                                    className={`appearance-none text-xs border rounded-full pl-3 pr-7 py-1 font-semibold outline-none cursor-pointer transition-all ${b.driver
                                                                            ? 'bg-blue-50 text-[#11355a] border-blue-100 hover:bg-blue-100'
                                                                            : 'bg-amber-50 text-amber-800 border-dashed border-amber-300 hover:bg-amber-100'
                                                                        }`}
                                                                    value={b.driverId || ''}
                                                                    onChange={(e) => assignDriver(b, e.target.value)}
                                                                >
                                                                    <option value="">{b.driver ? 'Rimuovi autista' : '+ Assegna'}</option>
                                                                    {drivers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                                                                </select>
                                                                <span className={`absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[8px] ${b.driver ? 'text-[#11355a]' : 'text-amber-600'}`}>▼</span>
                                                            </div>
                                                        )}
                                                    </td>
                                                )}
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <span className="text-gray-900 font-bold text-sm">€{b.price ? Number(b.price).toFixed(0) : '0'}</span>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide rounded-full border ${STATUS_COLORS[isAgency && b.status === 'ASSIGNED' ? 'CONFIRMED' : b.status] || 'bg-gray-50 text-gray-400 border-gray-100'}`}>
                                                        <span className={`w-1.5 h-1.5 rounded-full ${b.status === 'COMPLETED' ? 'bg-emerald-500 animate-pulse' :
                                                                b.status === 'ASSIGNED' ? 'bg-[#2a9d8f] animate-pulse' :
                                                                    b.status === 'CONFIRMED' ? 'bg-amber-500 animate-pulse' :
                                                                        'bg-red-500'
                                                            }`}></span>
                                                        {(isAgency && b.status === 'ASSIGNED') ? STATUS_LABELS['CONFIRMED'] : (STATUS_LABELS[b.status] || b.status)}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        <button onClick={() => handleShowDetail(b)} className="p-1.5 text-blue-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all" title="Dettagli">
                                                            <Info className="h-4 w-4" />
                                                        </button>
                                                        {!isAgency && (
                                                            <button onClick={() => handleSendClick(b)} className="p-1.5 text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition-all" title="Invia ad Autista">
                                                                <Send className="h-4 w-4" />
                                                            </button>
                                                        )}
                                                        {!isAgency && b.status === 'ASSIGNED' && (
                                                            <button onClick={() => handleComplete(b)} className="p-1.5 text-emerald-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-all" title="Completa">
                                                                <CheckSquare className="h-4 w-4" />
                                                            </button>
                                                        )}
                                                        {b.status !== 'CANCELLED' && b.status !== 'COMPLETED' && (
                                                            <button onClick={() => handleEditClick(b)} className="p-1.5 text-gray-400 hover:text-[#11355a] hover:bg-gray-100 rounded-lg transition-all" title="Modifica">
                                                                <Edit2 className="h-4 w-4" />
                                                            </button>
                                                        )}
                                                        {b.status !== 'CANCELLED' && b.status !== 'COMPLETED' && (
                                                            <button onClick={() => cancelBooking(b.id)} className="p-1.5 text-red-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all" title="Annulla">
                                                                <X className="h-4 w-4" />
                                                            </button>
                                                        )}
                                                        {!isAgency && b.status === 'CANCELLED' && (
                                                            <button onClick={() => restoreBooking(b.id)} className="px-2 py-1 text-[11px] font-bold text-amber-700 hover:text-amber-900 hover:bg-amber-50 rounded-lg transition-all" title="Ripristina in Da assegnare">
                                                                Ripristina
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        </React.Fragment>
                                    );
                                }) : null}
                            </tbody>
                        </table>


                        {/* Mobile Grid View (Alternative to table) */}
                        <div className="md:hidden grid grid-cols-1 gap-3 p-3 bg-gray-50/30">
                            {paginatedBookings.length > 0 ? paginatedBookings.map((b, index) => {
                                const bDate = new Date(b.pickupAt).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', weekday: 'long', day: '2-digit', month: 'long' });
                                const prevDate = index > 0 ? new Date(paginatedBookings[index - 1].pickupAt).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', weekday: 'long', day: '2-digit', month: 'long' }) : null;
                                const showDateHeader = bDate !== prevDate;

                                return (
                                    <React.Fragment key={b.id}>
                                        {showDateHeader && (
                                            <div className="px-2 py-1 mt-2">
                                                <span className="text-[10px] font-black uppercase tracking-widest text-[#11355a]/40">{bDate}</span>
                                            </div>
                                        )}
                                        <div className={`bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-3 transition-all ${selectedIds.includes(b.id) ? 'ring-1 ring-blue-400 border-blue-400' : ''}`}>
                                            <div className="flex items-start justify-between">
                                                <div className="flex gap-2.5">
                                                    <button onClick={() => toggleSelectOne(b.id)} className="shrink-0 mt-0.5">
                                                        {selectedIds.includes(b.id) ? (
                                                            <CheckSquare className="h-4 w-4 text-[#11355a]" />
                                                        ) : (
                                                            <Square className="h-4 w-4 text-gray-200" />
                                                        )}
                                                    </button>
                                                    <div className="bg-[#11355a]/5 text-[#11355a] h-10 w-10 rounded-xl flex flex-col items-center justify-center border border-[#11355a]/5">
                                                        <span className="text-[10px] font-black leading-none">{new Date(b.pickupAt).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', day: 'numeric' })}</span>
                                                        <span className="text-[8px] font-bold uppercase opacity-60 leading-none mt-0.5">{new Date(b.pickupAt).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', month: 'short' })}</span>
                                                    </div>
                                                    <div>
                                                        <p className="font-black text-[#11355a] text-xs leading-none mb-1.5">{new Date(b.pickupAt).toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' })}</p>
                                                        <div className={`inline-flex px-2 py-0.5 rounded-md text-[8px] font-black uppercase tracking-tight border ${STATUS_COLORS[isAgency && b.status === 'ASSIGNED' ? 'CONFIRMED' : b.status] || 'bg-gray-50 text-gray-400 border-gray-100'}`}>
                                                            {isAgency && b.status === 'ASSIGNED' ? STATUS_LABELS['CONFIRMED'] : (STATUS_LABELS[b.status] || b.status)}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-xs font-black text-gray-900 leading-none mb-1">€{b.price ? Number(b.price).toFixed(0) : '0'}</p>
                                                    {!isAgency && <span className="text-[8px] font-bold text-gray-400 uppercase tracking-widest">{b.agency || 'Privato'}</span>}
                                                </div>
                                            </div>

                                            <div className="p-2.5 bg-gray-50/50 rounded-xl border border-gray-50">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[10px] font-bold text-gray-700 truncate">{b.origin?.name || b.originRaw || '---'}</span>
                                                    <span className="text-gray-300 text-[8px] text-center">➔</span>
                                                    <span className="text-[10px] font-bold text-[#11355a] truncate">{b.destination?.name || b.destinationRaw || '---'}</span>
                                                </div>
                                                <div className="mt-1.5 flex items-center justify-between">
                                                    <span className="text-[9px] font-bold text-gray-500">{b.passengerName}</span>
                                                    <span className="bg-white px-1.5 py-0.5 rounded text-[8px] font-black text-gray-400 border border-gray-100">{b.passengers || 1} PAX</span>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between pt-1 gap-2">
                                                <div className="flex gap-1.5">
                                                    <button onClick={() => handleShowDetail(b)} title="Visualizza Dettagli" className="p-2 bg-blue-50 text-blue-500 rounded-lg hover:bg-blue-100 transition-all">
                                                        <Info className="h-3.5 w-3.5" />
                                                    </button>
                                                    {!isAgency && (
                                                        <button onClick={() => handleSendClick(b)} title="Invia ad Autista" className="p-2 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 transition-all flex items-center justify-center">
                                                            <Send className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                    {b.passengerPhone && (
                                                        <a
                                                            href={getPassengerWhatsAppLink(b)}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            title="Contatta su WhatsApp"
                                                            className="p-2 bg-green-50 text-green-500 rounded-lg hover:bg-green-100 transition-all flex items-center justify-center"
                                                        >
                                                            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" /></svg>
                                                        </a>
                                                    )}
                                                    {b.status !== 'CANCELLED' && b.status !== 'COMPLETED' && (
                                                        <button onClick={() => handleEditClick(b)} title="Modifica Prenotazione" className="p-2 bg-gray-50 text-gray-400 rounded-lg hover:bg-gray-100 transition-all">
                                                            <Edit2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                    {b.status !== 'CANCELLED' && b.status !== 'COMPLETED' && (
                                                        <button onClick={() => cancelBooking(b.id)} title="Annulla Prenotazione" className="p-2 bg-red-50 text-red-400 rounded-lg hover:bg-red-100 transition-all">
                                                            <X className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                    {!isAgency && b.status === 'CANCELLED' && (
                                                        <button onClick={() => restoreBooking(b.id)} title="Ripristina in Da assegnare" className="px-2 py-1 text-[11px] font-bold bg-amber-50 text-amber-700 rounded-lg hover:bg-amber-100 transition-all">
                                                            Ripristina
                                                        </button>
                                                    )}
                                                </div>

                                                {!isAgency && b.status === 'CONFIRMED' ? (
                                                    <select
                                                        title="Assegna Autista (Mobile)"
                                                        className="bg-[#11355a] text-white rounded-lg h-8 px-3 text-[10px] font-black outline-none border-none appearance-none"
                                                        value=""
                                                        onChange={(e) => { if (e.target.value) assignDriver(b, e.target.value); }}
                                                    >
                                                        <option value="" disabled>Assegna</option>
                                                        {drivers.map(d => <option key={d.id} value={d.id} className="text-gray-900 bg-white">{d.name}</option>)}
                                                    </select>
                                                ) : !isAgency && b.status === 'ASSIGNED' ? (
                                                    <Button
                                                        onClick={() => handleComplete(b)}
                                                        className="bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg h-8 px-4 text-[10px] font-black"
                                                    >
                                                        Completa
                                                    </Button>
                                                ) : null}
                                            </div>
                                        </div>
                                    </React.Fragment>
                                );
                            }) : null}
                        </div>


                        {bookings.length === 0 && (
                            <div className="text-center py-20 text-gray-500">
                                <div className="flex flex-col items-center justify-center opacity-30">
                                    <Car className="h-16 w-16 mb-4" />
                                    <p className="text-lg font-medium">Nessuna prenotazione trovata.</p>
                                    <p className="text-sm">Prova a cambiare i filtri di ricerca.</p>
                                </div>
                            </div>
                        )}

                        {/* Pagination Bar */}
                        {bookings.length > ITEMS_PER_PAGE && (
                            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-4 border-t border-gray-50 bg-gray-50/30">
                                <p className="text-xs text-gray-400 font-medium">
                                    Mostrando <span className="font-bold text-gray-600">{(currentPage - 1) * ITEMS_PER_PAGE + 1}</span>–<span className="font-bold text-gray-600">{Math.min(currentPage * ITEMS_PER_PAGE, bookings.length)}</span> di <span className="font-bold text-gray-600">{bookings.length}</span> prenotazioni
                                </p>
                                <div className="flex items-center gap-1">
                                    <button
                                        title="Pagina precedente"
                                        disabled={currentPage === 1}
                                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                        className="p-2 rounded-lg text-gray-400 hover:text-[#11355a] hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                                    >
                                        <ChevronLeft className="h-4 w-4" />
                                    </button>
                                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                                        .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
                                        .map((page, idx, arr) => (
                                            <span key={page}>
                                                {idx > 0 && arr[idx - 1] !== page - 1 && (
                                                    <span className="text-gray-300 text-xs px-1">…</span>
                                                )}
                                                <button
                                                    onClick={() => setCurrentPage(page)}
                                                    className={`min-w-[32px] h-8 rounded-lg text-xs font-bold transition-all ${currentPage === page
                                                            ? 'bg-[#11355a] text-white shadow-sm'
                                                            : 'text-gray-500 hover:bg-white hover:text-[#11355a]'
                                                        }`}
                                                >
                                                    {page}
                                                </button>
                                            </span>
                                        ))}
                                    <button
                                        title="Pagina successiva"
                                        disabled={currentPage === totalPages}
                                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                        className="p-2 rounded-lg text-gray-400 hover:text-[#11355a] hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                                    >
                                        <ChevronRight className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Manual Booking / Edit Modal */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4">
                    <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl relative overflow-hidden flex flex-col max-h-[90vh] sm:max-h-[92vh]">
                        <div className="bg-[#11355a] p-4 sm:p-6 text-white flex justify-between items-center flex-shrink-0">
                            <div>
                                <h3 className="text-lg sm:text-xl font-bold">{editingBooking ? 'Modifica Prenotazione' : 'Nuova Prenotazione Manuale'}</h3>
                                <p className="text-blue-100/70 text-xs mt-0.5">Inserisci tutti i dati richiesti per il trasferimento.</p>
                            </div>
                            <button onClick={() => setShowAddModal(false)} title="Chiudi" className="bg-white/10 hover:bg-white/20 p-2 rounded-full transition-colors">
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-4 sm:p-6 md:p-8 overflow-y-auto custom-scrollbar flex-1">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                                {/* Row 1: Date & Time */}
                                <div className="space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Data</label>
                                            <input required title="Data del prelievo" type="date" className="w-full border-gray-200 rounded-xl p-2.5 sm:p-3 text-sm focus:ring-primary focus:border-primary shadow-sm" value={formData.pickupDate} onChange={e => setFormData({ ...formData, pickupDate: e.target.value })} />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Ora</label>
                                            <input required title="Ora del prelievo" type="time" className="w-full border-gray-200 rounded-xl p-2.5 sm:p-3 text-sm focus:ring-primary focus:border-primary shadow-sm" value={formData.pickupTime} onChange={e => setFormData({ ...formData, pickupTime: e.target.value })} />
                                        </div>
                                    </div>

                                    {!isAgency && (
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Agenzia / Mittente</label>
                                            <select
                                                className="w-full border-gray-200 rounded-xl p-2.5 sm:p-3 text-sm focus:ring-primary focus:border-primary shadow-sm mb-2"
                                                value={formData.agencyId}
                                                title="Seleziona agenzia"
                                                onChange={e => {
                                                    const val = e.target.value;
                                                    setFormData({
                                                        ...formData,
                                                        agencyId: val,
                                                        agency: val === 'OTHER' ? '' : (partnerAgencies.find(a => a.id === val)?.name || '')
                                                    });
                                                }}
                                            >
                                                <option value="">Nessuna / Privato</option>
                                                {partnerAgencies.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                                <option value="OTHER" className="font-bold text-primary">ALTRO (Inserimento manuale)</option>
                                            </select>
                                            {(formData.agencyId === 'OTHER' || (!formData.agencyId && formData.agency)) && (
                                                <input
                                                    className="w-full border-primary/30 rounded-xl p-2.5 sm:p-3 text-sm bg-blue-50/30 animate-in slide-in-from-top-2 duration-200"
                                                    placeholder="Inserisci nome mittente"
                                                    value={formData.agency}
                                                    onChange={e => setFormData({ ...formData, agency: e.target.value })}
                                                />
                                            )}
                                        </div>
                                    )}

                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">N. Persone</label>
                                            <input required title="Numero di passeggeri" type="number" min="1" className="w-full border-gray-200 rounded-xl p-2.5 sm:p-3 text-sm text-center shadow-sm" value={formData.passengers} onChange={e => setFormData({ ...formData, passengers: parseInt(e.target.value) || 1 })} />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Prezzo (€)</label>
                                            <input type="number" step="0.01" className="w-full border-gray-200 rounded-xl p-2.5 sm:p-3 text-sm font-bold text-emerald-600 shadow-sm" placeholder="0.00" value={formData.price} onChange={e => setFormData({ ...formData, price: e.target.value })} />
                                        </div>
                                    </div>
                                </div>

                                {/* Row 2: Locations & Customer */}
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Partenza (Da)</label>
                                        <select required title="Seleziona Località di Partenza" className="w-full border-gray-200 rounded-xl p-2.5 sm:p-3 text-sm shadow-sm mb-2" value={formData.originId} onChange={e => setFormData({ ...formData, originId: e.target.value })}>
                                            <option value="">Seleziona...</option>
                                            {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                                            <option value="OTHER" className="font-bold text-primary">ALTRO (Inserimento manuale)</option>
                                        </select>
                                        {formData.originId === 'OTHER' && (
                                            <input required title="Indirizzo Partenza Manuale" placeholder="Inserisci indirizzo di partenza" className="w-full border-primary/30 rounded-xl p-2.5 sm:p-3 text-sm bg-blue-50/30 animate-in slide-in-from-top-2 duration-200" value={formData.originRaw} onChange={e => setFormData({ ...formData, originRaw: e.target.value })} />
                                        )}
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Arrivo (A)</label>
                                        <select required title="Seleziona Località di Arrivo" className="w-full border-gray-200 rounded-xl p-2.5 sm:p-3 text-sm shadow-sm mb-2" value={formData.destinationId} onChange={e => setFormData({ ...formData, destinationId: e.target.value })}>
                                            <option value="">Seleziona...</option>
                                            {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                                            <option value="OTHER" className="font-bold text-primary">ALTRO (Inserimento manuale)</option>
                                        </select>
                                        {formData.destinationId === 'OTHER' && (
                                            <input required title="Indirizzo Arrivo Manuale" placeholder="Inserisci indirizzo di arrivo" className="w-full border-primary/30 rounded-xl p-2.5 sm:p-3 text-sm bg-blue-50/30 animate-in slide-in-from-top-2 duration-200" value={formData.destinationRaw} onChange={e => setFormData({ ...formData, destinationRaw: e.target.value })} />
                                        )}
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between mb-1.5">
                                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider pl-0.5">Nominativo Cliente</label>
                                            {isCheckingDuplicate && (
                                                <span className="text-[10px] text-amber-600 font-semibold flex items-center gap-1 animate-pulse mr-1">
                                                    <Loader2 className="h-3 w-3 animate-spin text-amber-500" /> Verifica duplicati...
                                                </span>
                                            )}
                                        </div>
                                        <input required className="w-full border-gray-200 rounded-xl p-2.5 sm:p-3 text-sm shadow-sm" placeholder="Nome e Cognome" value={formData.passengerName} onChange={e => setFormData({ ...formData, passengerName: e.target.value })} />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Cellulare</label>
                                        <div className="flex gap-2">
                                            <select
                                                title="Prefisso internazionale"
                                                className="border-gray-200 rounded-xl p-2.5 sm:p-3 text-sm shadow-sm bg-white w-[110px] shrink-0"
                                                value={phonePrefix}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    setPhonePrefix(val);
                                                    const combined = `${val}${phoneInput}`;
                                                    setFormData(prev => ({ ...prev, passengerPhone: combined }));
                                                }}
                                            >
                                                {COUNTRY_CODES.map((c) => (
                                                    <option key={`${c.code}-${c.name}`} value={c.code}>
                                                        {c.flag} {c.code}
                                                    </option>
                                                ))}
                                            </select>
                                            <input
                                                required
                                                className="w-full border-gray-200 rounded-xl p-2.5 sm:p-3 text-sm shadow-sm"
                                                placeholder="340 0000000"
                                                value={phoneInput}
                                                onChange={(e) => handlePhoneChange(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-4"><label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Codice pratica (ricercabile)</label>
                            <input className="w-full border-gray-200 rounded-xl p-2.5 sm:p-3 text-sm shadow-sm" placeholder="Es. 26/014818" value={formData.externalRef} onChange={e=>setFormData({...formData,externalRef:e.target.value})}/></div>
                            <div className="mt-4 sm:mt-6 border-t border-gray-100 pt-4">
                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Note Interne</label>
                                <textarea rows={2} className="w-full border-gray-200 rounded-xl p-2.5 sm:p-3 text-sm shadow-sm" placeholder="Note aggiuntive per l'autista..." value={formData.notes} onChange={e => setFormData({ ...formData, notes: e.target.value })} />
                            </div>

                            {!editingBooking && (
                                <div className="mt-4 sm:mt-6 p-3 sm:p-4 bg-blue-50/50 rounded-2xl border border-blue-100">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <div className="bg-blue-600 p-2 rounded-lg text-white">
                                                <Plus className="h-4 w-4" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-bold text-gray-900">Aggiungi Ritorno</p>
                                                <p className="text-[10px] text-gray-500">Crea automaticamente una prenotazione inversa.</p>
                                            </div>
                                        </div>
                                        <input
                                            type="checkbox"
                                            title="Abilita Ritorno"
                                            className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                            checked={formData.isRoundTrip}
                                            onChange={e => setFormData({ ...formData, isRoundTrip: e.target.checked })}
                                        />
                                    </div>

                                    {formData.isRoundTrip && (
                                        <div className="mt-4 grid grid-cols-2 gap-4 animate-in slide-in-from-top-2 duration-300">
                                            <div>
                                                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Data Ritorno</label>
                                                <input required title="Seleziona Data Ritorno" type="date" className="w-full border-gray-200 rounded-xl p-2.5 text-sm shadow-sm" value={formData.returnDate} onChange={e => setFormData({ ...formData, returnDate: e.target.value })} />
                                            </div>
                                            <div>
                                                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Ora Ritorno</label>
                                                <input required title="Seleziona Ora Ritorno" type="time" className="w-full border-gray-200 rounded-xl p-2.5 text-sm shadow-sm" value={formData.returnTime} onChange={e => setFormData({ ...formData, returnTime: e.target.value })} />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {duplicateWarning && (
                                <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-2xl animate-in fade-in slide-in-from-top-3 duration-300 flex items-start gap-3 shadow-sm">
                                    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                                    <div className="text-xs text-amber-800 space-y-1 w-full">
                                        <p className="font-bold text-sm text-amber-900">Possibile Duplicato Rilevato!</p>
                                        <p>Esiste già una corsa attiva registrata per questo giorno intestata a questo cliente:</p>
                                        <div className="mt-2 p-3 bg-white/70 rounded-xl border border-amber-100/50 space-y-1 text-gray-800 font-medium">
                                            <p className="flex items-center gap-1.5"><span className="text-gray-400">👤 Nome:</span> <span className="font-bold text-[#11355a]">{duplicateWarning.passengerName}</span></p>
                                            {duplicateWarning.passengerPhone && <p className="flex items-center gap-1.5"><span className="text-gray-400">📞 Tel:</span> <span>{duplicateWarning.passengerPhone}</span></p>}
                                            <p className="flex items-center gap-1.5">
                                                <span className="text-gray-400">🕒 Ora:</span> 
                                                <span>{new Date(duplicateWarning.pickupAt).toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' })}</span>
                                            </p>
                                            <p className="flex items-center gap-1.5 truncate">
                                                <span className="text-gray-400">📍 Percorso:</span> 
                                                <span className="text-[#11355a] font-bold">{duplicateWarning.origin?.name || duplicateWarning.originRaw} ➔ {duplicateWarning.destination?.name || duplicateWarning.destinationRaw}</span>
                                            </p>
                                        </div>
                                        <p className="text-[10px] text-amber-600 font-semibold mt-2.5">
                                            Sei sicuro di voler procedere comunque con un nuovo inserimento per gli stessi dati?
                                        </p>
                                    </div>
                                </div>
                            )}

                            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 sm:gap-3 pt-4 sm:pt-6 mt-4 border-t border-gray-100">
                                <Button type="button" variant="outline" className="rounded-xl px-6 w-full sm:w-auto" onClick={() => setShowAddModal(false)}>Annulla</Button>
                                <Button type="submit" className="bg-[#11355a] hover:bg-[#11355a]/90 text-white rounded-xl px-8 h-11 shadow-lg shadow-blue-900/10 w-full sm:w-auto">
                                    {editingBooking ? 'Salva Modifiche' : 'Invia e Salva'}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Detail Modal */}

            {showImportModal && (
            <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3">
              <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-5 space-y-4">
                <div className="flex justify-between items-center"><h3 className="text-xl font-bold">Importa PDF Gogò — anteprima</h3>
                <button onClick={()=>setShowImportModal(false)}><X/></button></div>
                <p className="text-sm text-gray-500">Nessun inserimento automatico: controlla dati, discrepanze, doppioni e tariffa, poi conferma. Ritorno = arrivo a Molo Beverello.</p>
                <input type="file" accept=".pdf,.txt" onChange={e=>e.target.files?.[0]&&analyzeImport(e.target.files[0])}/>
                <textarea className="w-full border rounded-xl p-3 text-sm" rows={5} placeholder="Oppure incolla qui il testo del PDF Gogò" value={importText} onChange={e=>setImportText(e.target.value)}/>
                <Button onClick={()=>analyzeImport()} disabled={importBusy}>{importBusy?'Analisi…':'Analizza testo'}</Button>
                {importPreview&&<div className="space-y-3">
                  {importPreview.warnings?.map((w:string,i:number)=><div key={i} className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm">⚠️ {w}</div>)}
                  {importPreview.discrepancies?.length>0&&<div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm">
                    <b>Discrepanze tabella/note</b>{importPreview.discrepancies.map((d:any,i:number)=><div key={i}>{d.field}: tabella {d.tableValue} / note {d.noteValue}</div>)}
                    <label className="flex gap-2 mt-2"><input type="checkbox" checked={importResolved} onChange={e=>setImportResolved(e.target.checked)}/> Ho corretto/verificato i valori qui sotto</label></div>}
                  {importPreview.duplicates?.length>0&&<div className="bg-amber-50 border rounded-xl p-3 text-sm"><b>Possibili doppioni:</b>
                    {importPreview.duplicates.map((d:any)=><div key={d.id}>{d.passengerName} • pratica {d.externalRef||'-'} • {new Date(d.pickupAt).toLocaleString('it-IT')}</div>)}
                    <label className="flex gap-2 mt-2"><input type="checkbox" checked={importForce} onChange={e=>setImportForce(e.target.checked)}/> Inserisci comunque</label></div>}
                  {importPreview.conflicts?.map((c:any,i:number)=><div key={i} className="bg-blue-50 border rounded-xl p-3 text-sm">Conflitti: {c.message}</div>)}
                  <div className="grid sm:grid-cols-2 gap-3">
                    {[['passengerName','Nominativo principale'],['passengerPhone','Cellulare'],['passengerEmail','Email'],['externalRef','Codice pratica']].map(([k,label])=>
                      <label key={k} className="text-xs font-bold">{label}<input className="w-full border rounded-xl p-2 mt-1" value={importPreview[k]||''}
                        onChange={e=>setImportPreview({...importPreview,[k]:e.target.value})}/></label>)}
                    <label className="text-xs font-bold">Passeggeri totali<input type="number" className="w-full border rounded-xl p-2 mt-1" value={importPreview.passengers}
                      onChange={e=>setImportPreview({...importPreview,passengers:Number(e.target.value)})}/></label>
                    <label className="text-xs font-bold">Prezzo a tratta €<input type="number" className="w-full border rounded-xl p-2 mt-1" value={importPreview.pricePerLeg}
                      onChange={e=>setImportPreview({...importPreview,pricePerLeg:Number(e.target.value)})}/></label>
                  </div>
                  <p className="text-sm bg-gray-50 rounded-xl p-3">{importPreview.tariffExplanation}{importPreview.pdfPricePerLeg?` • Prezzo PDF a tratta: €${importPreview.pdfPricePerLeg}`:''}</p>
                  {importPreview.legs.map((leg:any,i:number)=><div key={i} className="grid sm:grid-cols-4 gap-2 border rounded-xl p-3">
                    <b>{leg.direction==='RETURN'?'Ritorno':'Andata'}</b>
                    <input type="date" className="border rounded-lg p-2" value={leg.date} onChange={e=>{const legs=[...importPreview.legs];legs[i]={...leg,date:e.target.value};setImportPreview({...importPreview,legs});}}/>
                    <input type="time" className="border rounded-lg p-2" value={leg.time} onChange={e=>{const legs=[...importPreview.legs];legs[i]={...leg,time:e.target.value};setImportPreview({...importPreview,legs});}}/>
                    <span className="text-sm">{leg.origin} → {leg.destination}</span></div>)}
                  {importPreview.isGroup&&<textarea className="w-full border rounded-xl p-3 text-sm" rows={4}
                    placeholder="Altri passeggeri del gruppo con cellulari e pratiche (vanno nelle note, unica pratica totale)"
                    value={groupContacts} onChange={e=>setGroupContacts(e.target.value)}/>}
                  <textarea className="w-full border rounded-xl p-3 text-sm" rows={4} value={importPreview.notes||''}
                    onChange={e=>setImportPreview({...importPreview,notes:e.target.value})}/>
                  <div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setShowImportModal(false)}>Annulla</Button>
                  <Button onClick={confirmImport} disabled={importBusy||!importPreview.legs.length}>Conferma importazione</Button></div>
                </div>}
              </div></div>)}

            {showDetailModal && selectedBooking && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4">
                    <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl relative overflow-hidden flex flex-col max-h-[90vh] sm:max-h-[92vh]">
                        <div className="bg-[#11355a] p-4 sm:p-6 text-white flex justify-between items-center flex-shrink-0">
                            <div>
                                <h3 className="text-lg sm:text-xl font-bold">Dettagli Prenotazione</h3>
                                <p className="text-blue-100/70 text-xs text-left">Riepilogo completo della corsa</p>
                            </div>
                            <button onClick={() => setShowDetailModal(false)} title="Chiudi Dettagli" className="bg-white/10 hover:bg-white/20 p-2 rounded-full transition-colors">
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="p-4 sm:p-6 md:p-8 space-y-4 sm:space-y-6 overflow-y-auto custom-scrollbar flex-1">
                            <div className="grid grid-cols-2 gap-4 sm:gap-6">
                                <div>
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Data e Ora</p>
                                    <p className="font-semibold text-gray-900 text-sm sm:text-base">
                                        {new Date(selectedBooking.pickupAt).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' })} {new Date(selectedBooking.pickupAt).toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' })}
                                    </p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Stato</p>
                                    <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${STATUS_COLORS[isAgency && selectedBooking.status === 'ASSIGNED' ? 'CONFIRMED' : selectedBooking.status]}`}>
                                        {isAgency && selectedBooking.status === 'ASSIGNED' ? STATUS_LABELS['CONFIRMED'] : STATUS_LABELS[selectedBooking.status]}
                                    </span>
                                </div>
                                <div className="col-span-2">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Percorso</p>
                                    <p className="text-sm font-bold text-[#11355a]">
                                        {selectedBooking.origin?.name || selectedBooking.originRaw}
                                    </p>
                                    <p className="text-gray-300 text-xs my-0.5 ml-2">▼</p>
                                    <p className="text-sm font-bold text-[#11355a]">
                                        {selectedBooking.destination?.name || selectedBooking.destinationRaw}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Passeggero</p>
                                    <p className="font-semibold text-gray-900 text-sm sm:text-base">{selectedBooking.passengerName}</p>
                                    {selectedBooking.passengerPhone ? (
                                        <a href={`tel:${selectedBooking.passengerPhone}`} className="text-xs text-blue-500 hover:underline font-medium">
                                            {selectedBooking.passengerPhone}
                                        </a>
                                    ) : (
                                        <p className="text-xs text-gray-400 italic">Nessun recapito</p>
                                    )}
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Dettagli</p>
                                    <p className="text-sm text-gray-900">{selectedBooking.externalRef?`Pratica ${selectedBooking.externalRef} • `:''}{selectedBooking.passengers} Pax • {selectedBooking.price ? `€${selectedBooking.price}` : 'P. da concordare'}</p>
                                </div>
                                {selectedBooking.passengerPhone && (
                                    <div className="col-span-2">
                                        <a
                                            href={getPassengerWhatsAppLink(selectedBooking)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="flex items-center gap-3 p-3 sm:p-3.5 bg-green-50 border border-green-100 rounded-xl hover:bg-green-100 transition-all group"
                                        >
                                            <div className="w-8 h-8 sm:w-9 sm:h-9 bg-green-500 rounded-xl flex items-center justify-center shrink-0 shadow-sm group-hover:bg-green-600 transition-colors">
                                                <svg className="h-4 w-4 sm:h-5 sm:w-5 text-white" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" /></svg>
                                            </div>
                                            <div>
                                                <p className="text-xs font-black text-green-800">Contatta su WhatsApp</p>
                                                <p className="text-[10px] text-green-600 font-medium">{selectedBooking.passengerPhone}</p>
                                            </div>
                                        </a>
                                    </div>
                                )}
                                {!isAgency && (
                                     <div className="col-span-2">
                                         <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Stato Notifica Driver</p>
                                         <div className="flex items-center gap-2">
                                             <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${selectedBooking.driverNotified ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                                                 {selectedBooking.driverNotified ? 'EMAIL INVIATA' : 'EMAIL NON INVIATA'}
                                             </span>
                                             <Button
                                                 variant="outline"
                                                 size="sm"
                                                 className="h-7 text-[10px] font-bold border-indigo-200 text-indigo-600 hover:bg-indigo-50"
                                                 onClick={() => handleSendClick(selectedBooking)}
                                             >
                                                 Invia / Notifica Autista
                                             </Button>
                                         </div>
                                     </div>
                                 )}
                                {!isAgency && selectedBooking.driver && (
                                    <div className="col-span-2 p-3 bg-blue-50 rounded-xl border border-blue-100 flex items-center gap-3">
                                        <Car className="h-5 w-5 text-blue-600" />
                                        <div>
                                            <p className="text-[10px] font-bold text-blue-400 uppercase">Autista Assegnato</p>
                                            <p className="font-bold text-[#11355a]">{selectedBooking.driver.name} • {selectedBooking.driver.licensePlate}</p>
                                        </div>
                                    </div>
                                )}
                                <div className="col-span-2">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Note</p>
                                    <div className="p-3 bg-gray-50 rounded-xl text-sm text-gray-600 min-h-[60px]">
                                        {selectedBooking.notes || 'Nessuna nota presente.'}
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="p-4 sm:p-6 border-t border-gray-100 flex flex-col sm:flex-row justify-between items-center gap-3 bg-gray-50/50 flex-shrink-0">
                            <div>
                                {!isAgency && selectedBooking.status === 'CANCELLED' && (
                                    <Button
                                        onClick={() => {
                                            restoreBooking(selectedBooking.id);
                                            setShowDetailModal(false);
                                        }}
                                        variant="outline"
                                        className="border-amber-300 text-amber-700 rounded-xl h-10 px-5 font-bold hover:bg-amber-50 w-full sm:w-auto"
                                    >
                                        Ripristina in Da assegnare
                                    </Button>
                                )}
                                {selectedBooking.status !== 'CANCELLED' && selectedBooking.status !== 'COMPLETED' && (
                                    <Button
                                        onClick={() => {
                                            cancelBooking(selectedBooking.id);
                                            setShowDetailModal(false);
                                        }}
                                        variant="outline"
                                        className="border-red-200 text-red-500 rounded-xl h-10 px-5 font-bold hover:bg-red-50 w-full sm:w-auto"
                                    >
                                        <X className="h-4 w-4 mr-1.5" />
                                        Annulla Corsa
                                    </Button>
                                )}
                            </div>
                            <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 w-full sm:w-auto justify-end">
                                {selectedBooking.status !== 'CANCELLED' && selectedBooking.status !== 'COMPLETED' && (
                                    <Button
                                        onClick={() => {
                                            setShowDetailModal(false);
                                            handleEditClick(selectedBooking);
                                        }}
                                        variant="outline"
                                        className="border-[#11355a] text-[#11355a] rounded-xl px-6 h-10 font-bold w-full sm:w-auto"
                                    >
                                        Modifica
                                    </Button>
                                )}
                                <Button onClick={() => setShowDetailModal(false)} className="bg-[#11355a] text-white rounded-xl px-8 h-10 w-full sm:w-auto">Chiudi</Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal di Invio Manuale ad Autista */}
            {showSendModal && sendModalBooking && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4">
                    <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl relative overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="bg-[#11355a] p-4 sm:p-5 text-white flex justify-between items-center flex-shrink-0">
                            <div>
                                <h3 className="text-lg font-bold">Invia Dettagli Corsa</h3>
                                <p className="text-blue-100/70 text-xs mt-0.5">Seleziona l'autista e il canale di invio</p>
                            </div>
                            <button onClick={() => setShowSendModal(false)} title="Chiudi" className="bg-white/10 hover:bg-white/20 p-2 rounded-full transition-colors">
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 text-left">
                            {/* Riepilogo Corsa */}
                            <div className="bg-gray-50 p-3.5 rounded-2xl border border-gray-100 text-xs space-y-1.5">
                                <p><strong className="text-gray-500">Data/Ora:</strong> {new Date(sendModalBooking.pickupAt).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' })} {new Date(sendModalBooking.pickupAt).toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' })}</p>
                                <p><strong className="text-gray-500">Tratta:</strong> {sendModalBooking.origin?.name || sendModalBooking.originRaw} ➔ {sendModalBooking.destination?.name || sendModalBooking.destinationRaw}</p>
                                <p><strong className="text-gray-500">Passeggero:</strong> {sendModalBooking.passengerName || 'N/D'} ({sendModalBooking.passengerPhone || 'N/D'})</p>
                                <p><strong className="text-gray-500">Prezzo:</strong> €{sendModalBooking.price ? Number(sendModalBooking.price).toFixed(0) : '0'}</p>
                            </div>

                            {/* Selezione Autista */}
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 pl-0.5">Seleziona Autista</label>
                                <select
                                    className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-primary focus:border-primary shadow-sm"
                                    value={selectedDriverIdForSend}
                                    onChange={(e) => setSelectedDriverIdForSend(e.target.value)}
                                >
                                    <option value="">-- Seleziona un autista --</option>
                                    {drivers.map(d => (
                                        <option key={d.id} value={d.id}>
                                            {d.name} {d.email ? `(${d.email})` : '(No Email)'}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Canali di Invio */}
                            <div className="pt-2 space-y-2.5">
                                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider pl-0.5">Scegli canale di invio</p>
                                
                                <div className="grid grid-cols-2 gap-3">
                                    {/* WhatsApp */}
                                    <a
                                        href={selectedDriverIdForSend ? getDriverWhatsAppLink(sendModalBooking, drivers.find(d => d.id === selectedDriverIdForSend)) : '#'}
                                        target={selectedDriverIdForSend ? "_blank" : undefined}
                                        rel="noopener noreferrer"
                                        onClick={(e) => {
                                            if (!selectedDriverIdForSend) {
                                                e.preventDefault();
                                                alert('Seleziona prima un autista.');
                                                return;
                                            }
                                            const driver = drivers.find(d => d.id === selectedDriverIdForSend);
                                            if (!driver || !driver.phone) {
                                                e.preventDefault();
                                                alert('L\'autista selezionato non ha un numero di telefono valido.');
                                                return;
                                            }
                                            setShowSendModal(false);
                                        }}
                                        className={`flex flex-col items-center justify-center p-4 rounded-2xl border text-center transition-all group ${
                                            selectedDriverIdForSend 
                                                ? 'bg-green-50 border-green-200 hover:bg-green-100 hover:border-green-300 text-green-700' 
                                                : 'bg-gray-50 border-gray-100 text-gray-400 cursor-not-allowed'
                                        }`}
                                    >
                                        <svg className="h-6 w-6 mb-1 text-green-500 group-hover:scale-110 transition-transform" viewBox="0 0 24 24" fill="currentColor">
                                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
                                        </svg>
                                        <span className="text-xs font-bold">WhatsApp</span>
                                    </a>

                                    {/* Email */}
                                    <button
                                        type="button"
                                        disabled={!selectedDriverIdForSend || sendingEmail}
                                        onClick={handleSendEmail}
                                        className={`flex flex-col items-center justify-center p-4 rounded-2xl border text-center transition-all group ${
                                            selectedDriverIdForSend && !sendingEmail
                                                ? 'bg-blue-50 border-blue-200 hover:bg-blue-100 hover:border-blue-300 text-blue-700'
                                                : 'bg-gray-50 border-gray-100 text-gray-400 cursor-not-allowed'
                                        }`}
                                    >
                                        {sendingEmail ? (
                                            <Loader2 className="h-6 w-6 mb-1 text-blue-500 animate-spin" />
                                        ) : (
                                            <Send className="h-6 w-6 mb-1 text-blue-500 group-hover:scale-110 transition-transform" />
                                        )}
                                        <span className="text-xs font-bold">{sendingEmail ? 'Invio...' : 'Email'}</span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end">
                            <Button onClick={() => setShowSendModal(false)} variant="outline" className="rounded-xl px-5 h-9 font-bold text-gray-500">
                                Annulla
                            </Button>
                        </div>
                    </div>
                </div>
            )}
                    <ConfirmModal state={confirm} onClose={()=>setConfirm(null)}/>
        </div>
    );
}
