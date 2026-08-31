/*
  Warnings:

  - You are about to drop the column `fileId` on the `Workflow` table. All the data in the column will be lost.
  - You are about to drop the column `fileVersion` on the `Workflow` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Workflow" DROP COLUMN "fileId",
DROP COLUMN "fileVersion";

-- AlterTable
ALTER TABLE "WorkflowVersion" ADD COLUMN     "fileId" INTEGER;
