import fs from 'fs';
import path from 'path';

const mainAppPath = path.resolve('frontend/src/app/workspace/MainApp.tsx');
let content = fs.readFileSync(mainAppPath, 'utf8');

const importStr = "import { useStudioStore } from './stores/useStudioStore';\nimport { useAudioStore } from './stores/useAudioStore';\n";
content = content.replace("import { useUiStore } from './stores/useUiStore';", "import { useUiStore } from './stores/useUiStore';\n" + importStr);

const stateToReplace = [
  "const [text, setText] = useState<string>",
  "const [settings, setSettings] = useState<GenerationSettings>",
  "const [isGenerating, setIsGenerating] = useState(false)",
  "const [progress, setProgressState] = useState(0)",
  "const [generationTiming, setGenerationTiming] = useState<GenerationTimingSnapshot | null>(null)",
  "const [generatedAudioUrl, setGeneratedAudioUrl] = useState<string | null>(null)",
  "const [audioPlayerAutoplayNonce, setAudioPlayerAutoplayNonce] = useState(0)",
  "const [audioPlayerSessionKey, setAudioPlayerSessionKey] = useState('')",
  "const [liveAudioChunks, setLiveAudioChunks] = useState<LiveAudioChunkItem[]>([])",
  "const [studioQueueState, setStudioQueueState] = useState<StudioQueueState | null>",
  "const [studioQueueAudioUrls, setStudioQueueAudioUrls] = useState<Record<string, string>>({})",
  "const [studioMobilePanels, setStudioMobilePanels] = useState({",
  "const [studioEditorMode, setStudioEditorMode] = useState<StudioEditorMode>",
  "const [studioDirectorModeState, setStudioDirectorModeState] = useState<StudioDirectorModeState>(DEFAULT_STUDIO_DIRECTOR_MODE_STATE)",
  "const [studioDirectorPreview, setStudioDirectorPreview] = useState<StudioDirectorPreviewState | null>(null)",
  "const [isStudioEditorFullscreen, setIsStudioEditorFullscreen] = useState(false)",
  "const [customMusicTrackUpload, setCustomMusicTrackUpload] = useState<CustomStudioMusicTrackUpload | null>(null)",
  "const [engineSwitchInProgress, setEngineSwitchInProgress] = useState<GenerationSettings['engine'] | null>(null)",
  "const [managedActiveEngine, setManagedActiveEngine] = useState<GenerationSettings['engine'] | null>(null)",
  "const [ttsRuntimeStatus, setTtsRuntimeStatus] = useState<Record<ActiveTtsEngineKey, EngineRuntimeStatus>>",
  "const [ttsAccessState, setTtsAccessState] = useState<TtsAccessState>"
];

// In order to effectively replace the useState hooks, we must carefully locate and remove them 
// and instead destructure from the stores.
// Since this script is simple, I'll use a placeholder replacement or a prompt to manual fix via sed/replace later.

// Just write the script to do exactly what we need
let newDestructured = `  const {
    text, setText,
    settings, setSettings,
    isGenerating, setIsGenerating,
    progress: progressState, setProgress: setProgressState,
    generationTiming, setGenerationTiming,
    engineSwitchInProgress, setEngineSwitchInProgress,
    managedActiveEngine, setManagedActiveEngine,
    ttsRuntimeStatus, setTtsRuntimeStatus,
    ttsAccessState, setTtsAccessState,
    studioMobilePanels, setStudioMobilePanels,
    studioEditorMode, setStudioEditorMode,
    studioDirectorModeState, setStudioDirectorModeState,
    studioDirectorPreview, setStudioDirectorPreview,
    isStudioEditorFullscreen, setIsStudioEditorFullscreen,
    customMusicTrackUpload, setCustomMusicTrackUpload,
  } = useStudioStore();

  const {
    generatedAudioUrl, setGeneratedAudioUrl,
    audioPlayerAutoplayNonce, setAudioPlayerAutoplayNonce,
    audioPlayerSessionKey, setAudioPlayerSessionKey,
    liveAudioChunks, setLiveAudioChunks,
    studioQueueState, setStudioQueueState,
    studioQueueAudioUrls, setStudioQueueAudioUrls,
  } = useAudioStore();
`;

// we should insert this right after the useUiStore destructure.
const uiStoreDestructRegex = /const \{[\s\S]*?\} = useUiStore\(\);/;
content = content.replace(uiStoreDestructRegex, (match) => {
  return match + "\n" + newDestructured;
});

// Now we need to remove the useStates
stateToReplace.forEach(hook => {
  // Regex to match the useState line and any arguments spreading across lines until the closing parenthesis
  // This is tricky for multiline useStates (like settings, text).
  const regex = new RegExp(`\\s*` + hook.replace(/[.*+?^$()|[\]\\]/g, '\\$&') + `[\\s\\S]*?\\);\\n?`);
  content = content.replace(regex, '');
});

// A few of them have different formatting or might not match perfectly.
// text
content = content.replace(/\s*const \[text, setText\] = useState<string>\(\(\) => \([\s\S]*?\)\);\n?/, '');
// settings
content = content.replace(/\s*const \[settings, setSettings\] = useState<GenerationSettings>\(\(\) => \{[\s\S]*?return studioSettings;\n  \}\);\n?/, '');
// studioQueueState
content = content.replace(/\s*const \[studioQueueState, setStudioQueueState\] = useState<StudioQueueState \| null>\(\(\) => \([\s\S]*?\)\);\n?/, '');
// studioMobilePanels
content = content.replace(/\s*const \[studioMobilePanels, setStudioMobilePanels\] = useState\(\{[\s\S]*?\}\);\n?/, '');
// studioEditorMode
content = content.replace(/\s*const \[studioEditorMode, setStudioEditorMode\] = useState<StudioEditorMode>\(\(\) => \{[\s\S]*?\}\);\n?/, '');

// Fix ttsRuntimeStatus and ttsAccessState
content = content.replace(/\s*const \[ttsRuntimeStatus, setTtsRuntimeStatus\] = useState<Record<ActiveTtsEngineKey, EngineRuntimeStatus>>\(\{[\s\S]*?\}\);\n?/, '');
content = content.replace(/\s*const \[ttsAccessState, setTtsAccessState\] = useState<TtsAccessState>\(\{[\s\S]*?\}\);\n?/, '');


// progress
content = content.replace(/\s*const \[progress, setProgressState\] = useState\(0\);\n?/, '');

// The rest should be single lines mostly or matchable. Let's do a catch-all for remaining ones
const simpleStates = [
  "const [isGenerating, setIsGenerating] = useState(false);",
  "const [generationTiming, setGenerationTiming] = useState<GenerationTimingSnapshot | null>(null);",
  "const [generatedAudioUrl, setGeneratedAudioUrl] = useState<string | null>(null);",
  "const [audioPlayerAutoplayNonce, setAudioPlayerAutoplayNonce] = useState(0);",
  "const [audioPlayerSessionKey, setAudioPlayerSessionKey] = useState('');",
  "const [liveAudioChunks, setLiveAudioChunks] = useState<LiveAudioChunkItem[]>([]);",
  "const [studioQueueAudioUrls, setStudioQueueAudioUrls] = useState<Record<string, string>>({});",
  "const [studioDirectorModeState, setStudioDirectorModeState] = useState<StudioDirectorModeState>(DEFAULT_STUDIO_DIRECTOR_MODE_STATE);",
  "const [studioDirectorPreview, setStudioDirectorPreview] = useState<StudioDirectorPreviewState | null>(null);",
  "const [isStudioEditorFullscreen, setIsStudioEditorFullscreen] = useState(false);",
  "const [customMusicTrackUpload, setCustomMusicTrackUpload] = useState<CustomStudioMusicTrackUpload | null>(null);",
  "const [engineSwitchInProgress, setEngineSwitchInProgress] = useState<GenerationSettings['engine'] | null>(null);",
  "const [managedActiveEngine, setManagedActiveEngine] = useState<GenerationSettings['engine'] | null>(null);"
];

simpleStates.forEach(line => {
    content = content.replace(new RegExp(`\\s*` + line.replace(/[.*+?^$()|[\]\\]/g, '\\$&') + `\\n?`), '');
});

fs.writeFileSync(mainAppPath, content, 'utf8');
console.log("Successfully replaced Phase 2 states.");
