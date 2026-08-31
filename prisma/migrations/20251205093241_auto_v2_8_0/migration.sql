-- CreateTable
CREATE TABLE "ManualActionRequiredFallback" (
    "id" SERIAL NOT NULL,
    "action" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManualActionRequiredFallback_pkey" PRIMARY KEY ("id")
);
