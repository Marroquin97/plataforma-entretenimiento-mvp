import { PrismaClient } from '@prisma/client';
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
export async function demoUser() {
  return prisma.user.upsert({ where: { id: 'sandbox-demo-user' }, update: {}, create: { id: 'sandbox-demo-user', inviteCode: 'vVTfRKb2', balance: 1000 } });
}
