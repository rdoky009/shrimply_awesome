-- Align fresh-install defaults with the Hardcore Breeder balance pass without rewriting 006:
-- new accounts start with 2 rack slots (expandable to 8) and stoichiometrically consistent TDS.
ALTER TABLE users
  ALTER COLUMN max_rack_slots SET DEFAULT 2;

ALTER TABLE tanks
  ALTER COLUMN tds SET DEFAULT 185.0;
