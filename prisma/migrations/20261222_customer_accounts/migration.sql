-- Additive-only migration for real customer accounts.
-- Preserves all existing users (including demo-user), orders, events, and confirmations.
-- Existing rows receive passwordHash = NULL and authType = 'eval'.

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "passwordHash" TEXT,
  ADD COLUMN IF NOT EXISTS "authType" TEXT NOT NULL DEFAULT 'eval';
