import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import prisma from '../utils/prisma';
import { fromZonedTime } from 'date-fns-tz';
const TZ='Europe/Rome'; const DAY_KEYS=['sun','mon','tue','wed','thu','fri','sat'];
function romeDateStr(d=new Date()){return d.toLocaleDateString('en-CA',{timeZone:TZ});}
function weekdayKey(dateStr:string){const [y,m,dd]=dateStr.split('-').map(Number);return DAY_KEYS[new Date(Date.UTC(y,m-1,dd)).getUTCDay()];}
function mondayOf(dateStr:string){const [y,m,dd]=dateStr.split('-').map(Number);const d=new Date(Date.UTC(y,m-1,dd));const dow=d.getUTCDay();d.setUTCDate(d.getUTCDate()-(dow===0?6:dow-1));return d.toISOString().slice(0,10);}


const requireAdmin=(request:any,reply:any)=>{const u=request.user as any; if(!u||u.role!=='admin'){reply.code(403).send({error:'Forbidden'});return false;} return true;};
export default async function driverRoutes(fastify: FastifyInstance, options: FastifyPluginOptions) {
    // Lista autisti con availabilities
    fastify.get('/', async (request, reply) => {
        const drivers = await prisma.driver.findMany({
            where: { active: true },
            include: {
                availabilities: {
                    orderBy: { weekStart: 'desc' },
                    take: 1
                }
            },
            orderBy: { name: 'asc' }
        });
        const user = request.user as any;
        if (user?.role === 'agency') return drivers.map((d:any)=>({id:d.id,name:'Autista',seats:d.seats,licensePlate:d.licensePlate,active:d.active}));
        return drivers;
    });


    // Disponibilità reale per una data (Europe/Rome): turno settimanale + corse assegnate.
    fastify.get('/availability', async (request, reply) => {
        const user=request.user as any; if(user?.role!=='admin') return reply.code(403).send({error:'Solo admin'});
        const date=String((request.query as any)?.date||romeDateStr());
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) return reply.code(400).send({error:'Data non valida (YYYY-MM-DD)'});
        const key=weekdayKey(date);
        const start=fromZonedTime(`${date}T00:00:00`,TZ), end=fromZonedTime(`${date}T23:59:59.999`,TZ);
        const drivers=await prisma.driver.findMany({where:{active:true},include:{availabilities:{orderBy:{weekStart:'desc'},take:1}},orderBy:{name:'asc'}});
        const bookings=await prisma.booking.findMany({where:{driverId:{not:null},status:{notIn:['CANCELLED']},pickupAt:{gte:start,lte:end}},orderBy:{pickupAt:'asc'},select:{id:true,driverId:true,pickupAt:true,status:true,passengers:true,passengerName:true}});
        return {date,weekday:key,drivers:drivers.map((d:any)=>{
            const a=d.availabilities?.[0]; const mine=bookings.filter((b:any)=>b.driverId===d.id);
            return {id:d.id,name:d.name,seats:d.seats,licensePlate:d.licensePlate,
              availabilityConfigured:!!a, availableToday:a?!!a[key]:null,
              week:a?{mon:a.mon,tue:a.tue,wed:a.wed,thu:a.thu,fri:a.fri,sat:a.sat,sun:a.sun,weekStart:a.weekStart}:null,
              ridesToday:mine.length, nextRide:mine.find((b:any)=>new Date(b.pickupAt)>=new Date())||null, rides:mine};
        })};
    });

    // Creazione autista
    fastify.post('/', async (request, reply) => {
        if (!requireAdmin(request, reply)) return;
        const { name, phone, email, licensePlate, seats } = request.body as any;
        const driver = await prisma.driver.create({
            data: { name, phone, email, licensePlate, seats: seats ? Number(seats) : 4 }
        });
        return driver;
    });

    // Aggiorna autista (es: attivazione/disattivazione o modifica anagrafica)
    fastify.patch('/:id', async (request, reply) => {
        if (!requireAdmin(request, reply)) return;
        const { id } = request.params as any;
        const { active, name, phone, email, licensePlate, seats } = request.body as any;
        
        const data: any = {};
        if (active !== undefined) data.active = active;
        if (name !== undefined) data.name = name;
        if (phone !== undefined) data.phone = phone;
        if (email !== undefined) data.email = email;
        if (licensePlate !== undefined) data.licensePlate = licensePlate;
        if (seats !== undefined) data.seats = Number(seats);

        const driver = await prisma.driver.update({
            where: { id },
            data
        });
        return driver;
    });

    // Modifica disponibilità
    fastify.patch('/:id/availability', async (request, reply) => {
        if (!requireAdmin(request, reply)) return;
        const { id } = request.params as { id: string };
        const body = request.body as any;
        const driverId = id;

        const weekStart=fromZonedTime(`${mondayOf(romeDateStr())}T00:00:00`,TZ);
        const data={mon:!!body.mon,tue:!!body.tue,wed:!!body.wed,thu:!!body.thu,fri:!!body.fri,sat:!!body.sat,sun:!!body.sun};
        return await prisma.availability.upsert({
            where:{driverId_weekStart:{driverId,weekStart}},
            update:data, create:{driverId,weekStart,...data}
        });
    });
}
