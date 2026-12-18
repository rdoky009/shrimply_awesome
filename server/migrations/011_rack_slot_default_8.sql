-- Single source of truth for rack capacity: a full 8-tank Shrimp Rack is available from day 1
-- (matches MAX_RACK_SLOTS = 8 in shared/sim/constants.ts and docs/ARCHITECTURE.md).
ALTER TABLE users
  ALTER COLUMN max_rack_slots SET DEFAULT 8;
