-- Track the shrimp most recently nibbling each pellet so full shrimp cannot steal partly eaten pellets
ALTER TABLE tank_pellets
  ADD COLUMN IF NOT EXISTS last_eaten_by_shrimp_id UUID REFERENCES shrimp(id) ON DELETE SET NULL;
