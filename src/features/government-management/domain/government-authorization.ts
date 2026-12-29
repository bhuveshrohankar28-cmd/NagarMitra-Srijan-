export type GovernmentRole = 'admin' | 'dispatcher' | 'department_officer' | 'viewer';

const GOVERNMENT_ROLES: readonly GovernmentRole[] = [
  'admin',
  'dispatcher',
  'department_officer',
  'viewer',
];

export function resolveTrustedGovernmentRole(appMetadata: Record<string, unknown>): GovernmentRole | null {
  const role = appMetadata.role;
  if (typeof role !== 'string') return null;
  return GOVERNMENT_ROLES.find((candidate) => candidate === role) ?? null;
}

export function canUpdateGovernmentReports(role: string): boolean {
  return role === 'admin' || role === 'dispatcher' || role === 'department_officer';
}

export function canDeleteGovernmentReports(role: string): boolean {
  return role === 'admin' || role === 'dispatcher';
}
