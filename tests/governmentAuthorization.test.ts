import { describe, expect, it } from 'vitest';
import {
  canUpdateGovernmentReports,
  resolveTrustedGovernmentRole,
} from '@/features/government-management/domain/government-authorization';

describe('government authorization', () => {
  it('only resolves roles from trusted app metadata', () => {
    expect(resolveTrustedGovernmentRole({ role: 'dispatcher' })).toBe('dispatcher');
    expect(resolveTrustedGovernmentRole({ role: 'authenticated' })).toBeNull();
    expect(resolveTrustedGovernmentRole({})).toBeNull();
  });

  it('does not allow viewers to update report status', () => {
    expect(canUpdateGovernmentReports('viewer')).toBe(false);
    expect(canUpdateGovernmentReports('department_officer')).toBe(true);
    expect(canUpdateGovernmentReports('dispatcher')).toBe(true);
    expect(canUpdateGovernmentReports('admin')).toBe(true);
  });
});
