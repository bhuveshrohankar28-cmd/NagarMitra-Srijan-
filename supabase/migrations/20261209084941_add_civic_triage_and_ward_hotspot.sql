BEGIN;

CREATE TYPE municipal_department AS ENUM (
  'Solid Waste Management',
  'Water Supply & Sewerage',
  'Roads & Infrastructure',
  'Electrical & Lighting',
  'Public Health & Sanitation'
);

CREATE TYPE priority_code AS ENUM ('P1', 'P2', 'P3');

DO $$
DECLARE
  department_mapping RECORD;
  legacy_department_id UUID;
  canonical_department_id UUID;
BEGIN
  FOR department_mapping IN
    SELECT * FROM (VALUES
      ('Roads & Highways Department', 'Roads & Infrastructure'),
      ('Street Lighting & Power', 'Electrical & Lighting'),
      ('Water & Sewerage Authority', 'Water Supply & Sewerage'),
      ('Waste Management & Sanitation', 'Solid Waste Management'),
      ('General Public Works', 'Public Health & Sanitation')
    ) AS mappings(old_name, new_name)
  LOOP
    SELECT id INTO legacy_department_id
    FROM departments
    WHERE name = department_mapping.old_name;

    IF legacy_department_id IS NOT NULL THEN
      SELECT id INTO canonical_department_id
      FROM departments
      WHERE name = department_mapping.new_name;

      IF canonical_department_id IS NULL THEN
        UPDATE departments
        SET name = department_mapping.new_name
        WHERE id = legacy_department_id;
      ELSE
        UPDATE reports
        SET assigned_department_id = canonical_department_id
        WHERE assigned_department_id = legacy_department_id;

        UPDATE profiles
        SET department_id = canonical_department_id
        WHERE department_id = legacy_department_id;

        UPDATE report_assignments
        SET department_id = canonical_department_id
        WHERE department_id = legacy_department_id;

        DELETE FROM departments
        WHERE id = legacy_department_id;
      END IF;
    END IF;
  END LOOP;
END;
$$;

INSERT INTO departments (name, description, is_active) VALUES
  ('Solid Waste Management', 'Collection and safe removal of garbage, dumps, and dead animals.', true),
  ('Water Supply & Sewerage', 'Water supply, pipe failures, sewerage, and sewage overflow.', true),
  ('Roads & Infrastructure', 'Road surfaces, potholes, cave-ins, and footpaths.', true),
  ('Electrical & Lighting', 'Live electrical hazards, junction boxes, and public lighting.', true),
  ('Public Health & Sanitation', 'Stagnant water, pests, and public sanitation hazards.', true)
ON CONFLICT (name) DO NOTHING;

ALTER TABLE reports
  ADD COLUMN recommended_department municipal_department,
  ADD COLUMN ward_or_locality TEXT NOT NULL DEFAULT 'Unassigned Ward',
  ADD COLUMN landmark TEXT NOT NULL DEFAULT 'Not specified',
  ADD COLUMN defect_description TEXT NOT NULL DEFAULT 'Civic issue reported',
  ADD COLUMN reported_duration TEXT NOT NULL DEFAULT 'Not specified',
  ADD COLUMN priority_code priority_code NOT NULL DEFAULT 'P2',
  ADD COLUMN estimated_sla TEXT NOT NULL DEFAULT '24-48 Hours',
  ADD COLUMN bilingual_summary JSONB NOT NULL
    DEFAULT '{"en":"Triage summary is not available.","local":"तक्रारीचा सारांश उपलब्ध नाही."}'::jsonb,
  ADD COLUMN repeat_report_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN community_impact_escalated BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN hotspot_check_available BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT chk_reports_repeat_report_count CHECK (repeat_report_count >= 0),
  ADD CONSTRAINT chk_reports_bilingual_summary CHECK (
    jsonb_typeof(bilingual_summary) = 'object'
    AND jsonb_typeof(bilingual_summary->'en') = 'string'
    AND jsonb_typeof(bilingual_summary->'local') = 'string'
  );

ALTER TABLE reports
  ADD CONSTRAINT chk_reports_coordinate_pair CHECK (
    (latitude IS NULL AND longitude IS NULL)
    OR (
      latitude BETWEEN -90 AND 90
      AND longitude BETWEEN -180 AND 180
    )
  );

UPDATE reports AS report
SET recommended_department = COALESCE(
  CASE department.name
    WHEN 'Solid Waste Management' THEN 'Solid Waste Management'
    WHEN 'Water Supply & Sewerage' THEN 'Water Supply & Sewerage'
    WHEN 'Roads & Infrastructure' THEN 'Roads & Infrastructure'
    WHEN 'Electrical & Lighting' THEN 'Electrical & Lighting'
    WHEN 'Public Health & Sanitation' THEN 'Public Health & Sanitation'
  END,
  CASE report.final_category
    WHEN 'illegal_dumping' THEN 'Solid Waste Management'
    WHEN 'water_leak' THEN 'Water Supply & Sewerage'
    WHEN 'pothole' THEN 'Roads & Infrastructure'
    WHEN 'broken_streetlight' THEN 'Electrical & Lighting'
    ELSE 'Public Health & Sanitation'
  END
)::municipal_department
FROM departments AS department
WHERE report.assigned_department_id = department.id;

UPDATE reports
SET recommended_department = (CASE final_category
  WHEN 'illegal_dumping' THEN 'Solid Waste Management'
  WHEN 'water_leak' THEN 'Water Supply & Sewerage'
  WHEN 'pothole' THEN 'Roads & Infrastructure'
  WHEN 'broken_streetlight' THEN 'Electrical & Lighting'
  ELSE 'Public Health & Sanitation'
END)::municipal_department
WHERE recommended_department IS NULL;

UPDATE reports
SET priority_code = (CASE
  WHEN severity_level = 'critical' THEN 'P1'
  WHEN severity_level = 'low' THEN 'P3'
  ELSE 'P2'
END)::priority_code;

UPDATE reports AS report
SET bilingual_summary = jsonb_build_object(
  'en', COALESCE(
    (SELECT analysis.summary
     FROM report_ai_analyses AS analysis
     WHERE analysis.report_id = report.id
     ORDER BY analysis.created_at DESC
     LIMIT 1),
    'Civic issue reported at ' || report.location_text || '.'
  ),
  'local', 'नागरिक समस्या की शिकायत दर्ज की गई है।'
);

ALTER TABLE reports
  ALTER COLUMN recommended_department SET NOT NULL,
  ALTER COLUMN recommended_department SET DEFAULT 'Public Health & Sanitation';

CREATE INDEX idx_reports_hotspot_ward_open
  ON reports (ward_or_locality, submitted_at DESC)
  WHERE status IN ('submitted', 'under_review', 'assigned', 'in_progress');
CREATE INDEX idx_reports_hotspot_landmark_open
  ON reports (landmark, submitted_at DESC)
  WHERE status IN ('submitted', 'under_review', 'assigned', 'in_progress');

DROP FUNCTION IF EXISTS create_citizen_report_transaction(
  TEXT,
  TEXT,
  issue_category,
  TEXT,
  NUMERIC,
  NUMERIC,
  TEXT,
  TEXT,
  TEXT,
  BOOLEAN,
  TEXT,
  issue_category,
  NUMERIC,
  severity_level,
  NUMERIC,
  TEXT,
  TEXT,
  TEXT,
  TEXT
);

CREATE FUNCTION create_citizen_report_transaction(
  p_tracking_code TEXT,
  p_description TEXT,
  p_citizen_category issue_category,
  p_location_text TEXT,
  p_latitude NUMERIC DEFAULT NULL,
  p_longitude NUMERIC DEFAULT NULL,
  p_contact_name TEXT DEFAULT NULL,
  p_contact_email TEXT DEFAULT NULL,
  p_contact_phone TEXT DEFAULT NULL,
  p_consent_contact BOOLEAN DEFAULT false,
  p_ai_summary TEXT DEFAULT NULL,
  p_ai_category issue_category DEFAULT NULL,
  p_category_confidence NUMERIC DEFAULT 0.00,
  p_severity_level severity_level DEFAULT 'medium',
  p_severity_score NUMERIC DEFAULT 50.00,
  p_severity_rationale TEXT DEFAULT NULL,
  p_provider TEXT DEFAULT 'fallback',
  p_model TEXT DEFAULT 'none',
  p_prompt_version TEXT DEFAULT 'v1',
  p_recommended_department TEXT DEFAULT 'Public Health & Sanitation',
  p_ward_or_locality TEXT DEFAULT 'Unassigned Ward',
  p_landmark TEXT DEFAULT 'Not specified',
  p_defect_description TEXT DEFAULT 'Civic issue reported',
  p_reported_duration TEXT DEFAULT 'Not specified',
  p_priority_code priority_code DEFAULT 'P2',
  p_bilingual_summary JSONB DEFAULT
    '{"en":"Triage summary is not available.","local":"तक्रारीचा सारांश उपलब्ध नाही."}'::jsonb,
  p_repeat_report_count INTEGER DEFAULT 0,
  p_community_impact_escalated BOOLEAN DEFAULT false,
  p_hotspot_check_available BOOLEAN DEFAULT false
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_report_id UUID;
  v_final_cat issue_category;
  v_department_id UUID;
  v_normalized_ward TEXT;
  v_normalized_landmark TEXT;
  v_normalized_defect TEXT;
  v_repeat_report_count INTEGER;
  v_priority_code priority_code;
  v_estimated_sla TEXT;
  v_community_impact_escalated BOOLEAN;
BEGIN
  IF p_latitude IS NULL OR p_longitude IS NULL
    OR p_latitude < -90 OR p_latitude > 90
    OR p_longitude < -180 OR p_longitude > 180 THEN
    RAISE EXCEPTION 'A valid map or GPS coordinate is required for every report.';
  END IF;

  v_final_cat := COALESCE(p_ai_category, p_citizen_category, 'other');
  v_normalized_ward := lower(regexp_replace(trim(COALESCE(p_ward_or_locality, '')), '[^[:alnum:][:space:]]', '', 'g'));
  v_normalized_landmark := lower(regexp_replace(trim(COALESCE(p_landmark, '')), '[^[:alnum:][:space:]]', '', 'g'));
  v_normalized_defect := lower(regexp_replace(trim(COALESCE(p_defect_description, '')), '[^[:alnum:][:space:]]', '', 'g'));

  IF v_normalized_ward <> 'unassigned ward' AND v_normalized_ward <> '' THEN
    PERFORM pg_advisory_xact_lock(1, hashtext('ward:' || v_normalized_ward));
  END IF;
  IF v_normalized_landmark <> 'not specified' AND v_normalized_landmark <> '' THEN
    PERFORM pg_advisory_xact_lock(1, hashtext('landmark:' || v_normalized_landmark));
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_repeat_report_count
  FROM reports AS prior_report
  WHERE prior_report.final_category = v_final_cat
    AND prior_report.status IN ('submitted', 'under_review', 'assigned', 'in_progress')
    AND prior_report.submitted_at >= now() - INTERVAL '72 hours'
    AND v_normalized_defect <> ''
    AND lower(regexp_replace(trim(prior_report.defect_description), '[^[:alnum:][:space:]]', '', 'g')) = v_normalized_defect
    AND (
      (
        v_normalized_ward <> 'unassigned ward'
        AND v_normalized_ward <> ''
        AND lower(regexp_replace(trim(prior_report.ward_or_locality), '[^[:alnum:][:space:]]', '', 'g')) = v_normalized_ward
      )
      OR
      (
        v_normalized_landmark <> 'not specified'
        AND v_normalized_landmark <> ''
        AND lower(regexp_replace(trim(prior_report.landmark), '[^[:alnum:][:space:]]', '', 'g')) = v_normalized_landmark
      )
    );

  v_repeat_report_count := GREATEST(v_repeat_report_count, COALESCE(p_repeat_report_count, 0));
  v_priority_code := COALESCE(p_priority_code, 'P2');
  v_community_impact_escalated :=
    COALESCE(p_community_impact_escalated, false) OR v_repeat_report_count >= 2;

  IF v_priority_code = 'P2' AND v_repeat_report_count >= 2 THEN
    v_priority_code := 'P1';
  END IF;

  v_estimated_sla := CASE v_priority_code
    WHEN 'P1' THEN '4 Hours (Emergency)'
    WHEN 'P3' THEN '72 Hours'
    ELSE '24-48 Hours'
  END;

  SELECT id INTO v_department_id
  FROM departments
  WHERE name = p_recommended_department::TEXT AND is_active = true
  LIMIT 1;

  INSERT INTO reports (
    tracking_code,
    description,
    citizen_category,
    final_category,
    status,
    severity_level,
    severity_score,
    location_text,
    latitude,
    longitude,
    assigned_department_id,
    analysis_status,
    recommended_department,
    ward_or_locality,
    landmark,
    defect_description,
    reported_duration,
    priority_code,
    estimated_sla,
    bilingual_summary,
    repeat_report_count,
    community_impact_escalated,
    hotspot_check_available
  ) VALUES (
    p_tracking_code,
    p_description,
    p_citizen_category,
    v_final_cat,
    'submitted',
    p_severity_level,
    p_severity_score,
    p_location_text,
    p_latitude,
    p_longitude,
    v_department_id,
    CASE WHEN p_ai_summary IS NOT NULL THEN 'completed'::analysis_status ELSE 'fallback'::analysis_status END,
    p_recommended_department::municipal_department,
    COALESCE(NULLIF(trim(p_ward_or_locality), ''), 'Unassigned Ward'),
    COALESCE(NULLIF(trim(p_landmark), ''), 'Not specified'),
    COALESCE(NULLIF(trim(p_defect_description), ''), 'Civic issue reported'),
    COALESCE(NULLIF(trim(p_reported_duration), ''), 'Not specified'),
    v_priority_code,
    v_estimated_sla,
    p_bilingual_summary,
    v_repeat_report_count,
    v_community_impact_escalated,
    p_hotspot_check_available
  )
  RETURNING id INTO v_report_id;

  IF p_contact_name IS NOT NULL OR p_contact_email IS NOT NULL OR p_contact_phone IS NOT NULL THEN
    INSERT INTO report_contacts (report_id, name, email, phone, consent_to_contact)
    VALUES (v_report_id, p_contact_name, p_contact_email, p_contact_phone, p_consent_contact);
  END IF;

  IF p_ai_summary IS NOT NULL THEN
    INSERT INTO report_ai_analyses (
      report_id,
      summary,
      category,
      category_confidence,
      severity_level,
      severity_score,
      severity_rationale,
      department_recommendation,
      raw_output,
      provider,
      model,
      prompt_version
    ) VALUES (
      v_report_id,
      p_ai_summary,
      v_final_cat,
      p_category_confidence,
      p_severity_level,
      p_severity_score,
      COALESCE(p_severity_rationale, 'Initial analysis'),
      p_recommended_department::TEXT,
      jsonb_build_object(
        'wardOrLocality', p_ward_or_locality,
        'landmark', p_landmark,
        'defectDescription', p_defect_description,
        'reportedDuration', p_reported_duration,
        'priorityCode', v_priority_code,
        'estimatedSla', v_estimated_sla,
        'bilingualSummary', p_bilingual_summary,
        'repeatReportCount', v_repeat_report_count,
        'communityImpactEscalated', v_community_impact_escalated
      ),
      p_provider,
      p_model,
      p_prompt_version
    );
  END IF;

  INSERT INTO report_status_history (report_id, from_status, to_status, note, visibility)
  VALUES (
    v_report_id,
    NULL,
    'submitted',
    'Report submitted and routed to ' || p_recommended_department::TEXT || '.',
    'public'
  );

  RETURN v_report_id;
END;
$$;

COMMIT;