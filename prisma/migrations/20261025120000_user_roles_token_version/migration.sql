-- Roles: catalog writes are admin-only. Promote your first admin with:
--   UPDATE "users" SET "role" = 'ADMIN' WHERE "email" = 'you@example.com';
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

ALTER TABLE "users"
  ADD COLUMN "role" "UserRole" NOT NULL DEFAULT 'USER',
  ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0;

-- Emails are now stored trimmed and lowercased. This fails on the unique index if two
-- existing accounts differ only by case; merge or rename one of them first.
UPDATE "users" SET "email" = lower(btrim("email")) WHERE "email" <> lower(btrim("email"));

-- The gateway owns sessions (JWTs); the unused auth-key table is removed.
DROP TABLE "auths";
