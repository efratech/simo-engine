-- DropIndex
DROP INDEX "WorkflowInstanceToken_code_key";


-- CreateTable
CREATE TABLE "ChatbotConversation" (
    "id" SERIAL NOT NULL,
    "type" INTEGER NOT NULL DEFAULT 0,
    "userType" TEXT NOT NULL DEFAULT 'public',
    "ip" TEXT,
    "browser" TEXT,
    "userId" INTEGER,
    "createdByUserId" INTEGER,
    "userAgentData" JSONB,  
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChatbotConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatbotMessage" (
    "id" SERIAL NOT NULL,
    "conversationId" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatbotMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeBaseCategory" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL DEFAULT gen_random_uuid(),
    "title" TEXT NOT NULL,
    "description" TEXT,
    "createdByUserId" INTEGER,
    "updatedByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),

    CONSTRAINT "KnowledgeBaseCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeBase" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT,
    "categoryId" INTEGER,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),
    "createdByUserId" INTEGER,
    "updatedByUserId" INTEGER,
    "count" INTEGER DEFAULT 0,

    CONSTRAINT "KnowledgeBase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatbotQuestion" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL DEFAULT gen_random_uuid(),
    "question" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "count" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),
    "createdByUserId" INTEGER,
    "updatedByUserId" INTEGER,

    CONSTRAINT "ChatbotQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatbotSetting" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL DEFAULT gen_random_uuid(),
    "value" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),
    "createdByUserId" INTEGER,
    "updatedByUserId" INTEGER,

    CONSTRAINT "ChatbotSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatbotWebsite" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL DEFAULT gen_random_uuid(),
    "title" TEXT NOT NULL,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" INTEGER,
    "updatedByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),

    CONSTRAINT "ChatbotWebsite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatbotWebsitePage" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL DEFAULT gen_random_uuid(),
    "websiteId" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "content" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUpdatedAt" TIMESTAMP(3),
    "sourceLastModified" TIMESTAMP(3),

    CONSTRAINT "ChatbotWebsitePage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "KnowledgeBaseCategory_uuid_key" ON "KnowledgeBaseCategory"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "KnowledgeBase_uuid_key" ON "KnowledgeBase"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "ChatbotQuestion_uuid_key" ON "ChatbotQuestion"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "ChatbotSetting_uuid_key" ON "ChatbotSetting"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "ChatbotWebsite_uuid_key" ON "ChatbotWebsite"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "ChatbotWebsitePage_uuid_key" ON "ChatbotWebsitePage"("uuid");

-- CreateIndex
CREATE INDEX "ChatbotWebsitePage_websiteId_idx" ON "ChatbotWebsitePage"("websiteId");

-- AddForeignKey
ALTER TABLE "ChatbotMessage" ADD CONSTRAINT "ChatbotMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "ChatbotConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeBase" ADD CONSTRAINT "KnowledgeBase_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "KnowledgeBaseCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatbotWebsitePage" ADD CONSTRAINT "ChatbotWebsitePage_websiteId_fkey" FOREIGN KEY ("websiteId") REFERENCES "ChatbotWebsite"("id") ON DELETE CASCADE ON UPDATE CASCADE;


/*
  Warnings:

  - You are about to drop the column `categoryId` on the `KnowledgeBase` table. All the data in the column will be lost.
  - You are about to drop the `KnowledgeBaseCategory` table. If the table is not empty, all the data it contains will be lost.

*/



-- DropForeignKey
ALTER TABLE "KnowledgeBase" DROP CONSTRAINT "KnowledgeBase_categoryId_fkey";

-- AlterTable
ALTER TABLE "ChatbotQuestion" ALTER COLUMN "uuid" DROP DEFAULT;

-- AlterTable
ALTER TABLE "ChatbotSetting" ALTER COLUMN "uuid" DROP DEFAULT;

-- AlterTable
ALTER TABLE "ChatbotWebsite" ALTER COLUMN "uuid" DROP DEFAULT;

-- AlterTable
ALTER TABLE "ChatbotWebsitePage" ALTER COLUMN "uuid" DROP DEFAULT;

-- AlterTable
ALTER TABLE "KnowledgeBase" DROP COLUMN "categoryId",
ALTER COLUMN "uuid" DROP DEFAULT;

-- DropTable
DROP TABLE "KnowledgeBaseCategory";


-- CreateTable
CREATE TABLE "Hook" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "workflowEventMessageCode" TEXT,
    "createToken" UUID NOT NULL,
    "createdByUserId" INTEGER NOT NULL,
    "updatedByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Hook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HookSubmission" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "hookId" INTEGER NOT NULL,
    "dataJson" JSONB NOT NULL,
    "dataOriginal" TEXT,
    "dataFormat" TEXT,
    "status" INTEGER NOT NULL DEFAULT 1,
    "createdByUserId" INTEGER,
    "updatedByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "HookSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Hook_uuid_key" ON "Hook"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "Hook_createToken_key" ON "Hook"("createToken");

-- CreateIndex
CREATE UNIQUE INDEX "HookSubmission_uuid_key" ON "HookSubmission"("uuid");

-- AddForeignKey
ALTER TABLE "HookSubmission" ADD CONSTRAINT "HookSubmission_hookId_fkey" FOREIGN KEY ("hookId") REFERENCES "Hook"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "SpaceType" AS ENUM ('PRIVATE', 'COLLABORATIVE', 'SYSTEM');

-- CreateTable
CREATE TABLE "File" (
    "id" SERIAL NOT NULL,
    "uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "size" BIGINT NOT NULL,
    "s3ObjectKey" TEXT NOT NULL,
    "spaceId" INTEGER,
    "folderId" INTEGER,
    "updatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    "createdByUserId" INTEGER,
    "updatedByUserId" INTEGER,

    CONSTRAINT "File_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Folder" (
    "id" SERIAL NOT NULL,
    "uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "spaceId" INTEGER NOT NULL,
    "parentFolderId" INTEGER,
    "refUuid" TEXT,
    "refCode" TEXT,
    "createdByUserId" INTEGER,
    "updatedByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Folder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Space" (
    "id" SERIAL NOT NULL,
    "uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "SpaceType" NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "icon" TEXT,
    "code" TEXT,
    "createdByUserId" INTEGER,
    "updatedByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Space_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "File_uuid_key" ON "File"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "Folder_uuid_key" ON "Folder"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "Folder_refUuid_key" ON "Folder"("refUuid");

-- CreateIndex
CREATE UNIQUE INDEX "Space_uuid_key" ON "Space"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "Space_code_key" ON "Space"("code");

-- AddForeignKey
ALTER TABLE "File" ADD CONSTRAINT "File_spaceId_fkey" FOREIGN KEY ("spaceId") REFERENCES "Space"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "File" ADD CONSTRAINT "File_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "Folder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Folder" ADD CONSTRAINT "Folder_parentFolderId_fkey" FOREIGN KEY ("parentFolderId") REFERENCES "Folder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Folder" ADD CONSTRAINT "Folder_spaceId_fkey" FOREIGN KEY ("spaceId") REFERENCES "Space"("id") ON DELETE RESTRICT ON UPDATE CASCADE;