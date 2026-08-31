-- AlterTable
ALTER TABLE "WorkflowAction" ADD COLUMN     "source" TEXT;

-- AlterTable
ALTER TABLE "WorkflowInstanceStep" ALTER COLUMN "status" DROP NOT NULL;

-- CreateTable
CREATE TABLE "Seed" (
    "id" UUID NOT NULL,
    "seed_name" TEXT NOT NULL,
    "last_execution" TIMESTAMP(3)
);

-- CreateTable
CREATE TABLE "WorkflowInstanceToken" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "workflowInstanceId" INTEGER NOT NULL,
    "workflowInstanceStepId" INTEGER,
    "code" TEXT NOT NULL DEFAULT SUBSTRING((gen_random_uuid())::text FROM 1 FOR 8),
    "status" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowInstanceToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowInstanceActivity" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "status" INTEGER NOT NULL,
    "workflowInstanceId" INTEGER NOT NULL,
    "workflowInstanceStepId" INTEGER NOT NULL,
    "workflowInstanceTokenId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "io" INTEGER NOT NULL,
    "data" JSONB DEFAULT '{}',

    CONSTRAINT "WorkflowInstanceActivity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Seed_id_key" ON "Seed"("id");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowInstanceToken_uuid_key" ON "WorkflowInstanceToken"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowInstanceToken_code_key" ON "WorkflowInstanceToken"("code");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowInstanceActivity_uuid_key" ON "WorkflowInstanceActivity"("uuid");

-- AddForeignKey
ALTER TABLE "WorkflowInstanceToken" ADD CONSTRAINT "WorkflowInstanceToken_workflowInstanceId_fkey" FOREIGN KEY ("workflowInstanceId") REFERENCES "WorkflowInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowInstanceToken" ADD CONSTRAINT "WorkflowInstanceToken_workflowInstanceStepId_fkey" FOREIGN KEY ("workflowInstanceStepId") REFERENCES "WorkflowInstanceStep"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowInstanceActivity" ADD CONSTRAINT "WorkflowInstanceActivity_workflowInstanceId_fkey" FOREIGN KEY ("workflowInstanceId") REFERENCES "WorkflowInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowInstanceActivity" ADD CONSTRAINT "WorkflowInstanceActivity_workflowInstanceStepId_fkey" FOREIGN KEY ("workflowInstanceStepId") REFERENCES "WorkflowInstanceStep"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowInstanceActivity" ADD CONSTRAINT "WorkflowInstanceActivity_workflowInstanceTokenId_fkey" FOREIGN KEY ("workflowInstanceTokenId") REFERENCES "WorkflowInstanceToken"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
