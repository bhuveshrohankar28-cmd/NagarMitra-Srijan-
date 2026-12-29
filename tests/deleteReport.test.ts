import { canDeleteGovernmentReports } from '@/features/government-management/domain/government-authorization';
import { deleteReportAction } from '@/features/government-management/presentation/managementActions';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetUser = vi.fn();
const mockSessionProfileMaybeSingle = vi.fn();
const mockReportMaybeSingle = vi.fn();
const mockDeleteEq = vi.fn();
const mockAuditInsert = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

vi.mock('@/shared/infrastructure/supabase/server', () => ({
  createServerClientAdapter: async () => ({
    auth: { getUser: mockGetUser },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mockSessionProfileMaybeSingle,
        }),
      }),
    }),
  }),
}));

vi.mock('@/shared/infrastructure/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === 'reports') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: mockReportMaybeSingle,
            }),
          }),
          delete: () => ({
            eq: mockDeleteEq,
          }),
        };
      }
      if (table === 'audit_logs') {
        return { insert: mockAuditInsert };
      }
      return {};
    },
  }),
}));

describe('Delete Report Authorization and Action', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'admin-1', app_metadata: {}, user_metadata: {} } },
      error: null,
    });
    mockSessionProfileMaybeSingle.mockResolvedValue({
      data: { role: 'admin', department_id: null },
      error: null,
    });
    mockReportMaybeSingle.mockResolvedValue({
      data: {
        id: 'report-1',
        tracking_code: 'NM-TEST',
        final_category: 'other',
        status: 'submitted',
      },
      error: null,
    });
    mockDeleteEq.mockResolvedValue({ error: null });
    mockAuditInsert.mockResolvedValue({ error: null });
  });

  it('allows only admin and dispatcher roles to delete reports', () => {
    expect(canDeleteGovernmentReports('admin')).toBe(true);
    expect(canDeleteGovernmentReports('dispatcher')).toBe(true);
    expect(canDeleteGovernmentReports('department_officer')).toBe(false);
    expect(canDeleteGovernmentReports('viewer')).toBe(false);
  });

  it('rejects unauthenticated delete requests', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    const formData = new FormData();
    formData.append('reportId', 'report-1');

    const result = await deleteReportAction(formData);
    expect(result.success).toBe(false);
    expect(mockDeleteEq).not.toHaveBeenCalled();
  });

  it('rejects viewer and department_officer delete requests', async () => {
    for (const role of ['viewer', 'department_officer']) {
      mockSessionProfileMaybeSingle.mockResolvedValueOnce({
        data: { role, department_id: 'dept-1' },
        error: null,
      });
      const formData = new FormData();
      formData.append('reportId', 'report-1');

      const result = await deleteReportAction(formData);
      expect(result.success).toBe(false);
      expect(mockDeleteEq).not.toHaveBeenCalled();
    }
  });

  it('returns an error when the report does not exist', async () => {
    mockReportMaybeSingle.mockResolvedValueOnce({ data: null, error: null });
    const formData = new FormData();
    formData.append('reportId', 'missing-id');

    const result = await deleteReportAction(formData);
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
    expect(mockDeleteEq).not.toHaveBeenCalled();
  });

  it('deletes the report, logs an audit record, and revalidates views for admin', async () => {
    const formData = new FormData();
    formData.append('reportId', 'report-1');
    formData.append('reason', 'Spam test message');

    const result = await deleteReportAction(formData);
    expect(result.success).toBe(true);
    expect(result.message).toContain('NM-TEST');
    expect(mockDeleteEq).toHaveBeenCalledWith('id', 'report-1');
    expect(mockAuditInsert).toHaveBeenCalledWith({
      actor_id: 'admin-1',
      action: 'delete_report',
      entity_type: 'report',
      entity_id: 'report-1',
      metadata: {
        tracking_code: 'NM-TEST',
        category: 'other',
        status: 'submitted',
        reason: 'Spam test message',
      },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith('/government/dashboard');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/map');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/track/NM-TEST');
  });
});
