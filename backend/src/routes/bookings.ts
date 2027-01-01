import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import prisma from '../utils/prisma';
import { sendManualEmailNotification } from '../services/notificationService';
import { sendAssignmentEmail } from '../services/mailerService';
import { generateExcel, generatePDF } from '../services/exportService';
import { toZonedTime, fromZonedTime } from 'date-fns-tz';
import { parseGogoText, extractPdfText, tariffForPassengers } from '../services/gogoImportService';
import crypto from 'crypto';

const TIMEZONE = 'Europe/Rome';
// Ripristino annullata: unica transizione consentita, torna Da assegnare senza autista.
export const canRestoreBooking=(status:string)=>status==='CANCELLED';
export const restoreBookingData=()=>({status:'CONFIRMED',driverId:null,driverNotified:false});
// Override conflitti: solo admin e solo con forceConflict esplicito (conferma in UI).
export const canForceConflict=(role:any,force:any)=>role==='admin'&&force===true;
export const conflictMessages=(conflicts:any[])=>conflicts.map((c:any)=>c.message).filter(Boolean);
export const driverConflictBody=(conflicts:any[],role:any)=>({error:`Conflitto autista/capacità: ${conflictMessages(conflicts).join('; ')}`,code:'DRIVER_CONFLICT',conflicts,canForce:role==='admin'});
export const conflictSkippedEntry=(booking:any,conflicts:any[])=>({id:booking.id,passengerName:booking.passengerName,pickupAt:booking.pickupAt,passengers:booking.passengers,reason:`Conflitto autista/capacità: ${conflictMessages(conflicts).join('; ')}`,conflicts});
const digits=(v:any)=>String(v||'').replace(/\D/g,'');
async function driverConflicts(driverId:string,pickup:Date,passengers:number,excludeId?:string){
  const driver=await prisma.driver.findUnique({where:{id:driverId}});
  const nearby=await prisma.booking.findMany({where:{driverId,status:{notIn:['CANCELLED','COMPLETED']},
    pickupAt:{gte:new Date(pickup.getTime()-60*60000),lte:new Date(pickup.getTime()+60*60000)},
    ...(excludeId?{id:{not:excludeId}}:{})},select:{id:true,pickupAt:true,passengerName:true,passengers:true}});
  const conflicts:any[]=[];
  if(driver&&passengers>(driver.seats||4)) conflicts.push({type:'CAPACITY',message:`${passengers} passeggeri oltre i ${driver.seats} posti dell'autista`});
  for(const b of nearby) conflicts.push({type:'DRIVER_OVERLAP',bookingId:b.id,pickupAt:b.pickupAt,passengerName:b.passengerName,message:`Autista già impegnato entro 60 minuti: ${b.passengerName||'altra corsa'} alle ${new Date(b.pickupAt).toLocaleString('it-IT',{timeZone:TIMEZONE,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}`});
  return conflicts;
}
function searchWhere(q:string){
  const d=digits(q);
  return [{passengerName:{contains:q,mode:'insensitive'}},{passengerPhone:{contains:q,mode:'insensitive'}},
    ...(d.length>=3?[{passengerPhone:{contains:d}}]:[]),
    {externalRef:{contains:q,mode:'insensitive'}},{notes:{contains:q,mode:'insensitive'}},{agency:{contains:q,mode:'insensitive'}}];
}

export default async function bookingRoutes(fastify: FastifyInstance, options: FastifyPluginOptions) {
    // Lista prenotazioni (con filtri base)
    fastify.get('/', async (request, reply) => {
        const { status, startDate, endDate, passengerName, driverId, originId } = request.query as any;

        let where: any = {};
        const user = request.user as any;

        // Se è un'agenzia, vede solo le proprie prenotazioni (STRETTAMENTE per ID)
        if (user && user.role === 'agency') {
            where.agencyId = user.agencyId;
        }

        // Supporto multi-stato: es. "CONFIRMED,ASSIGNED" o singolo
        if (status) {
            const statuses = status.split(',').map((s: string) => s.trim()).filter(Boolean);
            if (statuses.length === 1) {
                where.status = statuses[0];
            } else if (statuses.length > 1) {
                where.status = { in: statuses };
            }
        }

        if (driverId) where.driverId = driverId;
        if (originId) where.originId = originId;

        // Ricerca per nome O telefono
        if (passengerName) {
where.OR = searchWhere(passengerName);
        }
        if (startDate && endDate) {
            const start = fromZonedTime(`${startDate}T00:00:00`, TIMEZONE);
            const end = fromZonedTime(`${endDate}T23:59:59.999`, TIMEZONE);
            where.pickupAt = { gte: start, lte: end };
        } else if (startDate) {
            const start = fromZonedTime(`${startDate}T00:00:00`, TIMEZONE);
            where.pickupAt = { gte: start };
        } else if (endDate) {
            const end = fromZonedTime(`${endDate}T23:59:59.999`, TIMEZONE);
            where.pickupAt = { lte: end };
        }

        let bookings = await prisma.booking.findMany({
            where,
            include: {
                origin: true,
                destination: true,
                driver: true,
            },
            orderBy: [
                { pickupAt: 'asc' },
                { id: 'asc' }
            ]
        });

        // Protezione della privacy per le agenzie: non mostriamo i dati sensibili del tassista
        if (user && user.role === 'agency') {
            bookings = bookings.map((b: any) => {
                if (b.driver) {
                    return {
                        ...b,
                        driver: {
                            id: b.driver.id,
                            name: 'Autista Assegnato',
                            licensePlate: b.driver.licensePlate,
                            phone: '***',
                            email: '***'
                        }
                    };
                }
                return b;
            });
        }

        return bookings;
    });
 
    // Controlla duplicato prenotazione
    fastify.get('/check-duplicate', async (request, reply) => {
        const { passengerName, passengerPhone, pickupDate, bookingId, externalRef } = request.query as any;

        if (!pickupDate || (!passengerName && !passengerPhone && !externalRef)) {
            return { duplicate: false };
        }

        const start = fromZonedTime(`${pickupDate}T00:00:00`, TIMEZONE);
        const end = fromZonedTime(`${pickupDate}T23:59:59.999`, TIMEZONE);

        let conditions: any[] = [];

        if (externalRef) conditions.push({ externalRef: { equals: externalRef, mode:'insensitive' } });
        if (passengerPhone) {
            conditions.push({ passengerPhone: passengerPhone });
        }
        if (passengerName) {
            conditions.push({
                passengerName: {
                    equals: passengerName,
                    mode: 'insensitive'
                }
            });
        }

        const user = request.user as any;
        let where: any = {
            pickupAt: { gte: start, lte: end },
            status: { not: 'CANCELLED' },
            OR: conditions
        };
        if (user?.role === 'agency') where.agencyId = user.agencyId;

        if (bookingId) {
            where.id = { not: bookingId };
        }

        const existingBooking = await prisma.booking.findFirst({
            where,
            include: {
                origin: true,
                destination: true
            }
        });

        if (existingBooking) {
            return { duplicate: true, booking: { id: existingBooking.id, pickupAt: existingBooking.pickupAt, origin: existingBooking.origin, destination: existingBooking.destination } };
        }

        return { duplicate: false };
    });


    // Import semi-automatico PDF Gogò: anteprima, nessuna scrittura
    fastify.post('/import/gogo/preview', async (request, reply) => {
        const user=request.user as any; if(user?.role!=='admin') return reply.code(403).send({error:'Solo admin'});
        const { text, pdfBase64 } = request.body as any;
        let raw=String(text||'');
        if(pdfBase64){ try{ raw=await extractPdfText(Buffer.from(pdfBase64,'base64')); }catch{ return reply.code(400).send({error:'PDF non leggibile'}); } }
        if(raw.trim().length<20) return reply.code(400).send({error:'Testo PDF vuoto o non riconosciuto: incolla il testo del PDF'});
        const preview=parseGogoText(raw);
        const duplicates:any[]=[]; const conflicts:any[]=[];
        for(const leg of preview.legs){
            const pickup=fromZonedTime(`${leg.date}T${leg.time}:00`,TIMEZONE);
            const dayStart=fromZonedTime(`${leg.date}T00:00:00`,TIMEZONE), dayEnd=fromZonedTime(`${leg.date}T23:59:59`,TIMEZONE);
            const dup=await prisma.booking.findMany({where:{status:{not:'CANCELLED'},pickupAt:{gte:dayStart,lte:dayEnd},OR:[
                ...(preview.externalRef?[{externalRef:{equals:preview.externalRef,mode:'insensitive' as const}}]:[]),
                ...(preview.passengerPhone?[{passengerPhone:{contains:digits(preview.passengerPhone)}}]:[]),
                ...(preview.passengerName?[{passengerName:{equals:preview.passengerName,mode:'insensitive' as const}}]:[])]},
                select:{id:true,pickupAt:true,passengerName:true,passengerPhone:true,externalRef:true,status:true}});
            duplicates.push(...dup.map((d:any)=>({...d,legDirection:leg.direction})));
            const nearby=await prisma.booking.findMany({where:{status:{notIn:['CANCELLED','COMPLETED']},
                pickupAt:{gte:new Date(pickup.getTime()-60*60000),lte:new Date(pickup.getTime()+60*60000)}},
                select:{id:true,pickupAt:true,passengerName:true,passengers:true,driverId:true}});
            if(nearby.length) conflicts.push({legDirection:leg.direction,message:`${nearby.length} corse entro 60 minuti: verificare mezzi/autisti`,nearby});
        }
        return {...preview,duplicates,conflicts,requiresOperatorConfirmation:true};
    });
    // Conferma operatore: crea andata/ritorno collegati da externalRef + gruppo note
    fastify.post('/import/gogo/confirm', async (request, reply) => {
        const user=request.user as any; if(user?.role!=='admin') return reply.code(403).send({error:'Solo admin'});
        const b=request.body as any;
        if(!b.legs?.length) return reply.code(400).send({error:'Nessuna tratta da importare'});
        if(b.discrepancies?.length && !b.discrepanciesResolved) return reply.code(409).send({error:'Discrepanze tabella/note da risolvere in anteprima',discrepancies:b.discrepancies});
        const passengers=Number(b.passengers||1);
        const price=b.pricePerLeg!==undefined?Number(b.pricePerLeg):tariffForPassengers(passengers).price;
        if(b.externalRef && !b.force){
            const existing=await prisma.booking.findFirst({where:{externalRef:{equals:b.externalRef,mode:'insensitive'},status:{not:'CANCELLED'}}});
            if(existing) return reply.code(409).send({error:`Pratica ${b.externalRef} già presente in Dashboard`,duplicate:existing});
        }
        const locations=await prisma.location.findMany({where:{active:true}});
        const findLoc=(name:string)=>locations.find((l:any)=>l.name.toLowerCase().includes(name.toLowerCase().includes('beverello')?'beverello':'napoli centrale'))||null;
        const agency=await prisma.agency.findFirst({where:{name:{contains:'GOGO',mode:'insensitive'},active:true}});
        const groupId=crypto.randomUUID();
        const created=await prisma.$transaction(b.legs.map((leg:any)=>prisma.booking.create({data:{
            pickupAt:fromZonedTime(`${leg.date}T${leg.time}:00`,TIMEZONE),
            originId:findLoc(leg.origin)?.id||null,destinationId:findLoc(leg.destination)?.id||null,
            originRaw:findLoc(leg.origin)?null:leg.origin,destinationRaw:findLoc(leg.destination)?null:leg.destination,
            passengers,passengerName:b.passengerName,passengerPhone:b.passengerPhone||null,
            agency:agency?.name||'GOGO VIAGGI',agencyId:agency?.id||null,price,
            externalRef:b.externalRef||null,source:'Gogo PDF import',status:'CONFIRMED',
            notes:`${leg.direction==='RETURN'?'[RITORNO] ':''}[COLLEGATA:${groupId}] ${b.notes||''}${b.groupContacts?`\nAltri passeggeri/contatti gruppo:\n${b.groupContacts}`:''}`.trim()
        }})));
        return {created,groupId,linkedBy:'externalRef+COLLEGATA'};
    });


    // Azioni bulk (solo admin): assegna / rimuovi autista / completa / annulla.
    // Ogni riga è verificata: conflitti e stati non validi vengono saltati con motivo,
    // salvo forceConflict esplicito. Nessuna cancellazione fisica.
    fastify.post('/bulk', async (request, reply) => {
        const user=request.user as any; if(user?.role!=='admin') return reply.code(403).send({error:'Solo admin'});
        const { ids, action, driverId, forceConflict } = request.body as any;
        if(!Array.isArray(ids)||!ids.length||ids.length>100) return reply.code(400).send({error:'Seleziona da 1 a 100 prenotazioni'});
        if(!['assign','unassign','complete','cancel','restore'].includes(action)) return reply.code(400).send({error:'Azione bulk non valida'});
        if(action==='assign'&&!driverId) return reply.code(400).send({error:'Autista mancante'});
        const bookings=await prisma.booking.findMany({where:{id:{in:ids}}});
        const byId=new Map(bookings.map((b:any)=>[b.id,b]));
        const updated:any[]=[]; const skipped:any[]=[];
        // Conflitti anche tra le righe selezionate assegnate allo stesso autista.
        const assignedInBatch:any[]=[];
        for(const id of ids){
            const b:any=byId.get(id);
            if(!b){ skipped.push({id,reason:'Non trovata'}); continue; }
            if(b.status==='CANCELLED'&&action!=='cancel'&&action!=='restore'){ skipped.push({id,passengerName:b.passengerName,pickupAt:b.pickupAt,reason:'Già annullata'}); continue; }
            if(action==='restore'&&!canRestoreBooking(b.status)){ skipped.push({id,passengerName:b.passengerName,pickupAt:b.pickupAt,reason:'Ripristinabile solo se annullata'}); continue; }
            if(action==='complete'&&b.status!=='ASSIGNED'){ skipped.push({id,passengerName:b.passengerName,pickupAt:b.pickupAt,reason:'Completabile solo se assegnata'}); continue; }
            if(action==='cancel'&&b.status==='COMPLETED'){ skipped.push({id,passengerName:b.passengerName,pickupAt:b.pickupAt,reason:'Già completata'}); continue; }
            if(action==='assign'&&!canForceConflict(user?.role,forceConflict)){
                const conflicts=await driverConflicts(driverId,b.pickupAt,b.passengers,id);
                const batch=assignedInBatch.find((x:any)=>Math.abs(new Date(x.pickupAt).getTime()-new Date(b.pickupAt).getTime())<=60*60000);
                if(batch) conflicts.push({type:'BATCH_OVERLAP',bookingId:batch.id,pickupAt:batch.pickupAt,passengerName:batch.passengerName,message:`Conflitto con altra corsa selezionata entro 60 minuti: ${batch.passengerName||'altra corsa'} alle ${new Date(batch.pickupAt).toLocaleString('it-IT',{timeZone:TIMEZONE,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}`});
                if(conflicts.length){ skipped.push(conflictSkippedEntry(b,conflicts)); continue; }
            }
            const data:any = action==='assign' ? {driverId,status:'ASSIGNED',driverNotified:false}
                : action==='unassign' ? {driverId:null,status:b.status==='ASSIGNED'?'CONFIRMED':b.status,driverNotified:false}
                : action==='complete' ? {status:'COMPLETED'} : action==='restore' ? restoreBookingData() : {status:'CANCELLED'};
            const row=await prisma.booking.update({where:{id},data,include:{origin:true,destination:true,driver:true}});
            updated.push(row); if(action==='assign') assignedInBatch.push(row);
        }
        return {action,updatedCount:updated.length,skippedCount:skipped.length,updated,skipped};
    });

    // Esportazione Excel/PDF
    fastify.post('/export', async (request, reply) => {
        const { ids, format, status, startDate, endDate, passengerName } = request.body as any;
        const user = request.user as any;

        let where: any = {};
        if (user && user.role === 'agency') {
            where.agencyId = user.agencyId;
        }

        if (ids && Array.isArray(ids) && ids.length > 0) {
            where.id = { in: ids };
        } else {
            // Se non ci sono ID specifici, usiamo i filtri correnti
            if (status) where.status = status;
            if (passengerName) {
where.OR = searchWhere(passengerName);
            }
            if (startDate && endDate) {
                const start = fromZonedTime(`${startDate}T00:00:00`, TIMEZONE);
                const end = fromZonedTime(`${endDate}T23:59:59.999`, TIMEZONE);
                where.pickupAt = { gte: start, lte: end };
            } else if (startDate) {
                const start = fromZonedTime(`${startDate}T00:00:00`, TIMEZONE);
                where.pickupAt = { gte: start };
            } else if (endDate) {
                const end = fromZonedTime(`${endDate}T23:59:59.999`, TIMEZONE);
                where.pickupAt = { lte: end };
            }
        }

        let bookings:any[] = await prisma.booking.findMany({
            where,
            include: { origin: true, destination: true, driver: true },
            orderBy: { pickupAt: 'asc' }
        });
        if (user?.role==='agency') bookings=bookings.map((b:any)=>({...b,driver:b.driver?{id:b.driver.id,name:'Autista Assegnato',licensePlate:b.driver.licensePlate}:null}));

        if (format === 'excel') {
            const buffer = generateExcel(bookings as any);
            reply
                .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
                .header('Content-Disposition', 'attachment; filename="prenotazioni.xlsx"')
                .send(buffer);
        } else if (format === 'pdf') {
            const buffer = await generatePDF(bookings as any);
            reply
                .header('Content-Type', 'application/pdf')
                .header('Content-Disposition', 'attachment; filename="prenotazioni.pdf"')
                .send(buffer);
        } else {
            return reply.code(400).send({ error: 'Formato non supportato. Usa "excel" o "pdf".' });
        }
    });

    // Creazione manuale prenotazione (da admin)
    fastify.post('/', async (request, reply) => {
        const {
            pickupAt,
            originId,
            destinationId,
            passengers,
            passengerName,
            passengerPhone,
            agency,
            agencyId: reqAgencyId,
            price,
            originRaw,
            destinationRaw,
            notes,
            driverId,
            externalRef,
            forceConflict
        } = request.body as any;

        const user = request.user as any;

        // Se è un'agenzia, forziamo il collegamento alla propria agenzia
        let agencyName = agency;
        let agencyId: string | null = reqAgencyId || null;
        if (user && user.role === 'agency' && user.agencyId) {
            agencyId = user.agencyId;
            if (!agencyName) {
                agencyName = user.name || 'Agenzia';
            }
        }

        if(driverId && user?.role!=='agency' && !canForceConflict(user?.role,forceConflict)){
            const conflicts=await driverConflicts(driverId,fromZonedTime(pickupAt,TIMEZONE),Number(passengers));
            if(conflicts.length) return reply.code(409).send(driverConflictBody(conflicts,user?.role));
        }
        const booking = await prisma.booking.create({
            data: {
                pickupAt: fromZonedTime(pickupAt, TIMEZONE),
                originId: originId || null,
                destinationId: destinationId || null,
                passengers: Number(passengers),
                passengerName,
                passengerPhone,
                agency: agencyName,
                agencyId,
                price: price ? Number(price) : null,
                originRaw,
                destinationRaw,
                notes,
                driverId: user?.role === 'agency' ? null : (driverId || null),
                externalRef: externalRef || null,
                status: user?.role !== 'agency' && driverId ? 'ASSIGNED' : 'CONFIRMED',
                source: 'Manual'
            }
        });



        return booking;
    });

    // Aggiorna prenotazione (es. cambia stato, assegna autista)
    fastify.patch('/:id', async (request, reply) => {
        const { id } = request.params as any;
        const {
            status,
            driverId,
            pickupAt,
            originId,
            originRaw,
            destinationId,
            destinationRaw,
            passengers,
            passengerName,
            passengerPhone,
            agency,
            agencyId,
            price,
            notes,
            externalRef,
            forceConflict
        } = request.body as any;

        const data: any = {};
        if (status) data.status = status;

        // Traccia se il driver è cambiato per gestire il reset della notifica
        let driverChanged = false;
        if (driverId !== undefined) {
            data.driverId = driverId || null;
            if (!status) {
                data.status = driverId ? 'ASSIGNED' : 'CONFIRMED';
            }

            // Se cambia il driver, resetta driverNotified così il cron
            // invierà la mail al nuovo driver a -15 min
            data.driverNotified = false;
            driverChanged = true;
        }

        // Manual fields update
        if (pickupAt) {
            data.pickupAt = fromZonedTime(pickupAt, TIMEZONE);
            // Se cambia l'orario, resettiamo driverNotified così il cron 
            // può inviare una nuova mail se la corsa è ancora futura.
            data.driverNotified = false;
        }
        if (originId !== undefined) data.originId = originId || null;
        if (originRaw !== undefined) data.originRaw = originRaw;
        if (destinationId !== undefined) data.destinationId = destinationId || null;
        if (destinationRaw !== undefined) data.destinationRaw = destinationRaw;
        if (passengers !== undefined) data.passengers = Number(passengers);
        if (passengerName !== undefined) data.passengerName = passengerName;
        if (passengerPhone !== undefined) data.passengerPhone = passengerPhone;
        if (agency !== undefined) data.agency = agency;
        if (agencyId !== undefined) data.agencyId = agencyId || null;
        if (price !== undefined) data.price = price ? Number(price) : null;
        if (notes !== undefined) data.notes = notes;
        if (externalRef !== undefined) data.externalRef = externalRef || null;

        const user = request.user as any;

        // Se è un'agenzia, può modificare solo le proprie prenotazioni
        if (user && user.role === 'agency' && user.agencyId) {
            const existing = await prisma.booking.findUnique({
                where: { id },
                select: { agencyId: true },
            });

            if (!existing || existing.agencyId !== user.agencyId) {
                return reply.code(403).send({ error: 'Forbidden' });
            }

            // Ignora eventuali tentativi di cambiare autista o stato
            if ('driverId' in data) delete data.driverId;
            if ('status' in data) delete data.status;
            if ('driverNotified' in data) delete data.driverNotified;
            delete data.agency; delete data.agencyId;
        }

        if(user?.role!=='agency' && !canForceConflict(user?.role,forceConflict) && (driverId!==undefined||pickupAt||passengers!==undefined)){
            const existing=await prisma.booking.findUnique({where:{id}});
            const effDriver=driverId!==undefined?driverId:existing?.driverId;
            if(existing&&effDriver){
                const conflicts=await driverConflicts(effDriver,pickupAt?fromZonedTime(pickupAt,TIMEZONE):existing.pickupAt,
                    passengers!==undefined?Number(passengers):existing.passengers,id);
                if(conflicts.length) return reply.code(409).send(driverConflictBody(conflicts,user?.role));
            }
        }
        const booking = await prisma.booking.update({
            where: { id },
            data,
            include: { origin: true, destination: true, driver: true }
        });



        return booking;
    });

    // Ripristina una prenotazione annullata (solo admin): torna Da assegnare,
    // senza autista, preservando orari, prezzo, note e tutti gli altri dati.
    fastify.post('/:id/restore', async (request, reply) => {
        const { id } = request.params as any;
        const user = request.user as any;
        if (user?.role !== 'admin') return reply.code(403).send({ error: 'Solo admin' });
        const existing = await prisma.booking.findUnique({ where: { id }, select: { status: true } });
        if (!existing) return reply.code(404).send({ error: 'Prenotazione non trovata' });
        if (!canRestoreBooking(existing.status)) return reply.code(409).send({ error: 'Ripristinabile solo se annullata' });
        const booking = await prisma.booking.update({
            where: { id },
            data: restoreBookingData(),
            include: { origin: true, destination: true, driver: true }
        });
        return booking;
    });

    // Elimina / Annulla
    fastify.delete('/:id', async (request, reply) => {
        const { id } = request.params as any;
        const user = request.user as any;

        if (user && user.role === 'agency' && user.agencyId) {
            const existing = await prisma.booking.findUnique({
                where: { id },
                select: { agencyId: true },
            });

            if (!existing || existing.agencyId !== user.agencyId) {
                return reply.code(403).send({ error: 'Forbidden' });
            }
        }

        await prisma.booking.update({
            where: { id },
            data: { status: 'CANCELLED' }
        });
        return { success: true };
    });

    // Invia notifica manuale email ad autista specifico
    fastify.post('/:id/send-manual-notification', async (request, reply) => {
        const { id } = request.params as any;
        const { driverId } = request.body as any;
        const user = request.user as any;

        // Solo admin può inviare notifiche agli autisti
        if (user && user.role === 'agency') {
            return reply.code(403).send({ error: 'Solo l\'amministratore può inviare notifiche agli autisti.' });
        }

        if (!driverId) {
            return reply.code(400).send({ error: 'ID autista mancante.' });
        }

        try {
            await sendManualEmailNotification(id, driverId);
            return { success: true, message: 'Notifica email inviata con successo.' };
        } catch (err: any) {
            return reply.code(500).send({ error: 'Errore nell\'invio della notifica' });
        }
    });

    // Diagnostic route to check SMTP configuration (WITHOUT exposing full passwords)
    fastify.get('/smtp-check', async (request, reply) => {
        const user = request.user as any;
        if (user.role !== 'admin') return reply.code(403).send({ error: 'Accesso negato' });

        const emailUser = process.env.EMAIL_USER || 'consorziojubilee25tour@gmail.com';
        const hasEmailPass = !!process.env.EMAIL_PASS;

        return { configured: !!(emailUser && hasEmailPass), passConfigured: hasEmailPass, serverTime: new Date().toISOString() };
    });

    // Invia email di test (solo Admin)
    fastify.post('/test-email', async (request, reply) => {
        const user = request.user as any;
        if (user.role !== 'admin') return reply.code(403).send({ error: 'Accesso negato' });

        const { to } = request.body as any;
        if (!to) return reply.code(400).send({ error: 'Mail destinatario mancante' });

        try {
            // Creiamo una prenotazione fittizia o usiamo una funzione di test diretta
            await sendAssignmentEmail({
                id: 'TEST-ID',
                pickupAt: new Date(),
                passengerName: 'Test Utente',
                passengerPhone: '123456789',
                passengers: 2,
                notes: 'Email di test configurazione SMTP',
                origin: { name: 'Punto Partenza Test' },
                destination: { name: 'Punto Arrivo Test' },
                driver: {
                    name: 'Admin Test',
                    email: to,
                    phone: '000000000'
                },
                isReminder: false
            });
            return { success: true, message: `Email di test inviata a ${to}` };
        } catch (err: any) {
            return reply.code(500).send({ error: 'Errore durante l\'invio del test', message: err.message });
        }
    });
}
