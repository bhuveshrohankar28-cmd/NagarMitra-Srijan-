-- Seed File: Initial Departments & Test Data

-- Insert Default City Departments
INSERT INTO departments (id, name, description, is_active) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Solid Waste Management', 'Collection and safe removal of garbage, dumps, and dead animals.', true),
  ('22222222-2222-2222-2222-222222222222', 'Water Supply & Sewerage', 'Water supply, pipe failures, sewerage, and sewage overflow.', true),
  ('33333333-3333-3333-3333-333333333333', 'Roads & Infrastructure', 'Road surfaces, potholes, cave-ins, and footpaths.', true),
  ('44444444-4444-4444-4444-444444444444', 'Electrical & Lighting', 'Live electrical hazards, junction boxes, and public lighting.', true),
  ('55555555-5555-5555-5555-555555555555', 'Public Health & Sanitation', 'Stagnant water, pests, and public sanitation hazards.', true)
ON CONFLICT (name) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    is_active = EXCLUDED.is_active;
