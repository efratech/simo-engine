-- AlterTable
ALTER TABLE "Workflow" ADD COLUMN     "deleteOldInstances" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "maxNoOfInstances" INTEGER;
