import React from 'react';
import { CloudDownload, CloudUpload, FolderOpen, Loader2 } from 'lucide-react';
import { Button } from './Button';
import { DriveConnectionState, NovelProject } from '../types';

export interface SettingsPanelProps {
  driveState: DriveConnectionState;
  isConnectingDrive: boolean;
  isUploadingToDrive: boolean;
  isDownloadingFromDrive: boolean;
  selectedProjectId: string;
  selectedProject: NovelProject | null;
  boundLocalFolderName: string;
  isBindingLocalFolder: boolean;
  localFolderStatus: string;
  isPhone: boolean;
  onDriveConnectAction: () => Promise<void>;
  onUploadCurrentNovelToDrive: () => Promise<void>;
  onDownloadNovelFromDrive: () => Promise<void>;
  onBindLocalFolder: () => Promise<void>;
  onRenameNovel: (project: NovelProject) => void;
  onDeleteNovel: (project: NovelProject) => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  driveState,
  isConnectingDrive,
  isUploadingToDrive,
  isDownloadingFromDrive,
  selectedProjectId,
  selectedProject,
  boundLocalFolderName,
  isBindingLocalFolder,
  localFolderStatus,
  isPhone,
  onDriveConnectAction,
  onUploadCurrentNovelToDrive,
  onDownloadNovelFromDrive,
  onBindLocalFolder,
  onRenameNovel,
  onDeleteNovel,
}) => {
  const canConnectDrive = driveState.status !== 'checking' && driveState.status !== 'connected';
  const connectLabel = driveState.status === 'needs_google_identity' 
    ? 'Link Google Account' 
    : driveState.status === 'needs_login' 
      ? 'Login with Google' 
      : 'Reconnect Google Drive';

  return (
    <div className="space-y-4">
      {/* Cloud Sync Section */}
      <div className="space-y-3">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-indigo-600/70">Cloud Sync (Drive)</h4>
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/30 p-3 shadow-sm">
          <p className="mb-3 text-[11px] text-gray-600 leading-relaxed font-medium">{driveState.message}</p>
          <div className="grid grid-cols-1 gap-2">
            <Button
              onClick={onDriveConnectAction}
              disabled={!canConnectDrive || isConnectingDrive}
              className={`w-full bg-indigo-600 text-white hover:bg-indigo-700 shadow-md shadow-indigo-200/50 font-bold ${
                isPhone ? 'min-h-10 text-xs' : 'min-h-11 text-sm'
              }`}
            >
              {isConnectingDrive ? (
                <Loader2 size={14} className="animate-spin mr-2" />
              ) : (
                <FolderOpen size={14} className="mr-2" />
              )}
              {driveState.status === 'connected' ? 'Connected' : connectLabel}
            </Button>
            {driveState.status === 'connected' && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => { void onUploadCurrentNovelToDrive(); }}
                  disabled={isUploadingToDrive || !selectedProjectId}
                  className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 transition-all disabled:opacity-50"
                >
                  {isUploadingToDrive ? <Loader2 size={12} className="animate-spin" /> : <CloudUpload size={14} />} Upload
                </button>
                <button
                  onClick={() => { void onDownloadNovelFromDrive(); }}
                  disabled={isDownloadingFromDrive}
                  className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 transition-all disabled:opacity-50"
                >
                  {isDownloadingFromDrive ? <Loader2 size={12} className="animate-spin" /> : <CloudDownload size={14} />} Download
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Local Strategy Section */}
      <div className="pt-2 border-t border-gray-100">
        <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-indigo-600/70">Local Strategy</h4>
        <div className="rounded-xl border border-gray-100 bg-gray-50/50 p-3">
          <div className="flex items-start gap-2.5">
            <div
              className={`mt-0.5 h-2 w-2 rounded-full ${
                boundLocalFolderName ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' : 'bg-gray-300'
              }`}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold text-gray-800">{boundLocalFolderName || 'No local folder bound'}</p>
              {localFolderStatus && localFolderStatus !== 'No local folder bound.' && (
                <p className="mt-0.5 text-[10px] text-gray-500 leading-normal">{localFolderStatus}</p>
              )}
            </div>
          </div>
          <button
            onClick={() => { void onBindLocalFolder(); }}
            disabled={isBindingLocalFolder}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white py-2 text-[10px] font-bold text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            {isBindingLocalFolder ? <Loader2 size={12} className="animate-spin" /> : <FolderOpen size={12} />}
            Bind Different Folder
          </button>
        </div>
      </div>

      {/* Novel Metadata Section */}
      <div className="pt-2 border-t border-gray-100">
        <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-indigo-600/70">Novel Metadata</h4>
        <div className="rounded-xl border border-gray-100 bg-white p-3 space-y-3">
          <div>
            <p className="text-[10px] font-bold text-gray-500 uppercase mb-1">Created</p>
            <p className="text-[11px] text-gray-700">
              {selectedProject?.createdTime ? new Date(selectedProject.createdTime).toLocaleDateString() : 'N/A'}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => selectedProject && onRenameNovel(selectedProject)}
              className="flex-1 rounded-lg border border-gray-200 py-1.5 text-[10px] font-bold text-gray-600 hover:bg-gray-50"
            >
              Rename Novel
            </button>
            <button
              onClick={() => selectedProject && onDeleteNovel(selectedProject)}
              className="flex-1 rounded-lg border border-red-100 py-1.5 text-[10px] font-bold text-red-600 hover:bg-red-50"
            >
              Delete Permanently
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
