import React from 'react';
import { Loader2, UserCog } from 'lucide-react';

interface AdminRbacPanelProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  withSaving: <T>(key: string, action: () => Promise<T>, fallback?: string) => Promise<T>;
  isSaving: string;
  canRbacRead: boolean;
  canRbacWrite: boolean;
  rbacCatalog: any | null;
  rbacAssignments: any[];
  rbacDrafts: Record<string, { role: string; status: string }>;
  rbacSearch: string;
  isLoadingRbac: boolean;
  protectedRbacRows: Record<string, string>;
  currentActorUid: string;
  currentActorAssignment: any | null;
  activeSuperAdminCount: number;
  isProtectedRbacAssignment: (assignment: any) => boolean;
  markProtectedRbacAssignment: (uid: string, error: unknown) => void;
  onSetRbacDraft: (uid: string, updater: (prev: any) => any) => void;
  onSetRbacSearch: (query: string) => void;
  onReloadRbac: (query?: string) => void;
  onAssignRbacUser: (uid: string, role: string, status: string) => Promise<void>;
  onEnableRbacUser: (uid: string, note: string) => Promise<void>;
  onDisableRbacUser: (uid: string, note: string) => Promise<void>;
}

export const AdminRbacPanel: React.FC<AdminRbacPanelProps> = ({
  withSaving,
  isSaving,
  canRbacRead,
  canRbacWrite,
  rbacCatalog,
  rbacAssignments,
  rbacDrafts,
  rbacSearch,
  isLoadingRbac,
  protectedRbacRows,
  isProtectedRbacAssignment,
  onSetRbacDraft,
  onSetRbacSearch,
  onReloadRbac,
  onAssignRbacUser,
  onEnableRbacUser,
  onDisableRbacUser,
}) => {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
          <UserCog size={16} className="text-indigo-600" />
          Access Control
        </div>
        <div className="flex items-center gap-2">
          <input
            value={rbacSearch}
            onChange={(event) => onSetRbacSearch(event.target.value)}
            placeholder="Search operator uid"
            className="h-9 w-44 rounded-lg border border-gray-200 px-2.5 text-xs"
          />
          <button
            onClick={() => onReloadRbac(rbacSearch)}
            className="h-9 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700"
          >
            Refresh
          </button>
        </div>
      </div>

      {!canRbacRead ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">
          Missing `rbac.read` permission.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="mb-1 text-xs font-semibold text-gray-800">Role matrix</div>
            <div className="grid gap-2 md:grid-cols-2">
              {(rbacCatalog?.roles || []).map((roleName: any) => (
                <div key={roleName} className="rounded-lg border border-gray-200 bg-white p-2">
                  <div className="font-semibold text-gray-800">{roleName}</div>
                  <div className="mt-1 text-xs text-gray-600">
                    {(rbacCatalog?.matrix?.[roleName] || []).join(', ') || '-'}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="max-h-64 overflow-auto rounded-xl border border-gray-100">
            <table className="min-w-full text-xs">
              <thead className="sticky top-0 bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-2 py-2 text-left">UID</th>
                  <th className="px-2 py-2 text-left">Role</th>
                  <th className="px-2 py-2 text-left">Status</th>
                  <th className="px-2 py-2 text-left">Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoadingRbac && (
                  <tr>
                    <td colSpan={4} className="px-2 py-4 text-center">
                      <Loader2 size={14} className="mx-auto animate-spin" />
                    </td>
                  </tr>
                )}
                {!isLoadingRbac && rbacAssignments.map((assignment: any) => {
                  const draft = rbacDrafts[assignment.uid] || {
                    role: String(assignment.role || 'support_ops'),
                    status: String(assignment.status || 'active'),
                  };
                  const isProtected = isProtectedRbacAssignment(assignment);
                  const protectionReason = protectedRbacRows[String(assignment.uid || '').trim()] || '';
                  return (
                    <tr key={assignment.uid} className="border-t border-gray-100">
                      <td className="px-2 py-2">
                        <div className="font-semibold text-gray-800">{assignment.uid}</div>
                        <div className="text-xs text-gray-500">v{Number(assignment.version || 0)}</div>
                        {isProtected && (
                          <div className="mt-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-800">
                            Protected by server policy
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <select
                          value={draft.role}
                          onChange={(event) => onSetRbacDraft(assignment.uid, (prev) => ({ ...prev, role: event.target.value }))}
                          disabled={!canRbacWrite || isProtected}
                          className="h-8 rounded border border-gray-200 px-2 text-xs"
                          title="Role"
                        >
                          {(rbacCatalog?.roles || []).map((roleName: any) => (
                            <option key={roleName} value={roleName}>{roleName}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        <select
                          value={draft.status}
                          onChange={(event) => onSetRbacDraft(assignment.uid, (prev) => ({ ...prev, status: event.target.value }))}
                          disabled={!canRbacWrite || isProtected}
                          className="h-8 rounded border border-gray-200 px-2 text-xs"
                          title="Status"
                        >
                          <option value="active">active</option>
                          <option value="disabled">disabled</option>
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        {!canRbacWrite ? (
                          <span className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-500">read-only</span>
                        ) : isProtected ? (
                          <div className="max-w-[14rem] rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">
                            {protectionReason || 'Protected by server policy'}
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            <button
                              onClick={() => {
                                void withSaving(`rbac_save_${assignment.uid}`, async () => {
                                  await onAssignRbacUser(assignment.uid, draft.role, draft.status);
                                  onReloadRbac(rbacSearch);
                                });
                              }}
                              className="rounded border border-indigo-200 px-2 py-1 text-xs font-semibold text-indigo-700"
                            >
                              Save
                            </button>
                            {String(assignment.status || '').toLowerCase() === 'disabled' ? (
                              <button
                                onClick={() => {
                                  const note = window.prompt('Enable note (optional)') || '';
                                  void withSaving(`rbac_enable_${assignment.uid}`, async () => {
                                    await onEnableRbacUser(assignment.uid, note);
                                    onReloadRbac(rbacSearch);
                                  });
                                }}
                                className="rounded border border-emerald-200 px-2 py-1 text-xs font-semibold text-emerald-700"
                              >
                                Enable
                              </button>
                            ) : (
                              <button
                                onClick={() => {
                                  const note = window.prompt('Disable note (optional)') || '';
                                  void withSaving(`rbac_disable_${assignment.uid}`, async () => {
                                    await onDisableRbacUser(assignment.uid, note);
                                    onReloadRbac(rbacSearch);
                                  });
                                }}
                                className="rounded border border-red-200 px-2 py-1 text-xs font-semibold text-red-700"
                              >
                                Disable
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};
