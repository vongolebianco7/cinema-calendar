-- Additive only. Apply once after exact-source CI/release proof and Free quota check.
BEGIN;
CREATE TABLE IF NOT EXISTS "SearchMiss" (
 "day" DATE NOT NULL DEFAULT CURRENT_DATE,
 "term" TEXT NOT NULL CHECK (char_length("term") BETWEEN 2 AND 40),
 "count" INTEGER NOT NULL CHECK ("count" BETWEEN 1 AND 1000),
 PRIMARY KEY ("day","term")
);
COMMIT;
