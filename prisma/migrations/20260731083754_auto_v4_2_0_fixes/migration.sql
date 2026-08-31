-- AlterTable
ALTER TABLE "IntegrationHistory" ADD COLUMN     "request" JSONB,
ADD COLUMN     "userId" INTEGER;
