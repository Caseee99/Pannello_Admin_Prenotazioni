import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import prisma from '../utils/prisma';




const requireAdmin=(request:any,reply:any)=>{const u=request.user as any; if(!u||u.role!=='admin'){reply.code(403).send({error:'Forbidden'});return false;} return true;};
export default async function fareRoutes(fastify: FastifyInstance, options: FastifyPluginOptions) {
    // Lista tariffe con origin e destination
    fastify.get('/', async (request, reply) => {
        const fares = await prisma.fare.findMany({
            where: { active: true },
            include: {
                origin: true,
                destination: true
            }
        });
        return fares;
    });

    // Aggiungi o aggiorna tariffa
    fastify.post('/', async (request, reply) => {
        if (!requireAdmin(request, reply)) return;
        const { originId, destinationId, amount } = request.body as any;
        if(!originId||!destinationId||!(Number(amount)>0)) return reply.code(400).send({error:'Partenza, destinazione e importo positivo obbligatori'});
        if(originId===destinationId) return reply.code(400).send({error:'Partenza e destinazione devono differire'});

        // Upsert fare
        const fare = await prisma.fare.upsert({
            where: {
                originId_destinationId: {
                    originId,
                    destinationId
                }
            },
            update: { amount:Number(amount), active:true },
            create: { originId, destinationId, amount:Number(amount) }
        });
        return fare;
    });

    fastify.patch('/:id', async (request, reply) => {
        if (!requireAdmin(request, reply)) return;
        const { id } = request.params as any; const { amount, active } = request.body as any;
        if(amount!==undefined&&!(Number(amount)>0)) return reply.code(400).send({error:'Importo positivo obbligatorio'});
        return prisma.fare.update({where:{id},data:{...(amount!==undefined?{amount:Number(amount)}:{}),...(active!==undefined?{active:!!active}:{})},include:{origin:true,destination:true}});
    });
    // Disattivazione (nessuna cancellazione fisica)
    fastify.delete('/:id', async (request, reply) => {
        if (!requireAdmin(request, reply)) return;
        const { id } = request.params as any;
        return prisma.fare.update({where:{id},data:{active:false}});
    });
}
