import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import prisma from '../utils/prisma';

import * as XLSX from 'xlsx';
import PDFDocument from 'pdfkit';
import { format } from 'date-fns';
import { it } from 'date-fns/locale';
import { fromZonedTime } from 'date-fns-tz';
import { reportSummaries } from '../services/reportSummary';



export default async function reportRoutes(fastify: FastifyInstance, options: FastifyPluginOptions) {
    
    // Helper per ottenere l'intervallo del mese
    const getMonthRange = (month: number, year: number) => {
        const mm=String(month).padStart(2,'0');
        const next=month===12?`${year+1}-01`:`${year}-${String(month+1).padStart(2,'0')}`;
        return { start: fromZonedTime(`${year}-${mm}-01T00:00:00`,'Europe/Rome'),
                 end: new Date(fromZonedTime(`${next}-01T00:00:00`,'Europe/Rome').getTime()-1) };
    };
    const monthWhere=(request:any)=>{
        const {month,year,agency,driverId}=request.query as any; const user=request.user as any;
        const m=parseInt(month)||new Date().getMonth()+1, y=parseInt(year)||new Date().getFullYear();
        const {start,end}=getMonthRange(m,y);
        const where:any={pickupAt:{gte:start,lte:end},status:'COMPLETED'};
        if(user?.role==='agency'&&user.agencyId) where.agencyId=user.agencyId;
        else { if(agency&&agency!=='Tutte') where.agency=agency; if(driverId) where.driverId=driverId; }
        return {m,y,start,end,where};
    };

    // Riepilogo mese per agenzia/autista (admin; agenzia vede solo sé stessa)
    fastify.get('/summary', async (request, reply) => {
        const {m,y,where}=monthWhere(request);
        const bookings=await prisma.booking.findMany({where,include:{driver:true},orderBy:{pickupAt:'asc'}});
        const sums=reportSummaries(bookings);
        const user=request.user as any;
        return {month:m,year:y,total:sums.total,byAgency:sums.byAgency,byDriver:user?.role==='agency'?[]:sums.byDriver};
    });

    // GET /api/reports/excel?month=3&year=2026&agency=NomeAgenzia
    fastify.get('/excel', async (request, reply) => {
        const { agency } = request.query as any; const user=request.user as any; const {m,y,where}=monthWhere(request);

        const bookings = await prisma.booking.findMany({
            where,
            include: {
                driver: true,
                origin: true,
                destination: true
            },
            orderBy: { pickupAt: 'asc' }
        });

        const isAgencyUser = user && user.role === 'agency';

        const data = bookings.map(b => {
            const base: any = {
                'Data': format(b.pickupAt, 'dd/MM/yyyy HH:mm'),
                'Agenzia': b.agency || '-',
                'Passeggero': b.passengerName,
                'Telefono': b.passengerPhone,
                'N. Pax': b.passengers,
                'Partenza': b.origin?.name || b.originRaw,
                'Destinazione': b.destination?.name || b.destinationRaw,
                'Prezzo (€)': b.price || 0,
                'Note': b.notes || '-'
            };

            // Per le agenzie non includiamo la colonna Autista
            if (!isAgencyUser) {
                base['Autista'] = b.driver?.name || 'Non assegnato';
            }

            return base;
        });

        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(data);
        XLSX.utils.book_append_sheet(wb, ws, 'Report Mensile');
        const sums=reportSummaries(bookings);
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sums.byAgency.map(r=>({Agenzia:r.name,Corse:r.count,Passeggeri:r.passengers,'Totale (€)':r.revenue}))),'Riepilogo Agenzie');
        if(!isAgencyUser) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sums.byDriver.map(r=>({Autista:r.name,Corse:r.count,Passeggeri:r.passengers,'Totale (€)':r.revenue}))),'Riepilogo Autisti');

        const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

        reply
            .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
            .header('Content-Disposition', `attachment; filename=Report_${agency || 'Completo'}_${m}_${y}.xlsx`)
            .send(buffer);
    });

    // GET /api/reports/pdf?month=3&year=2026&agency=NomeAgenzia
    fastify.get('/pdf', async (request, reply) => {
        const { agency } = request.query as any; const user=request.user as any; const {m,y,start,where}=monthWhere(request);

        const bookings = await prisma.booking.findMany({
            where,
            include: {
                driver: true,
                origin: true,
                destination: true
            },
            orderBy: { pickupAt: 'asc' }
        });

        const invoices = await prisma.agencyInvoice.findMany({
            where: { month: m, year: y }
        });
        const invoiceMap = new Map(invoices.map(inv => [inv.agencyName, inv]));

        const doc = new PDFDocument({ margin: 50 });
        const chunks: Buffer[] = [];
        doc.on('data', chunk => chunks.push(chunk));
        
        // Header
        const headerTitle = agency && agency !== 'Tutte' ? 'FATTURA MENSILE / PRO-FORMA' : 'REPORT PRENOTAZIONI E FATTURAZIONE';
        doc.fontSize(20).text(headerTitle, { align: 'center' });
        const headerAgency = user && user.role === 'agency'
            ? (user.name || 'La tua Agenzia')
            : (agency || 'Tutte le Agenzie');
        doc.fontSize(12).text(`Agenzia: ${headerAgency}`, { align: 'center' });
        doc.fontSize(12).text(`Periodo: ${format(start, 'MMMM yyyy', { locale: it }).toUpperCase()}`, { align: 'center' });

        if (agency && agency !== 'Tutte' && invoiceMap.has(agency)) {
            const inv = invoiceMap.get(agency);
            if (inv?.invoiceNumber) {
                doc.fontSize(11).fillColor('#11355a').text(`N° Documento Fattura: ${inv.invoiceNumber} | Stato: ${inv.status}`, { align: 'center' }).fillColor('#000000');
            }
        }

        doc.moveDown(2);

        // Raggruppamento per Agenzia e totale generale
        const agencySummary: Record<string, { count: number, total: number }> = {};
        let grandTotal = 0;

        bookings.forEach(b => {
            const agName = b.agency || 'Nessuna Agenzia';
            if (!agencySummary[agName]) agencySummary[agName] = { count: 0, total: 0 };
            agencySummary[agName].count++;
            agencySummary[agName].total += (b.price || 0);
            grandTotal += (b.price || 0);
        });

        // Per admin mostriamo tutte le agenzie; per una singola agenzia basta il totale
        if (!user || user.role !== 'agency') {
            doc.fontSize(14).text('Riepilogo Agenzie e Tracciabilità Fatture', { underline: true });
            doc.moveDown();
            Object.entries(agencySummary).forEach(([name, stats]) => {
                const invInfo = invoiceMap.get(name);
                const statusStr = invInfo?.status === 'PAID' ? 'SALDATO' : (invInfo?.status === 'INVOICED' ? `FATTURATO (N° ${invInfo.invoiceNumber || 'N/D'})` : 'DA FATTURARE');
                doc.fontSize(11).text(`${name}: `, { continued: true });
                doc.font('Helvetica-Bold').text(`${stats.count} corse - € ${stats.total.toFixed(2)} [${statusStr}]`);
                doc.font('Helvetica');
            });
            doc.moveDown();
        }
        doc.fontSize(12).font('Helvetica-Bold').text(`TOTALE GENERALE: € ${grandTotal.toFixed(2)}`);
        doc.font('Helvetica').moveDown(2);

        // Dettaglio Corse
        doc.fontSize(14).text('Elenco Analitico Corse Completate', { underline: true });
        doc.moveDown();

        bookings.forEach((b, i) => {
            doc.fontSize(9)
               .fillColor('#000000')
               .text(`${i+1}. ${format(b.pickupAt, 'dd/MM HH:mm')} - ${b.passengerName} (Ag: ${b.agency || '-'})`)
               .fillColor('#666666');

            if (user && user.role === 'agency') {
                // Per le agenzie non mostriamo il dettaglio autista
                doc.text(`   ${b.origin?.name || b.originRaw} -> ${b.destination?.name || b.destinationRaw} | € ${b.price || 0}`);
            } else {
                doc.text(`   Autista: ${b.driver?.name || 'N/A'} | ${b.origin?.name || b.originRaw} -> ${b.destination?.name || b.destinationRaw} | € ${b.price || 0}`);
            }
            doc.moveDown(0.5);
        });

        doc.end();

        return new Promise((resolve) => {
            doc.on('end', () => {
                const result = Buffer.concat(chunks);
                reply
                    .header('Content-Type', 'application/pdf')
                    .header('Content-Disposition', `attachment; filename=Report_${agency || 'Completo'}_${m}_${y}.pdf`)
                    .send(result);
                resolve(reply);
            });
        });
    });

    // GET /api/reports/agency-invoices?month=3&year=2026
    fastify.get('/agency-invoices', async (request, reply) => {
        const { month, year } = request.query as any;
        const user = request.user as any;
        const m = parseInt(month) || new Date().getMonth() + 1;
        const y = parseInt(year) || new Date().getFullYear();

        let where: any = { month: m, year: y };
        if (user && user.role === 'agency' && user.agencyId) {
            where.agencyId = user.agencyId;
        }

        const invoices = await prisma.agencyInvoice.findMany({
            where,
            orderBy: { agencyName: 'asc' }
        });

        return invoices;
    });

    // POST /api/reports/agency-invoices - Aggiorna tracciabilità fattura agenzia
    fastify.post('/agency-invoices', async (request, reply) => {
        const user = request.user as any;
        if (!user || user.role !== 'admin') {
            return reply.code(403).send({ error: 'Solo l\'amministratore può gestire le fatture.' });
        }

        const { agencyName, agencyId, month, year, invoiceNumber, status, notes, totalAmount } = request.body as any;

        if (!agencyName || !month || !year) {
            return reply.code(400).send({ error: 'Nome agenzia, mese e anno sono obbligatori.' });
        }

        const m = Number(month);
        const y = Number(year);

        const invoice = await prisma.agencyInvoice.upsert({
            where: {
                agencyName_month_year: {
                    agencyName,
                    month: m,
                    year: y
                }
            },
            create: {
                agencyName,
                agencyId: agencyId || null,
                month: m,
                year: y,
                invoiceNumber: invoiceNumber || null,
                status: status || 'INVOICED',
                notes: notes || null,
                invoicedAt: status === 'PENDING' ? null : new Date(),
                totalAmount: Number(totalAmount || 0)
            },
            update: {
                agencyId: agencyId || undefined,
                invoiceNumber: invoiceNumber !== undefined ? invoiceNumber : undefined,
                status: status || undefined,
                notes: notes !== undefined ? notes : undefined,
                invoicedAt: status === 'PENDING' ? null : (status === 'INVOICED' || status === 'PAID' ? new Date() : undefined),
                totalAmount: totalAmount !== undefined ? Number(totalAmount) : undefined
            }
        });

        return invoice;
    });
}

