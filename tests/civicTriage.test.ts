import { describe, expect, it, vi } from 'vitest';
import { FallbackReportAnalysisProvider } from '@/features/ai-analysis/infrastructure/providers/fallback-report-analysis.provider';
import { GeminiReportAnalysisProvider } from '@/features/ai-analysis/infrastructure/providers/gemini-report-analysis.provider';
import { GroqReportAnalysisProvider } from '@/features/ai-analysis/infrastructure/providers/groq-report-analysis.provider';
import {
  countMatchingWardHotspotReports,
  escalatePriorityForWardHotspot,
} from '@/features/duplicate-detection/domain/ward-hotspot';

describe('deterministic civic triage', () => {
  it('classifies a Romanized Marathi waste grievance and extracts ward details', async () => {
    const result = await new FallbackReportAnalysisProvider().analyzeReport({
      description: 'Amravati Rajapeth ward madhe 3 divasapasun kachra uchalla nahi',
      locationText: 'Rajapeth, Amravati',
      citizenCategory: 'OTHER',
    });

    expect(result.category).toBe('ILLEGAL_DUMPING');
    expect(result.recommendedDepartment).toBe('Solid Waste Management');
    expect(result.priorityCode).toBe('P2');
    expect(result.wardOrLocality).toBe('Amravati Rajapeth');
    expect(result.reportedDuration).toMatch(/^3 days \(Reported on .+ IST\)$/);
    expect(result.bilingualSummary.local).not.toBe(result.bilingualSummary.en);
  });

  it('counts only matching open hazards within the 72-hour ward or landmark window', () => {
    const now = new Date('2026-03-01T12:00:00.000Z');
    const current = {
      category: 'pothole' as const,
      wardOrLocality: 'Ward 12, Rajapeth',
      landmark: 'Near Bus Stand',
    };
    const candidates = [
      {
        ...current,
        id: 'one',
        status: 'submitted' as const,
        submittedAt: new Date(now.getTime() - 72 * 60 * 60 * 1000).toISOString(),
      },
      {
        ...current,
        id: 'two',
        status: 'in_progress' as const,
        submittedAt: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        ...current,
        id: 'resolved',
        status: 'resolved' as const,
        submittedAt: new Date(now.getTime() - 60 * 60 * 1000).toISOString(),
      },
      {
        ...current,
        id: 'too-old',
        status: 'submitted' as const,
        submittedAt: new Date(now.getTime() - 72 * 60 * 60 * 1000 - 1000).toISOString(),
      },
      {
        ...current,
        id: 'same-landmark',
        wardOrLocality: 'Ward 3, Other Area',
        status: 'assigned' as const,
        submittedAt: new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString(),
      },
    ];

    expect(countMatchingWardHotspotReports(current, candidates, now)).toBe(3);
  });

  it('escalates P2 to P1 when two prior citizens reported the same open hazard', () => {
    expect(escalatePriorityForWardHotspot('P2', 2)).toEqual({
      priorityCode: 'P1',
      communityImpactEscalated: true,
    });
    expect(escalatePriorityForWardHotspot('P2', 1)).toEqual({
      priorityCode: 'P2',
      communityImpactEscalated: false,
    });
    expect(escalatePriorityForWardHotspot('P1', 2)).toEqual({
      priorityCode: 'P1',
      communityImpactEscalated: true,
    });
  });

  it.each([
    {
      description: 'Ward 12 has uncollected garbage for 3 days.',
      department: 'Solid Waste Management',
      priority: 'P2',
    },
    {
      description: 'Water supply is disrupted by a leaking pipe.',
      department: 'Water Supply & Sewerage',
      priority: 'P2',
    },
    {
      description: 'Faded road markings and minor footpath wear near the school.',
      department: 'Roads & Infrastructure',
      priority: 'P3',
    },
    {
      description: 'Main road pe live electric wire giri hai near bus stand.',
      department: 'Electrical & Lighting',
      priority: 'P1',
    },
    {
      description: 'Stagnant water is causing mosquito breeding near the public toilet.',
      department: 'Public Health & Sanitation',
      priority: 'P2',
    },
    {
      description: 'Main bazaar mein khula manhole hai aur raat ko dikhai nahi deta.',
      department: 'Water Supply & Sewerage',
      priority: 'P1',
    },
    {
      description: 'Rastyavarchya zebra crossing chya khuna pusan gelya aahet.',
      department: 'Roads & Infrastructure',
      priority: 'P3',
    },
  ])('routes $description to $department with $priority', async ({
    description,
    department,
    priority,
  }) => {
    const result = await new FallbackReportAnalysisProvider().analyzeReport({
      description,
      locationText: 'Ward 12, Rajapeth',
    });

    expect(result.recommendedDepartment).toBe(department);
    expect(result.priorityCode).toBe(priority);
    expect(result.estimatedSla).toBe(
      priority === 'P1' ? '4 Hours (Emergency)' : priority === 'P2' ? '24-48 Hours' : '72 Hours'
    );
  });

  it('extracts ward, landmark, defect, and duration from mixed-language descriptions', async () => {
    const result = await new FallbackReportAnalysisProvider().analyzeReport({
      description: 'Ward 12 Rajapeth madhe 3 days se kachra nahi utha near bus stand.',
      locationText: 'Ward 12, Rajapeth',
    });

    expect(result.wardOrLocality).toBe('Ward 12, Rajapeth');
    expect(result.landmark).toBe('bus stand');
    expect(result.defectDescription).toBe('Uncollected municipal waste');
    expect(result.reportedDuration).toMatch(/^3 days \(Reported on .+ IST\)$/);
  });

  it('uses the current IST report time when no duration is stated', async () => {
    const result = await new FallbackReportAnalysisProvider().analyzeReport({
      description: 'A broken streetlight near the bus stop needs repair.',
      locationText: 'Rajapeth, Amravati',
    });

    expect(result.reportedDuration).toMatch(/^Just reported \(.+ IST\)$/);
    expect(result.reportedDuration).not.toContain('Not specified');
  });

  it('classifies Devanagari Marathi and Hindi without relying on the selected category', async () => {
    const marathi = await new FallbackReportAnalysisProvider().analyzeReport({
      description: 'प्रभाग 12 मध्ये 3 दिवसांपासून कचरा उचलला नाही',
      locationText: 'राजापेठ',
      citizenCategory: 'OTHER',
    });
    const hindi = await new FallbackReportAnalysisProvider().analyzeReport({
      description: 'मुख्य सड़क पर बिजली का तार गिरा है',
      locationText: 'बस स्टैंड के पास',
      citizenCategory: 'OTHER',
    });

    expect(marathi.category).toBe('ILLEGAL_DUMPING');
    expect(marathi.priorityCode).toBe('P2');
    expect(marathi.wardOrLocality).toBe('Ward 12, राजापेठ');
    expect(marathi.reportedDuration).toMatch(/^3 days \(Reported on .+ IST\)$/);
    expect(hindi.category).toBe('BROKEN_STREETLIGHT');
    expect(hindi.priorityCode).toBe('P1');
  });

  it('does not let the citizen-selected category override an explicit sanitation hazard', async () => {
    const result = await new FallbackReportAnalysisProvider().analyzeReport({
      description: 'Stagnant water is causing mosquito breeding near the public toilet.',
      locationText: 'Ward 5',
      citizenCategory: 'POTHOLE',
    });
    const hinglish = await new FallbackReportAnalysisProvider().analyzeReport({
      description: 'Gali mein pani jama hai aur machhar badh rahe hain.',
      locationText: 'Ward 5',
    });

    expect(result.recommendedDepartment).toBe('Public Health & Sanitation');
    expect(result.category).toBe('OTHER');
    expect(hinglish.recommendedDepartment).toBe('Public Health & Sanitation');
  });

  it('normalizes and validates a structured Groq triage response', async () => {
    const response = {
      category: 'BROKEN_STREETLIGHT',
      categoryConfidence: 0.9,
      summary: 'A damaged streetlight is reported near the school.',
      severityLevel: 'HIGH',
      severityScore: 0.82,
      severityRationale: 'The electrical defect may affect pedestrian safety.',
      recommendedDepartment: 'Electrical & Lighting',
      wardOrLocality: 'Ward 8, Rajapeth',
      landmark: 'School gate',
      defectDescription: 'Damaged streetlight',
      reportedDuration: 'Not specified',
      priorityCode: 'P2',
      estimatedSla: '24-48 Hours',
      bilingualSummary: {
        en: 'A damaged streetlight is reported near the school.',
        local: 'विद्यालय के पास खराब स्ट्रीट लाइट की शिकायत दर्ज की गई है।',
      },
      repeatReportCount: 0,
      communityImpactEscalated: false,
      safetyRisks: [],
      uncertainties: [],
      needsManualReview: false,
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify(response) } }] }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    try {
      const result = await new GroqReportAnalysisProvider({ apiKey: 'test-key' }).analyzeReport({
        description: 'A damaged streetlight has been out since 3 days near the school.',
        locationText: 'Ward 8, Rajapeth',
      });

      expect(result.severityScore).toBe(82);
      expect(result.recommendedDepartment).toBe('Electrical & Lighting');
      expect(result.reportedDuration).toMatch(/^3 days \(Reported on .+ IST\)$/);
      expect(result.bilingualSummary.local).toContain('स्ट्रीट लाइट');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('normalizes fractional Gemini severity and validates multilingual receipt fields', async () => {
    const response = {
      category: 'POTHOLE',
      categoryConfidence: 0.9,
      summary: 'A deep pothole is reported in Ward 4.',
      severityLevel: 'HIGH',
      severityScore: 0.76,
      severityRationale: 'The pothole is disrupting traffic.',
      recommendedDepartment: 'Roads & Infrastructure',
      wardOrLocality: 'Ward 4, Rajapeth',
      landmark: 'Near the school',
      defectDescription: 'Road surface defect',
      reportedDuration: 'Not specified',
      priorityCode: 'P2',
      estimatedSla: '24-48 Hours',
      bilingualSummary: {
        en: 'A deep pothole is reported in Ward 4.',
        local: 'वॉर्ड ४ मध्ये खोल खड्ड्याची तक्रार नोंदवली आहे.',
      },
      safetyRisks: [],
      uncertainties: [],
      needsManualReview: false,
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(response) }] } }] }),
          { status: 200 }
        )
      )
    );

    try {
      const result = await new GeminiReportAnalysisProvider({ apiKey: 'test-key' }).analyzeReport({
        description: 'A deep pothole in Ward 4.',
        locationText: 'Ward 4, Rajapeth',
      });

      expect(result.severityScore).toBe(76);
      expect(result.priorityCode).toBe('P2');
      expect(result.recommendedDepartment).toBe('Roads & Infrastructure');
      expect(result.reportedDuration).toMatch(/^Just reported \(.+ IST\)$/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
