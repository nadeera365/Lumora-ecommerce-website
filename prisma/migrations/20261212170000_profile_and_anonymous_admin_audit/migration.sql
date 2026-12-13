-- This migration adds optional customer contact details and supports anonymous admin login audit events.
ALTER TABLE "User"
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "address" TEXT,
  ADD COLUMN "city" TEXT;

ALTER TABLE "AdminAuditLog"
  ALTER COLUMN "actorId" DROP NOT NULL,
  ADD COLUMN "attemptedEmail" TEXT;

ALTER TABLE "AdminAuditLog"
  DROP CONSTRAINT "AdminAuditLog_actorId_fkey",
  ADD CONSTRAINT "AdminAuditLog_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
