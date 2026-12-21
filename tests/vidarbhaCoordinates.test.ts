import { describe, expect, it } from 'vitest';
import {
  findVidarbhaLocationSuggestions,
  resolveReportCoordinates,
} from '@/features/reporting/domain/vidarbha-coordinates';

describe('Vidarbha report coordinates', () => {
  it.each([
    ['Rajapeth, Amravati', [20.9265, 77.7543]],
    ['Badnera Road, Amravati', [20.8344, 77.735]],
    ['Gadge Nagar, Amravati', [20.9277, 77.763]],
    ['Camp Area, Amravati', [20.934, 77.742]],
    ['Irwin Square, Amravati', [20.9343, 77.7521]],
    ['Akola, Maharashtra', [20.7002, 77.0082]],
    ['Sitabuldi, Nagpur', [21.1458, 79.0872]],
    ['Kathora Naka, Amravati', [20.9584131, 77.7544216]],
    ['Panchavati Square, Amravati', [20.9429306, 77.7698202]],
    ['Sai Nagar, Amravati', [20.893297, 77.7106663]],
    ['Jatharpeth, Akola', [20.7143797, 77.0121989]],
  ])('looks up %s coordinates', (locationText, expected) => {
    expect(resolveReportCoordinates(undefined, undefined, locationText)).toEqual({
      latitude: expected[0],
      longitude: expected[1],
    });
  });

  it('preserves explicit valid map or GPS coordinates', () => {
    expect(resolveReportCoordinates(20.91, 77.75, 'Unknown Amravati lane')).toEqual({
      latitude: 20.91,
      longitude: 77.75,
    });
  });

  it('does not invent coordinates for an unrecognized location', () => {
    expect(resolveReportCoordinates(undefined, undefined, 'Unknown Vidarbha lane')).toBeNull();
  });

  it('filters autocomplete suggestions and preserves the selected location coordinates', () => {
    const suggestions = findVidarbhaLocationSuggestions('Ward 12');
    const fullAddressSuggestions = findVidarbhaLocationSuggestions('Rajapeth Road, Amravati');

    expect(suggestions).toHaveLength(1);
    expect(fullAddressSuggestions[0]?.label).toBe('Rajapeth Road, Ward 12, Amravati');
    expect(suggestions[0]).toMatchObject({
      label: 'Rajapeth Road, Ward 12, Amravati',
      latitude: 20.9265,
      longitude: 77.7543,
    });
    expect(resolveReportCoordinates(
      suggestions[0].latitude,
      suggestions[0].longitude,
      suggestions[0].label
    )).toEqual({ latitude: 20.9265, longitude: 77.7543 });
  });

  it('orders prefix matches first and sorts each match group alphabetically', () => {
    const matches = findVidarbhaLocationSuggestions('ra').map(({ label }) => label);
    const focusSuggestions = findVidarbhaLocationSuggestions('').map(({ label }) => label);
    const amravatiSuggestions = findVidarbhaLocationSuggestions('Amravati').map(({ label }) => label);

    expect(matches[0]).toBe('Rajapeth Road, Ward 12, Amravati');
    expect(matches.slice(1)).toEqual([...matches.slice(1)].sort((left, right) => left.localeCompare(right, 'en')));
    expect(focusSuggestions).toEqual([...focusSuggestions].sort((left, right) => left.localeCompare(right, 'en')));
    expect(amravatiSuggestions).toEqual([
      'Amravati City, Maharashtra',
      'Badnera Road, Amravati',
      'Camp Area, Amravati',
      'Gadge Nagar, Amravati',
      'Irwin Square, Amravati',
      'Kathora Naka, Amravati',
      'Panchavati Square, Amravati',
      'Rajapeth Road, Ward 12, Amravati',
      'Sai Nagar, Amravati',
    ]);
  });

  it('rejects partial or out-of-range explicit coordinates', () => {
    expect(resolveReportCoordinates(20.91, undefined, 'Rajapeth, Amravati')).toBeNull();
    expect(resolveReportCoordinates(120, 77.75, 'Rajapeth, Amravati')).toBeNull();
  });
});
