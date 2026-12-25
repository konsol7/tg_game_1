/**
 * Подключение к базе данных PostgreSQL через Prisma ORM.
 *
 * Используется паттерн 싱글тона, чтобы в режиме разработки (горячая перезагрузка
 * через tsx watch) не создавать múltiples экземпляров PrismaClient, что привело бы
 * к исчерпанию пула соединений.
 */

import { PrismaClient } from '@prisma/client';

// 싱글тон для хранения экземпляра PrismaClient между перезагрузками модуля
const prismaClientSingleton = () => {
  return new PrismaClient();
};

// Расширение globalThis для хранения экземпляра в режиме разработки
declare const globalThis: {
  prismaGlobal?: ReturnType<typeof prismaClientSingleton>;
} & typeof global;

// Создаём или повторно используем существующий экземпляр
const prisma = globalThis.prismaGlobal ?? prismaClientSingleton();

export default prisma;

// В режиме разработке сохраняем в globalThis, чтобы не создавать новый клиент при каждой перезагрузке
if (process.env['NODE_ENV'] !== 'production') globalThis.prismaGlobal = prisma;
