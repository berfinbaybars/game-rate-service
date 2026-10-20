-- Refuse lossy conversion: resolve any old fractional or out-of-range ratings first.
BEGIN;
LOCK TABLE "reviews" IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "reviews" WHERE rating < 1 OR rating > 10 OR rating <> trunc(rating)) THEN
    RAISE EXCEPTION 'Review ratings must be whole numbers from 1 to 10 before migrating';
  END IF;
END $$;
ALTER TABLE "reviews" DROP CONSTRAINT IF EXISTS "reviews_rating_range_check";
ALTER TABLE "reviews" ALTER COLUMN "rating" TYPE INTEGER USING "rating"::integer;
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_rating_range_check" CHECK (rating BETWEEN 1 AND 10);
CREATE INDEX "reviews_game_id_created_at_id_idx" ON "reviews" ("game_id", "created_at" DESC, "id" DESC);
CREATE INDEX "reviews_user_id_created_at_id_idx" ON "reviews" ("user_id", "created_at" DESC, "id" DESC);
COMMIT;
