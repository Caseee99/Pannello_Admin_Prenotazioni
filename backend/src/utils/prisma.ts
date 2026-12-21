import "dotenv/config";
import { PrismaClient } from '@prisma/client';

// Singleton pattern per PrismaClient
const prismaClientSingleton = () => {
  console.log(`[Prisma] Inizializzazione nuova istanza PrismaClient (PID: ${process.pid})`);
  
  const client = new PrismaClient({ log: ['warn','error'] });

  return client;
};

declare global {
  var prisma: undefined | ReturnType<typeof prismaClientSingleton>;
}

const prisma = globalThis.prisma ?? prismaClientSingleton();

export default prisma;

if (process.env.NODE_ENV !== 'production') globalThis.prisma = prisma;
