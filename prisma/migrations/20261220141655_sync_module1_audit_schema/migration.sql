/*
  Warnings:

  - You are about to drop the column `actorId` on the `AdminAuditLog` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "AdminAuditLog" DROP CONSTRAINT "AdminAuditLog_actorId_fkey";

-- DropIndex
DROP INDEX "AdminAuditLog_actorId_idx";

-- AlterTable
ALTER TABLE "AdminAuditLog" DROP COLUMN "actorId",
ADD COLUMN     "adminId" TEXT;

-- CreateIndex
CREATE INDEX "AdminAuditLog_adminId_idx" ON "AdminAuditLog"("adminId");

-- AddForeignKey
ALTER TABLE "AdminAuditLog" ADD CONSTRAINT "AdminAuditLog_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
