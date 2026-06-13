import React from 'react';
import { VoiceClonePreviewPlayer } from '../VoiceClonePreviewPlayer';
import { formatFileSize } from '../voiceCloneUtils';

interface WorkspaceRailProps {
  shouldShowWorkspaceRail: boolean;
  workspaceResultSummary: {
    title: string;
    status: string;
    detail: string;
  };
  activeToolTab: string;
  referenceAudio: File | null;
  referencePreviewUrl: string;
  targetAudio: File | null;
  targetPreviewUrl: string;
  result: {
    fileName: string;
    previewUrl: string;
    downloadUrl: string;
    response: {
      status?: string;
    };
  } | null;
}

export const WorkspaceRail: React.FC<WorkspaceRailProps> = ({
  shouldShowWorkspaceRail,
  workspaceResultSummary,
  activeToolTab,
  referenceAudio,
  referencePreviewUrl,
  targetAudio,
  targetPreviewUrl,
  result,
}) => {
  if (!shouldShowWorkspaceRail) return null;

  return (
    <aside className="vf-voice-clone-rail">
      <div className="vf-voice-clone-rail-card">
        <div className="vf-voice-clone-rail-head">
          <div>
            <p className="vf-voices-kicker">Session status</p>
            <h3 className="vf-voice-clone-rail-title">{workspaceResultSummary.title}</h3>
          </div>
          <span className="vf-voice-clone-status-chip">{workspaceResultSummary.status}</span>
        </div>
        <p className="vf-voice-clone-rail-copy">{workspaceResultSummary.detail}</p>
      </div>

      {activeToolTab === 'clone' ? (
        <>
          <div className="vf-voice-clone-rail-card">
            <div className="vf-voice-clone-rail-head">
              <h3 className="vf-voice-clone-rail-title">Preview sources</h3>
            </div>
            <div className="vf-voice-clone-preview-stack">
              <VoiceClonePreviewPlayer
                label="Reference audio"
                name={referenceAudio?.name || 'Not selected'}
                meta={formatFileSize(referenceAudio)}
                previewUrl={referencePreviewUrl}
                fallback="Upload a reference clip to preview it here."
                tone="source"
              />
              <VoiceClonePreviewPlayer
                label="Target audio"
                name={targetAudio?.name || 'Not selected'}
                meta={formatFileSize(targetAudio)}
                previewUrl={targetPreviewUrl}
                fallback="Upload a target clip to preview it here."
                tone="source"
              />
            </div>
          </div>

          {result ? (
            <div className="vf-voice-clone-rail-card">
              <div className="vf-voice-clone-rail-head">
                <h3 className="vf-voice-clone-rail-title">Latest output</h3>
                {result.response.status ? <span className="vf-voice-clone-status-chip">{result.response.status}</span> : null}
              </div>
              <VoiceClonePreviewPlayer
                label="Output audio"
                name={result.fileName || 'Generated output'}
                meta={result.response.status ? `Status: ${String(result.response.status)}` : 'Rendered preview'}
                previewUrl={result.previewUrl}
                fallback="Output was generated, but no preview URL was returned by the backend."
                tone="output"
                downloadUrl={result.downloadUrl}
                downloadFileName={result.fileName}
                downloadLabel="Download output"
              />
            </div>
          ) : null}
        </>
      ) : activeToolTab === 'separate' ? (
        <>
          <div className="vf-voice-clone-rail-card">
            <div className="vf-voice-clone-rail-head">
              <h3 className="vf-voice-clone-rail-title">Source Mix</h3>
            </div>
            {/* Source mix preview could go here if needed, but it's already in the main content */}
          </div>
        </>
      ) : null}
    </aside>
  );
};
