-- Idempotent Vidarbha judging dataset: twelve reports across Amravati, Akola,
-- Yavatmal, and Nagpur, including an escalating Rajapeth waste hotspot.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM reports WHERE tracking_code = 'TRK-VID-RJ-001') THEN
    PERFORM create_citizen_report_transaction(
      p_tracking_code := 'TRK-VID-RJ-001',
      p_description := 'Ward 12, Rajapeth: household waste has not been collected for three days.',
      p_citizen_category := 'illegal_dumping'::issue_category,
      p_location_text := 'Ward 12, Rajapeth, Amravati, Maharashtra',
      p_latitude := 20.9265,
      p_longitude := 77.7543,
      p_ai_summary := 'Uncollected household waste is accumulating in Ward 12.',
      p_ai_category := 'illegal_dumping'::issue_category,
      p_category_confidence := 0.96,
      p_severity_level := 'medium'::severity_level,
      p_severity_score := 56,
      p_severity_rationale := 'Waste collection has been missed for three days.',
      p_provider := 'demo',
      p_model := 'vidarbha-demo',
      p_prompt_version := 'vidarbha-demo-v1',
      p_recommended_department := 'Solid Waste Management'::municipal_department,
      p_ward_or_locality := 'Ward 12, Rajapeth',
      p_landmark := 'Rajapeth Market',
      p_defect_description := 'Uncollected municipal waste',
      p_reported_duration := '3 days',
      p_priority_code := 'P2'::priority_code,
      p_bilingual_summary := '{"en":"Waste has not been collected in Ward 12 for three days.","local":"प्रभाग १२, राजापेठ येथे तीन दिवसांपासून कचरा उचललेला नाही."}'::jsonb,
      p_hotspot_check_available := true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM reports WHERE tracking_code = 'TRK-VID-RJ-002') THEN
    PERFORM create_citizen_report_transaction(
      p_tracking_code := 'TRK-VID-RJ-002',
      p_description := 'The same Rajapeth Market waste point remains uncleared after the scheduled pickup.',
      p_citizen_category := 'illegal_dumping'::issue_category,
      p_location_text := 'Ward 12, Rajapeth, Amravati, Maharashtra',
      p_latitude := 20.9266,
      p_longitude := 77.7544,
      p_ai_summary := 'Missed waste pickup at the Rajapeth Market collection point.',
      p_ai_category := 'illegal_dumping'::issue_category,
      p_category_confidence := 0.94,
      p_severity_level := 'medium'::severity_level,
      p_severity_score := 58,
      p_severity_rationale := 'The collection point remains unserviced.',
      p_provider := 'demo',
      p_model := 'vidarbha-demo',
      p_prompt_version := 'vidarbha-demo-v1',
      p_recommended_department := 'Solid Waste Management'::municipal_department,
      p_ward_or_locality := 'Ward 12, Rajapeth',
      p_landmark := 'Rajapeth Market',
      p_defect_description := 'Uncollected municipal waste',
      p_reported_duration := '3 days',
      p_priority_code := 'P2'::priority_code,
      p_bilingual_summary := '{"en":"The Rajapeth Market waste point is still uncleared.","local":"राजापेठ बाजारातील कचरा संकलनाचे ठिकाण अजूनही स्वच्छ केलेले नाही."}'::jsonb,
      p_hotspot_check_available := true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM reports WHERE tracking_code = 'TRK-VID-RJ-003') THEN
    PERFORM create_citizen_report_transaction(
      p_tracking_code := 'TRK-VID-RJ-003',
      p_description := 'A third resident reports the uncollected waste heap beside Rajapeth Market.',
      p_citizen_category := 'illegal_dumping'::issue_category,
      p_location_text := 'Ward 12, Rajapeth, Amravati, Maharashtra',
      p_latitude := 20.9264,
      p_longitude := 77.7542,
      p_ai_summary := 'Repeated uncollected waste reports at Rajapeth Market.',
      p_ai_category := 'illegal_dumping'::issue_category,
      p_category_confidence := 0.97,
      p_severity_level := 'high'::severity_level,
      p_severity_score := 72,
      p_severity_rationale := 'Multiple residents report the same unresolved collection point.',
      p_provider := 'demo',
      p_model := 'vidarbha-demo',
      p_prompt_version := 'vidarbha-demo-v1',
      p_recommended_department := 'Solid Waste Management'::municipal_department,
      p_ward_or_locality := 'Ward 12, Rajapeth',
      p_landmark := 'Rajapeth Market',
      p_defect_description := 'Uncollected municipal waste',
      p_reported_duration := '3 days',
      p_priority_code := 'P2'::priority_code,
      p_bilingual_summary := '{"en":"Three residents have reported uncollected waste at Rajapeth Market.","local":"राजापेठ बाजारातील न उचललेल्या कचऱ्याबद्दल तीन रहिवाशांनी तक्रार केली आहे."}'::jsonb,
      p_hotspot_check_available := true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM reports WHERE tracking_code = 'TRK-VID-AM-004') THEN
    PERFORM create_citizen_report_transaction(
      p_tracking_code := 'TRK-VID-AM-004',
      p_description := 'A live electrical wire has fallen across the road near Irwin Square.',
      p_citizen_category := 'broken_streetlight'::issue_category,
      p_location_text := 'Irwin Square, Amravati, Maharashtra',
      p_latitude := 20.9343,
      p_longitude := 77.7521,
      p_ai_summary := 'A fallen live wire is creating an immediate public safety hazard.',
      p_ai_category := 'broken_streetlight'::issue_category,
      p_category_confidence := 0.99,
      p_severity_level := 'critical'::severity_level,
      p_severity_score := 96,
      p_severity_rationale := 'A live electrical wire is exposed where pedestrians and vehicles pass.',
      p_provider := 'demo',
      p_model := 'vidarbha-demo',
      p_prompt_version := 'vidarbha-demo-v1',
      p_recommended_department := 'Electrical & Lighting'::municipal_department,
      p_ward_or_locality := 'Irwin Square, Amravati',
      p_landmark := 'Irwin Square',
      p_defect_description := 'Fallen live electrical wire',
      p_reported_duration := 'Just now',
      p_priority_code := 'P1'::priority_code,
      p_bilingual_summary := '{"en":"A live electrical wire has fallen near Irwin Square.","local":"इरविन चौकाजवळ जिवंत विद्युत तार रस्त्यावर पडली आहे."}'::jsonb,
      p_hotspot_check_available := true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM reports WHERE tracking_code = 'TRK-VID-AM-005') THEN
    PERFORM create_citizen_report_transaction(
      p_tracking_code := 'TRK-VID-AM-005',
      p_description := 'An uncovered manhole is open beside the footpath in Camp Area.',
      p_citizen_category := 'other'::issue_category,
      p_location_text := 'Camp Area, Amravati, Maharashtra',
      p_latitude := 20.934,
      p_longitude := 77.742,
      p_ai_summary := 'An uncovered manhole creates a fall hazard beside the Camp Area footpath.',
      p_ai_category := 'other'::issue_category,
      p_category_confidence := 0.95,
      p_severity_level := 'critical'::severity_level,
      p_severity_score := 91,
      p_severity_rationale := 'The uncovered manhole is a direct risk to pedestrians.',
      p_provider := 'demo',
      p_model := 'vidarbha-demo',
      p_prompt_version := 'vidarbha-demo-v1',
      p_recommended_department := 'Water Supply & Sewerage'::municipal_department,
      p_ward_or_locality := 'Camp Area, Amravati',
      p_landmark := 'Camp Area footpath',
      p_defect_description := 'Uncovered public manhole',
      p_reported_duration := 'Just now',
      p_priority_code := 'P1'::priority_code,
      p_bilingual_summary := '{"en":"An uncovered manhole is open beside the Camp Area footpath.","local":"कॅम्प परिसरातील पदपथाजवळ उघडे मॅनहोल आहे."}'::jsonb,
      p_hotspot_check_available := true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM reports WHERE tracking_code = 'TRK-VID-AM-006') THEN
    PERFORM create_citizen_report_transaction(
      p_tracking_code := 'TRK-VID-AM-006',
      p_description := 'Sewage is overflowing from the drain onto Badnera Road and reaching nearby shops.',
      p_citizen_category := 'water_leak'::issue_category,
      p_location_text := 'Badnera Road, Amravati, Maharashtra',
      p_latitude := 20.8344,
      p_longitude := 77.735,
      p_ai_summary := 'Sewage overflow is reaching the public road and nearby businesses.',
      p_ai_category := 'water_leak'::issue_category,
      p_category_confidence := 0.96,
      p_severity_level := 'high'::severity_level,
      p_severity_score := 88,
      p_severity_rationale := 'Sewage on a public road presents a contamination risk.',
      p_provider := 'demo',
      p_model := 'vidarbha-demo',
      p_prompt_version := 'vidarbha-demo-v1',
      p_recommended_department := 'Water Supply & Sewerage'::municipal_department,
      p_ward_or_locality := 'Badnera Road, Amravati',
      p_landmark := 'Badnera Road shops',
      p_defect_description := 'Sewage overflow',
      p_reported_duration := '2 hours',
      p_priority_code := 'P1'::priority_code,
      p_bilingual_summary := '{"en":"Sewage is overflowing onto Badnera Road near local shops.","local":"बडनेरा रस्त्यावरील दुकानांजवळ सांडपाणी रस्त्यावर वाहत आहे."}'::jsonb,
      p_hotspot_check_available := true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM reports WHERE tracking_code = 'TRK-VID-AM-007') THEN
    PERFORM create_citizen_report_transaction(
      p_tracking_code := 'TRK-VID-AM-007',
      p_description := 'A deep pothole on the Gadge Nagar road is forcing two-wheelers into traffic.',
      p_citizen_category := 'pothole'::issue_category,
      p_location_text := 'Gadge Nagar, Amravati, Maharashtra',
      p_latitude := 20.9277,
      p_longitude := 77.763,
      p_ai_summary := 'A deep pothole is creating a traffic and vehicle safety issue.',
      p_ai_category := 'pothole'::issue_category,
      p_category_confidence := 0.94,
      p_severity_level := 'high'::severity_level,
      p_severity_score := 78,
      p_severity_rationale := 'Vehicles are swerving into traffic to avoid the pothole.',
      p_provider := 'demo',
      p_model := 'vidarbha-demo',
      p_prompt_version := 'vidarbha-demo-v1',
      p_recommended_department := 'Roads & Infrastructure'::municipal_department,
      p_ward_or_locality := 'Gadge Nagar, Amravati',
      p_landmark := 'Gadge Nagar main road',
      p_defect_description := 'Deep road pothole',
      p_reported_duration := '1 day',
      p_priority_code := 'P2'::priority_code,
      p_bilingual_summary := '{"en":"A deep pothole on Gadge Nagar road is disrupting traffic.","local":"गाडगे नगर रस्त्यावरील खोल खड्ड्यामुळे वाहतुकीत अडथळा येत आहे."}'::jsonb,
      p_hotspot_check_available := true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM reports WHERE tracking_code = 'TRK-VID-AK-008') THEN
    PERFORM create_citizen_report_transaction(
      p_tracking_code := 'TRK-VID-AK-008',
      p_description := 'Water supply has been interrupted since morning for homes near Akola bus stand.',
      p_citizen_category := 'water_leak'::issue_category,
      p_location_text := 'Akola Bus Stand, Akola, Maharashtra',
      p_latitude := 20.7002,
      p_longitude := 77.0082,
      p_ai_summary := 'Nearby households report a water supply interruption.',
      p_ai_category := 'water_leak'::issue_category,
      p_category_confidence := 0.91,
      p_severity_level := 'medium'::severity_level,
      p_severity_score := 60,
      p_severity_rationale := 'A neighbourhood water service is interrupted.',
      p_provider := 'demo',
      p_model := 'vidarbha-demo',
      p_prompt_version := 'vidarbha-demo-v1',
      p_recommended_department := 'Water Supply & Sewerage'::municipal_department,
      p_ward_or_locality := 'Akola',
      p_landmark := 'Akola Bus Stand',
      p_defect_description := 'Water supply interruption',
      p_reported_duration := '6 hours',
      p_priority_code := 'P2'::priority_code,
      p_bilingual_summary := '{"en":"Homes near Akola Bus Stand have had no water supply since morning.","local":"अकोला बस स्थानकाजवळील घरांचा सकाळपासून पाणीपुरवठा खंडित आहे."}'::jsonb,
      p_hotspot_check_available := true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM reports WHERE tracking_code = 'TRK-VID-NG-009') THEN
    PERFORM create_citizen_report_transaction(
      p_tracking_code := 'TRK-VID-NG-009',
      p_description := 'The streetlight is not working on the Sitabuldi crossing near the market.',
      p_citizen_category := 'broken_streetlight'::issue_category,
      p_location_text := 'Sitabuldi Market, Nagpur, Maharashtra',
      p_latitude := 21.1458,
      p_longitude := 79.0872,
      p_ai_summary := 'A streetlight outage is reducing visibility at the Sitabuldi crossing.',
      p_ai_category := 'broken_streetlight'::issue_category,
      p_category_confidence := 0.92,
      p_severity_level := 'medium'::severity_level,
      p_severity_score := 55,
      p_severity_rationale := 'Poor visibility affects pedestrians near the market crossing.',
      p_provider := 'demo',
      p_model := 'vidarbha-demo',
      p_prompt_version := 'vidarbha-demo-v1',
      p_recommended_department := 'Electrical & Lighting'::municipal_department,
      p_ward_or_locality := 'Sitabuldi, Nagpur',
      p_landmark := 'Sitabuldi Market crossing',
      p_defect_description := 'Streetlight outage',
      p_reported_duration := '2 nights',
      p_priority_code := 'P2'::priority_code,
      p_bilingual_summary := '{"en":"A streetlight is not working at the Sitabuldi market crossing.","local":"सीताबर्डी बाजार चौकातील पथदिवा बंद आहे."}'::jsonb,
      p_hotspot_check_available := true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM reports WHERE tracking_code = 'TRK-VID-YT-010') THEN
    PERFORM create_citizen_report_transaction(
      p_tracking_code := 'TRK-VID-YT-010',
      p_description := 'Stagnant water near the Yavatmal ward garden is attracting mosquitoes.',
      p_citizen_category := 'other'::issue_category,
      p_location_text := 'Ward Garden, Yavatmal, Maharashtra',
      p_latitude := 20.3888,
      p_longitude := 78.1204,
      p_ai_summary := 'Stagnant water is creating a mosquito-breeding concern near a public garden.',
      p_ai_category := 'other'::issue_category,
      p_category_confidence := 0.9,
      p_severity_level := 'medium'::severity_level,
      p_severity_score := 58,
      p_severity_rationale := 'Standing water may increase mosquito activity in a public area.',
      p_provider := 'demo',
      p_model := 'vidarbha-demo',
      p_prompt_version := 'vidarbha-demo-v1',
      p_recommended_department := 'Public Health & Sanitation'::municipal_department,
      p_ward_or_locality := 'Yavatmal',
      p_landmark := 'Ward Garden',
      p_defect_description := 'Stagnant water and mosquito breeding',
      p_reported_duration := '2 days',
      p_priority_code := 'P2'::priority_code,
      p_bilingual_summary := '{"en":"Stagnant water near the Yavatmal garden may attract mosquitoes.","local":"यवतमाळमधील उद्यानाजवळ साचलेल्या पाण्यामुळे डास वाढण्याची शक्यता आहे."}'::jsonb,
      p_hotspot_check_available := true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM reports WHERE tracking_code = 'TRK-VID-AM-011') THEN
    PERFORM create_citizen_report_transaction(
      p_tracking_code := 'TRK-VID-AM-011',
      p_description := 'Paint on the zebra crossing near the Amravati public garden has faded.',
      p_citizen_category := 'pothole'::issue_category,
      p_location_text := 'Rajapeth Public Garden, Amravati, Maharashtra',
      p_latitude := 20.9265,
      p_longitude := 77.7543,
      p_ai_summary := 'Faded road markings need repainting near the public garden.',
      p_ai_category := 'pothole'::issue_category,
      p_category_confidence := 0.88,
      p_severity_level := 'low'::severity_level,
      p_severity_score := 24,
      p_severity_rationale := 'The reported defect is cosmetic and no immediate hazard was described.',
      p_provider := 'demo',
      p_model := 'vidarbha-demo',
      p_prompt_version := 'vidarbha-demo-v1',
      p_recommended_department := 'Roads & Infrastructure'::municipal_department,
      p_ward_or_locality := 'Rajapeth, Amravati',
      p_landmark := 'Public garden crossing',
      p_defect_description := 'Faded road markings',
      p_reported_duration := 'Not specified',
      p_priority_code := 'P3'::priority_code,
      p_bilingual_summary := '{"en":"Road markings near the public garden have faded and need repainting.","local":"सार्वजनिक उद्यानाजवळील रस्त्यावरील खुणा पुसट झाल्या आहेत."}'::jsonb,
      p_hotspot_check_available := true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM reports WHERE tracking_code = 'TRK-VID-AM-012') THEN
    PERFORM create_citizen_report_transaction(
      p_tracking_code := 'TRK-VID-AM-012',
      p_description := 'A small patch of litter remains beside the Camp Area public garden bin.',
      p_citizen_category := 'illegal_dumping'::issue_category,
      p_location_text := 'Camp Area Garden, Amravati, Maharashtra',
      p_latitude := 20.934,
      p_longitude := 77.742,
      p_ai_summary := 'A small litter patch needs routine cleanup near the garden bin.',
      p_ai_category := 'illegal_dumping'::issue_category,
      p_category_confidence := 0.9,
      p_severity_level := 'low'::severity_level,
      p_severity_score := 21,
      p_severity_rationale := 'A small, localized litter patch is described without a health or safety hazard.',
      p_provider := 'demo',
      p_model := 'vidarbha-demo',
      p_prompt_version := 'vidarbha-demo-v1',
      p_recommended_department := 'Solid Waste Management'::municipal_department,
      p_ward_or_locality := 'Camp Area, Amravati',
      p_landmark := 'Camp Area public garden bin',
      p_defect_description := 'Localized litter cleanup',
      p_reported_duration := 'Not specified',
      p_priority_code := 'P3'::priority_code,
      p_bilingual_summary := '{"en":"A small litter patch near the Camp Area garden bin needs routine cleanup.","local":"कॅम्प परिसरातील उद्यानाच्या कचरापेटीजवळील थोडा कचरा नियमितपणे उचलण्याची गरज आहे."}'::jsonb,
      p_hotspot_check_available := true
    );
  END IF;
END;
$$;

UPDATE reports
SET submitted_at = now() - INTERVAL '30 hours', updated_at = now() - INTERVAL '30 hours'
WHERE tracking_code = 'TRK-VID-RJ-001';

UPDATE reports
SET submitted_at = now() - INTERVAL '12 hours', updated_at = now() - INTERVAL '12 hours'
WHERE tracking_code = 'TRK-VID-RJ-002';

UPDATE reports
SET submitted_at = now() - INTERVAL '1 hour', updated_at = now() - INTERVAL '1 hour'
WHERE tracking_code = 'TRK-VID-RJ-003';

UPDATE report_status_history AS history
SET created_at = report.submitted_at
FROM reports AS report
WHERE history.report_id = report.id
  AND report.tracking_code LIKE 'TRK-VID-%'
  AND history.to_status = 'submitted';

UPDATE reports SET status = 'in_progress' WHERE tracking_code IN ('TRK-VID-AM-005', 'TRK-VID-NG-009');
UPDATE reports SET status = 'assigned' WHERE tracking_code = 'TRK-VID-AK-008';
UPDATE reports SET status = 'under_review' WHERE tracking_code = 'TRK-VID-AM-007';
UPDATE reports SET status = 'resolved', resolved_at = now() - INTERVAL '2 days'
WHERE tracking_code = 'TRK-VID-AM-011';

INSERT INTO report_status_history (report_id, from_status, to_status, note, visibility)
SELECT id, 'submitted', final_status, 'Vidarbha demo dataset lifecycle example.', 'public'
FROM (
  VALUES
    ('TRK-VID-AM-005', 'in_progress'::report_status),
    ('TRK-VID-AK-008', 'assigned'::report_status),
    ('TRK-VID-AM-007', 'under_review'::report_status),
    ('TRK-VID-NG-009', 'in_progress'::report_status),
    ('TRK-VID-AM-011', 'resolved'::report_status)
) AS demo_status(tracking_code, final_status)
JOIN reports USING (tracking_code)
WHERE NOT EXISTS (
  SELECT 1
  FROM report_status_history AS existing
  WHERE existing.report_id = reports.id
    AND existing.to_status = demo_status.final_status
);
