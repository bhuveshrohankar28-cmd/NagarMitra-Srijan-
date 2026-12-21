export interface ReportCoordinates {
  latitude: number;
  longitude: number;
}

const VIDARBHA_LOCALITY_COORDINATES: Array<{
  names: string[];
  latitude: number;
  longitude: number;
}> = [
  { names: ['sitabuldi', 'सीताबर्डी'], latitude: 21.1458, longitude: 79.0872 },
  { names: ['jatharpeth', 'जठारपेठ'], latitude: 20.7143797, longitude: 77.0121989 },
  { names: ['akola', 'अकोला'], latitude: 20.7002, longitude: 77.0082 },
  { names: ['yavatmal', 'यवतमाळ', 'यवतमाल'], latitude: 20.3888, longitude: 78.1204 },
  { names: ['badnera road', 'badnera', 'बडनेरा'], latitude: 20.8344, longitude: 77.735 },
  { names: ['sai nagar', 'साई नगर', 'साईनगर'], latitude: 20.893297, longitude: 77.7106663 },
  { names: ['gadge nagar', 'gadgenagar', 'गाडगे नगर', 'गाडगेनगर'], latitude: 20.9277, longitude: 77.763 },
  { names: ['irwin square', 'irwin chowk', 'इर्विन चौक', 'इरविन चौक'], latitude: 20.9343, longitude: 77.7521 },
  { names: ['camp area', 'कॅम्प परिसर', 'कैम्प क्षेत्र'], latitude: 20.934, longitude: 77.742 },
  { names: ['panchavati square', 'पंचवटी चौक'], latitude: 20.9429306, longitude: 77.7698202 },
  { names: ['kathora naka', 'कठोरा नाका'], latitude: 20.9584131, longitude: 77.7544216 },
  { names: ['rajapeth', 'राजापेठ'], latitude: 20.9265, longitude: 77.7543 },
  { names: ['amravati', 'अमरावती'], latitude: 20.932, longitude: 77.7523 },
];

export interface VidarbhaLocationSuggestion extends ReportCoordinates {
  label: string;
  searchTerms: string[];
}

export const VIDARBHA_LOCATION_SUGGESTIONS: VidarbhaLocationSuggestion[] = [
  {
    label: 'Amravati City, Maharashtra',
    searchTerms: ['amravati', 'अमरावती'],
    latitude: 20.932,
    longitude: 77.7523,
  },
  {
    label: 'Rajapeth Road, Ward 12, Amravati',
    searchTerms: ['rajapeth', 'ward 12', 'rajapeth road', 'राजापेठ'],
    latitude: 20.9265,
    longitude: 77.7543,
  },
  {
    label: 'Kathora Naka, Amravati',
    searchTerms: ['kathora naka', 'कठोरा नाका'],
    latitude: 20.9584131,
    longitude: 77.7544216,
  },
  {
    label: 'Badnera Road, Amravati',
    searchTerms: ['badnera', 'बडनेरा'],
    latitude: 20.8344,
    longitude: 77.735,
  },
  {
    label: 'Gadge Nagar, Amravati',
    searchTerms: ['gadge nagar', 'gadgenagar', 'गाडगे नगर'],
    latitude: 20.9277,
    longitude: 77.763,
  },
  {
    label: 'Irwin Square, Amravati',
    searchTerms: ['irwin square', 'irwin chowk', 'इर्विन चौक'],
    latitude: 20.9343,
    longitude: 77.7521,
  },
  {
    label: 'Camp Area, Amravati',
    searchTerms: ['camp area', 'कॅम्प परिसर'],
    latitude: 20.934,
    longitude: 77.742,
  },
  {
    label: 'Panchavati Square, Amravati',
    searchTerms: ['panchavati', 'पंचवटी'],
    latitude: 20.9429306,
    longitude: 77.7698202,
  },
  {
    label: 'Sai Nagar, Amravati',
    searchTerms: ['sai nagar', 'साई नगर'],
    latitude: 20.893297,
    longitude: 77.7106663,
  },
  {
    label: 'Sitabuldi, Nagpur',
    searchTerms: ['sitabuldi', 'nagpur', 'सीताबर्डी'],
    latitude: 21.1458,
    longitude: 79.0872,
  },
  {
    label: 'Jatharpeth, Akola',
    searchTerms: ['jatharpeth', 'akola', 'जठारपेठ'],
    latitude: 20.7143797,
    longitude: 77.0121989,
  },
];

export function findVidarbhaLocationSuggestions(query: string): VidarbhaLocationSuggestion[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const queryTerms = normalizedQuery.split(/\s+/).filter(Boolean);

  return VIDARBHA_LOCATION_SUGGESTIONS
    .map((suggestion) => {
      const searchableText = [suggestion.label, ...suggestion.searchTerms].join(' ').toLocaleLowerCase();
      const startsWithQuery =
        normalizedQuery.length > 0 &&
        [suggestion.label, ...suggestion.searchTerms].some((term) =>
          term.toLocaleLowerCase().startsWith(normalizedQuery)
        );
      return {
        suggestion,
        startsWithQuery,
        matchesQuery: queryTerms.every((term) => searchableText.includes(term)),
      };
    })
    .filter((match) => match.matchesQuery)
    .sort((left, right) =>
      Number(right.startsWithQuery) - Number(left.startsWithQuery) ||
      left.suggestion.label.localeCompare(right.suggestion.label, 'en', { sensitivity: 'base' })
    )
    .map(({ suggestion }) => suggestion);
}

export function resolveReportCoordinates(
  latitude: number | undefined,
  longitude: number | undefined,
  locationText: string
): ReportCoordinates | null {
  const hasLatitude = latitude !== undefined;
  const hasLongitude = longitude !== undefined;

  if (hasLatitude || hasLongitude) {
    if (
      typeof latitude === 'number' &&
      Number.isFinite(latitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      typeof longitude === 'number' &&
      Number.isFinite(longitude) &&
      longitude >= -180 &&
      longitude <= 180
    ) {
      return { latitude, longitude };
    }
    return null;
  }

  const normalizedLocation = locationText.toLocaleLowerCase();
  const match = VIDARBHA_LOCALITY_COORDINATES.find(({ names }) =>
    names.some((name) => normalizedLocation.includes(name.toLocaleLowerCase()))
  );

  return match
    ? { latitude: match.latitude, longitude: match.longitude }
    : null;
}
