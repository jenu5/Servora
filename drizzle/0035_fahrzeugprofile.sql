CREATE TABLE vehicle_profiles (
  staff_id TEXT PRIMARY KEY NOT NULL REFERENCES staff(id),
  brand TEXT NOT NULL,
  model TEXT NOT NULL,
  plate TEXT NOT NULL
);
