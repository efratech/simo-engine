/*
  Warnings:

  - You are about to drop the column `refType` on the `WorkflowData` table. All the data in the column will be lost.
  - You are about to drop the column `refType` on the `WorkflowEventQueue` table. All the data in the column will be lost.
  - You are about to drop the column `refType` on the `WorkflowInstanceRef` table. All the data in the column will be lost.
  - You are about to drop the column `published` on the `WorkflowVersion` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[uuid]` on the table `WorkflowEventMessage` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[uuid]` on the table `WorkflowEventQueue` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[uuid]` on the table `WorkflowEventSignal` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[uuid]` on the table `WorkflowEventTimer` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[uuid]` on the table `WorkflowInstance` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[uuid]` on the table `WorkflowInstanceRef` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[uuid]` on the table `WorkflowInstanceStep` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[uuid]` on the table `WorkflowVersion` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[uuid]` on the table `WorkflowVersionStep` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `refCode` to the `WorkflowData` table without a default value. This is not possible if the table is not empty.
  - The required column `uuid` was added to the `WorkflowEventMessage` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.
  - Added the required column `refCode` to the `WorkflowEventQueue` table without a default value. This is not possible if the table is not empty.
  - The required column `uuid` was added to the `WorkflowEventQueue` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.
  - The required column `uuid` was added to the `WorkflowEventSignal` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.
  - The required column `uuid` was added to the `WorkflowEventTimer` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.
  - The required column `uuid` was added to the `WorkflowInstance` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.
  - Added the required column `refCode` to the `WorkflowInstanceRef` table without a default value. This is not possible if the table is not empty.
  - The required column `uuid` was added to the `WorkflowInstanceRef` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.
  - The required column `uuid` was added to the `WorkflowInstanceStep` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.
  - The required column `uuid` was added to the `WorkflowVersion` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.
  - The required column `uuid` was added to the `WorkflowVersionStep` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.

*/
-- AlterTable
ALTER TABLE "WorkflowData" DROP COLUMN "refType",
ADD COLUMN     "refCode" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "WorkflowEventMessage" ADD COLUMN     "uuid" UUID NOT NULL;

-- AlterTable
ALTER TABLE "WorkflowEventQueue" DROP COLUMN "refType",
ADD COLUMN     "refCode" TEXT NOT NULL,
ADD COLUMN     "uuid" UUID NOT NULL;

-- AlterTable
ALTER TABLE "WorkflowEventSignal" ADD COLUMN     "uuid" UUID NOT NULL;

-- AlterTable
ALTER TABLE "WorkflowEventTimer" ADD COLUMN     "executionStatus" INTEGER DEFAULT 1,
ADD COLUMN     "lastExecution" TIMESTAMP(3),
ADD COLUMN     "nextExecution" TIMESTAMP(3),
ADD COLUMN     "timeZone" TEXT DEFAULT 'Europe/Bucharest',
ADD COLUMN     "uuid" UUID NOT NULL;

-- AlterTable
ALTER TABLE "WorkflowInstance" ADD COLUMN     "uuid" UUID NOT NULL;

-- AlterTable
ALTER TABLE "WorkflowInstanceRef" DROP COLUMN "refType",
ADD COLUMN     "refCode" TEXT NOT NULL,
ADD COLUMN     "uuid" UUID NOT NULL;

-- AlterTable
ALTER TABLE "WorkflowInstanceStep" ADD COLUMN     "uuid" UUID NOT NULL;

-- AlterTable
ALTER TABLE "WorkflowVersion" DROP COLUMN "published",
ADD COLUMN     "publishStatus" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "uuid" UUID NOT NULL;

-- AlterTable
ALTER TABLE "WorkflowVersionStep" ADD COLUMN     "uuid" UUID NOT NULL;

-- CreateTable
CREATE TABLE "WorkflowGroup" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowAction" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "workflowGroupCode" TEXT,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "fieldsUrl" TEXT,
    "fieldsMethod" TEXT,
    "actionMethod" TEXT NOT NULL,
    "actionUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowRef" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "workflowGroupCode" TEXT,
    "infoUrl" TEXT NOT NULL,
    "infoMethod" TEXT NOT NULL DEFAULT 'GET',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowRef_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowGroup_uuid_key" ON "WorkflowGroup"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowGroup_code_key" ON "WorkflowGroup"("code");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowAction_uuid_key" ON "WorkflowAction"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowAction_code_key" ON "WorkflowAction"("code");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowRef_uuid_key" ON "WorkflowRef"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowRef_code_key" ON "WorkflowRef"("code");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowEventMessage_uuid_key" ON "WorkflowEventMessage"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowEventQueue_uuid_key" ON "WorkflowEventQueue"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowEventSignal_uuid_key" ON "WorkflowEventSignal"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowEventTimer_uuid_key" ON "WorkflowEventTimer"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowInstance_uuid_key" ON "WorkflowInstance"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowInstanceRef_uuid_key" ON "WorkflowInstanceRef"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowInstanceStep_uuid_key" ON "WorkflowInstanceStep"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowVersion_uuid_key" ON "WorkflowVersion"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowVersionStep_uuid_key" ON "WorkflowVersionStep"("uuid");

-- AddForeignKey
ALTER TABLE "WorkflowInstanceRef" ADD CONSTRAINT "WorkflowInstanceRef_refCode_fkey" FOREIGN KEY ("refCode") REFERENCES "WorkflowRef"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowData" ADD CONSTRAINT "WorkflowData_refCode_fkey" FOREIGN KEY ("refCode") REFERENCES "WorkflowRef"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowEventQueue" ADD CONSTRAINT "WorkflowEventQueue_refCode_fkey" FOREIGN KEY ("refCode") REFERENCES "WorkflowRef"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowAction" ADD CONSTRAINT "WorkflowAction_workflowGroupCode_fkey" FOREIGN KEY ("workflowGroupCode") REFERENCES "WorkflowGroup"("code") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowRef" ADD CONSTRAINT "WorkflowRef_workflowGroupCode_fkey" FOREIGN KEY ("workflowGroupCode") REFERENCES "WorkflowGroup"("code") ON DELETE SET NULL ON UPDATE CASCADE;
