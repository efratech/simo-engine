/*
  Warnings:

  - You are about to drop the column `fileId` on the `WorkflowVersion` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[workflowFileId]` on the table `WorkflowVersion` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "WorkflowEventTimer" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "WorkflowVersion" DROP COLUMN "fileId",
ADD COLUMN     "workflowFileId" INTEGER;

-- CreateTable
CREATE TABLE "WorkflowFile" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "content" XML NOT NULL,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),

    CONSTRAINT "WorkflowFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowVersion_workflowFileId_key" ON "WorkflowVersion"("workflowFileId");

-- AddForeignKey
ALTER TABLE "WorkflowVersion" ADD CONSTRAINT "WorkflowVersion_workflowFileId_fkey" FOREIGN KEY ("workflowFileId") REFERENCES "WorkflowFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
