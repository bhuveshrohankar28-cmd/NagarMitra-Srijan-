import {
  BilingualSummary,
  IssueCategory,
  MunicipalDepartment,
  PriorityCode,
  SeverityLevel,
  TriageEntityFields,
} from '@/shared/domain/types';
import { extractReportedDuration, formatReportedDuration } from './reported-duration';

export interface DeterministicTriageInput {
  description: string;
  locationText: string;
  citizenCategory?: string | null;
}

export interface DeterministicTriageResult extends TriageEntityFields {
  category: IssueCategory;
  recommendedDepartment: MunicipalDepartment;
  priorityCode: PriorityCode;
  estimatedSla: string;
  severityLevel: SeverityLevel;
  severityScore: number;
  severityRationale: string;
  bilingualSummary: BilingualSummary;
}

const containsAny = (text: string, terms: string[]) =>
  terms.some((term) => text.includes(term));

export function determineGrievanceTriage(
  input: DeterministicTriageInput
): DeterministicTriageResult {
  const text = `${input.description} ${input.locationText}`.toLocaleLowerCase();
  const department = determineDepartment(text, input.citizenCategory);
  const category = determineCategory(department);
  const priorityCode = determinePriority(text);
  const entities = extractEntities(input, department);
  const severityLevel = priorityToSeverity(priorityCode);

  return {
    ...entities,
    category,
    recommendedDepartment: department,
    priorityCode,
    estimatedSla: getEstimatedSla(priorityCode),
    severityLevel,
    severityScore: priorityCode === 'P1' ? 90 : priorityCode === 'P2' ? 55 : 25,
    severityRationale: getSeverityRationale(priorityCode, department),
    bilingualSummary: createBilingualSummary(text, department, entities),
  };
}

export function getEstimatedSla(priorityCode: PriorityCode): string {
  if (priorityCode === 'P1') return '4 Hours (Emergency)';
  if (priorityCode === 'P2') return '24-48 Hours';
  return '72 Hours';
}

export function priorityToSeverity(priorityCode: PriorityCode): SeverityLevel {
  if (priorityCode === 'P1') return 'critical';
  if (priorityCode === 'P3') return 'low';
  return 'medium';
}

function determineDepartment(
  text: string,
  citizenCategory?: string | null
): MunicipalDepartment {
  if (
    containsAny(text, [
      'stagnant water', 'mosquito', 'mosquitos', 'pest breeding', 'public toilet',
      'machhar', 'machchar', 'machchhar', 'pani jama', 'paani jama', 'sachlele pani', 'sathlela pani',
      'toilet sanitation', 'dengue', 'डेंगू', 'मच्छर', 'ठहरा पानी', 'साचलेले पाणी',
      'डास', 'सार्वजनिक शौचालय',
    ])
  ) {
    return 'Public Health & Sanitation';
  }
  if (
    containsAny(text, [
      'live wire', 'hanging wire', 'fallen wire', 'downed wire', 'electric wire',
      'electrical wire', 'cable', 'streetlight', 'street light', 'junction box',
      'batti', 'andhera', 'बिजली', 'लटकता तार', 'तार गिर', 'वीज', 'लटकलेली तार', 'स्ट्रीट लाइट',
      'बंद स्ट्रीट लाइट', 'उघडी वायर',
    ])
  ) {
    return 'Electrical & Lighting';
  }
  if (
    containsAny(text, [
      'kachra', 'kachara', 'garbage', 'trash', 'waste', 'rubbish', 'dead animal', 'dead animals',
      'uncollected', 'not picked up', 'कचरा', 'कूड़ा', 'कचरा उचलला नाही',
      'कचरा नहीं उठा', 'मृत जानवर',
    ])
  ) {
    return 'Solid Waste Management';
  }
  if (
    containsAny(text, [
      'pipe burst', 'water supply', 'water leak', 'water leakage', 'sewage', 'manhole',
      'pani', 'pipe bhanga', 'bhanga pipe', 'pani leak',
      'sewer overflow', 'contaminated water', 'drain overflow', 'पानी की पाइप',
      'पानी का रिसाव', 'सीवेज', 'दूषित पानी', 'पाणीपुरवठा', 'पाणी गळती',
      'सांडपाणी', 'गटार', 'पाइप फुट',
    ])
  ) {
    return 'Water Supply & Sewerage';
  }
  if (
    containsAny(text, [
      'pothole', 'road cave-in', 'cave in', 'sinkhole', 'footpath', 'road marking',
      'road surface', 'road marking', 'zebra crossing', 'khuna', 'khadda', 'khaddha', 'gadda', 'rasta', 'sadak', 'खड्डा',
      'रस्ता', 'सड़क', 'फुटपाथ', 'सड़क धंस',
    ])
  ) {
    return 'Roads & Infrastructure';
  }
  const category = citizenCategory?.toLocaleLowerCase();
  if (category === 'illegal_dumping') return 'Solid Waste Management';
  if (category === 'water_leak') return 'Water Supply & Sewerage';
  if (category === 'pothole') return 'Roads & Infrastructure';
  if (category === 'broken_streetlight') return 'Electrical & Lighting';
  return 'Public Health & Sanitation';
}

function determineCategory(department: MunicipalDepartment): IssueCategory {
  if (department === 'Solid Waste Management') return 'illegal_dumping';
  if (department === 'Water Supply & Sewerage') return 'water_leak';
  if (department === 'Roads & Infrastructure') return 'pothole';
  if (department === 'Electrical & Lighting') return 'broken_streetlight';

  return 'other';
}

function determinePriority(text: string): PriorityCode {
  const urgentHazard =
    /(?:live|hanging|fallen|downed|electric|current|बिजली|तार|वीज).{0,35}(?:wire|cable|tar|तार|वायर|गिर|पड|लटक)|(?:open|uncovered|khula|khule|खुला|उघडा).{0,25}(?:manhole|junction box|मैनहोल|मॅनहोल|जंक्शन बॉक्स)|(?:cave-in|cave in|sinkhole|road collapse|sewage overflow|sewage contamination|contaminated water|सीवेज ओवरफ्लो|दूषित पानी|सांडपाणी ओसंड)/iu.test(text);
  if (urgentHazard) return 'P1';

  if (
    containsAny(text, [
      'faded road marking', 'faded markings', 'zebra crossing', 'khuna', 'minor footpath', 'minor wear',
      'cosmetic', 'worn paint', 'हल्की टूट-फूट', 'फीकी सड़क रेखा', 'किरकोळ झीज',
      'फिकट रस्त्यावरील खुणा',
    ])
  ) {
    return 'P3';
  }
  return 'P2';
}

function extractEntities(
  input: DeterministicTriageInput,
  department: MunicipalDepartment
): TriageEntityFields {
  const combinedText = `${input.description} ${input.locationText}`;
  const localityBeforeWard = input.description.match(
    /([\p{L}][\p{L}\d -]{1,45}?)\s+(?:ward|prabhag|वार्ड|प्रभाग)\s+(?:madhe|मध्ये|area|locality)\b/iu
  )?.[1];
  const wardMatch = combinedText.match(
    /(?:\b(?:ward|prabhag)\s*(?:no\.?|number)?\s*(\d{1,3})\b|(?:वार्ड|प्रभाग)\s*(?:नं\.?|क्रमांक)?\s*(\d{1,3}))/iu
  );
  const wardNumber = wardMatch?.[1] || wardMatch?.[2];
  const location = cleanLocation(input.locationText);
  const locality = localityBeforeWard?.trim() || location;
  const wardOrLocality = wardNumber
    ? `Ward ${wardNumber}${locality ? `, ${locality.replace(/^ward\s+\d+\s*,?\s*/i, '')}` : ''}`
    : locality || 'Unassigned Ward';
  const landmark = extractLandmark(combinedText);
  const reportedDuration = formatReportedDuration(extractReportedDuration(input.description));

  return {
    wardOrLocality,
    landmark,
    defectDescription: getDefectDescription(department, combinedText),
    reportedDuration,
  };
}

function cleanLocation(locationText: string): string {
  const location = locationText
    .replace(/GPS coordinates:\s*[-\d.,\s]+/i, '')
    .split(/\b(?:near|nearby|javal|jawal|ke paas|जवळ|के पास)\b/i)[0]
    .replace(/[,;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return location && !/^ward\s*\d+$/i.test(location) ? location : '';
}

function extractLandmark(text: string): string {
  const match = text.match(
    /(?:\bnear(?:by)?\b|\bke paas\b|\bke nazdeek\b|\bjaval\b|\bjawal\b|जवळ|के पास|के नज़दीक)\s+([^,.;!?]+)/i
  );
  const landmark = match?.[1]
    ?.replace(/\b(?:for|since|from|ward|prabhag|nearby)\b.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return landmark || 'Not specified';
}

function getDefectDescription(
  department: MunicipalDepartment,
  text: string
): string {
  if (department === 'Solid Waste Management') return 'Uncollected municipal waste';
  if (department === 'Water Supply & Sewerage') {
    return text.includes('sewage') || text.includes('सांडपाणी')
      ? 'Sewage overflow or contamination'
      : 'Water supply or pipe defect';
  }
  if (department === 'Roads & Infrastructure') {
    if (text.includes('cave-in') || text.includes('sinkhole')) return 'Road cave-in';
    if (text.includes('marking') || text.includes('खुणा')) return 'Faded road markings';
    if (text.includes('footpath') || text.includes('फुटपाथ')) return 'Footpath damage';
    return 'Road surface defect';
  }
  if (department === 'Electrical & Lighting') {
    return text.includes('wire') || text.includes('cable') || text.includes('तार')
      ? 'Live or damaged electrical wire'
      : 'Streetlight or electrical defect';
  }
  return 'Public health or sanitation hazard';
}

function getSeverityRationale(
  priorityCode: PriorityCode,
  department: MunicipalDepartment
): string {
  if (priorityCode === 'P1') {
    return `${department} report includes an immediate safety hazard requiring urgent attention.`;
  }
  if (priorityCode === 'P3') {
    return 'The reported defect is described as minor or cosmetic, with no immediate safety hazard identified.';
  }
  return `${department} service issue requires municipal review within the normal operating response window.`;
}

function createBilingualSummary(
  text: string,
  department: MunicipalDepartment,
  entities: TriageEntityFields
): BilingualSummary {
  const isMarathi = /(?:madhe|divasapasun|kachra|uchalla|nahi|ahe|javal|pani|rasta|मध्ये|नाही|पासून|पाणी|रस्ता|वीज|उचलला)/iu.test(text);
  const localSummaries: Record<MunicipalDepartment, { mr: string; hi: string }> = {
    'Solid Waste Management': {
      mr: 'आपल्या परिसरातील न उचललेल्या कचऱ्याची तक्रार नोंदवली आहे.',
      hi: 'आपके इलाके में कचरा न उठने की शिकायत दर्ज की गई है।',
    },
    'Water Supply & Sewerage': {
      mr: 'पाणीपुरवठा किंवा सांडपाण्याच्या समस्येची तक्रार नोंदवली आहे.',
      hi: 'पानी की आपूर्ति या सीवेज की समस्या दर्ज की गई है।',
    },
    'Roads & Infrastructure': {
      mr: 'रस्त्यावरील दोषाची तक्रार नोंदवली आहे.',
      hi: 'सड़क की खराबी की शिकायत दर्ज की गई है।',
    },
    'Electrical & Lighting': {
      mr: 'विद्युत तार किंवा प्रकाशव्यवस्थेच्या धोक्याची तक्रार नोंदवली आहे.',
      hi: 'बिजली के तार या रोशनी से जुड़े खतरे की शिकायत दर्ज की गई है।',
    },
    'Public Health & Sanitation': {
      mr: 'सार्वजनिक आरोग्य आणि स्वच्छतेच्या समस्येची तक्रार नोंदवली आहे.',
      hi: 'सार्वजनिक स्वास्थ्य और स्वच्छता की शिकायत दर्ज की गई है।',
    },
  };

  return {
    en: `${entities.defectDescription} reported at ${entities.wardOrLocality}.`,
    local: localSummaries[department][isMarathi ? 'mr' : 'hi'],
  };
}
