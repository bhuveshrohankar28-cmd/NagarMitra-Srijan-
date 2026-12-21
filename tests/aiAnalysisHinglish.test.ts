import { FallbackReportAnalysisProvider } from '@/features/ai-analysis/infrastructure/providers/fallback-report-analysis.provider';
import { describe, expect, it } from 'vitest';

describe('Hindi and Hinglish civic language comprehension', () => {
  const fallbackProvider = new FallbackReportAnalysisProvider();

  it('categorizes a Hindi pothole report', async () => {
    const result = await fallbackProvider.analyzeReport({
      description: 'मुख्य सड़क पर बड़ा गड्ढा है और वाहन टकरा रहे हैं।',
      locationText: 'राजापेठ, अमरावती',
    });

    expect(result.category).toBe('POTHOLE');
  });

  it('categorizes a Hinglish streetlight hazard', async () => {
    const result = await fallbackProvider.analyzeReport({
      description: 'Main road par live electric wire gir gaya hai.',
      locationText: 'Irwin Square, Amravati',
    });

    expect(result.category).toBe('BROKEN_STREETLIGHT');
    expect(result.priorityCode).toBe('P1');
  });

  it('categorizes a Hindi water-supply issue', async () => {
    const result = await fallbackProvider.analyzeReport({
      description: 'पाइप से पानी का रिसाव हो रहा है और सड़क पर पानी भर गया है।',
      locationText: 'गाडगे नगर, अमरावती',
    });

    expect(result.category).toBe('WATER_LEAK');
  });

  it('categorizes a Hinglish uncollected-waste report', async () => {
    const result = await fallbackProvider.analyzeReport({
      description: 'Ward 8 mein teen din se kachra nahi uthaya gaya.',
      locationText: 'Rajapeth, Amravati',
    });

    expect(result.category).toBe('ILLEGAL_DUMPING');
  });
});
