# UI/UX Architecture Diagrams

## 1. Site Map

```mermaid
graph TD
  Landing["/ (Landing / SSR)"] --> LandingTabs["/landing/:tab (Single/Multi Voice)"]
  Landing --> Login["/app/login"]
  Landing --> Legal["/legal"]
  Legal --> LegalSlug["/legal/:slug"]

  Login --> AuthGuard
  AuthGuard --> Onboarding["/app/onboarding"]
  Onboarding --> UserIdSetup["/app/user-id-setup"]

  subgraph "App Shell (Authenticated)"
    AppShell["/app (AppShellLayout)"] --> Dashboard["/app (Account/Dashboard)"]
    AppShell --> Profile["/app/profile"]
    AppShell --> Account["/app/account"]
    AppShell --> Library["/library (SSR)"]
    AppShell --> ReaderV1["/app/library/:bookId/read"]
    AppShell --> ReaderV2["/app/reader-v2"]
    AppShell --> Workspace["/app/* (Workspace Catchall)"]
    AppShell --> Billing["/billing"]
  end

  Library --> ReaderV1

  subgraph "API Routes"
    APIBilling["/api/v2/billing/*"]
    APITTS["/api/v2/tts/*"]
    APIPublishing["/api/v2/publishing/*"]
    APIAI["/api/v2/ai/*"]
    APIOps["/api/v2/ops/*"]
    APIAdmin["/api/v2/admin/*"]
    APIVoiceClone["/api/v2/voice-clone/*"]
    APILibrary["/api/v2/library/*"]
    APIAuth["/api/auth/*"]
  end

  subgraph "Static"
    Robots["/robots.txt"]
    Sitemap["/sitemap.xml"]
    Offline["/offline"]
  end
```

## 2. User Journey — Primary Flow (Sign Up → Workspace)

```mermaid
journey
    title Core User Journey — Sign Up to First Action
    section Marketing
      Visit landing page: 5: User
      Explore voice demos: 4: User
      Click "Get Started": 5: User
    section Sign Up
      Navigate to /app/login: 3: User
      Fill registration form: 4: User
      Submit credentials: 3: User, System
      Wait for auth validation: 2: User
    section Onboarding
      Auth guard redirects to onboarding: 2: User, System
      Complete onboarding steps: 3: User
      User ID setup: 2: User
    section First Action
      Enter workspace: 3: User
      Locate "Create Novel": 2: User
      Start writing: 4: User
```

## 3. Component Tree

```mermaid
graph TD
  Root["&lt;Root&gt; (root.tsx)"] --> FullAppProviders["FullAppProviders"]
  Root --> DevCanonicalHostRedirect
  Root --> ServiceWorkerRegistrar

  FullAppProviders --> AppShellLayout["AppShellLayout (Template)"]

  AppShellLayout --> LiveWallpaper["LiveWallpaper (Background)"]
  AppShellLayout --> AppErrorBoundary["AppErrorBoundary"]
  AppShellLayout --> UiV2FlagProvider["UiV2FlagProvider"]
  AppShellLayout --> GenerationIndicator["GenerationIndicator"]
  AppShellLayout --> CommandPalette["CommandPalette (Lazy)"]
  AppShellLayout --> AppToaster["AppToaster"]

  AppErrorBoundary --> AuthGuard["AuthGuard (Template)"]

  AuthGuard --> OnboardingPage["Onboarding Route"]
  AuthGuard --> AccountPage["Account Route"]
  AuthGuard --> ProfilePage["Profile Route"]
  AuthGuard --> ReaderRoute["Reader Route"]
  AuthGuard --> WorkspaceCatchall["Workspace Catchall"]

  subgraph "UI Atoms (src/ui/)"
    Button["Button (motion.button)"]
    Input["Input"]
    Badge["Badge"]
    Avatar["Avatar"]
    Switch["Switch (Radix)"]
    Skeleton["Skeleton"]
    Spinner["Spinner"]
    Dialog["Dialog (Radix)"]
    Select["Select (Radix)"]
    Tabs["Tabs (Radix)"]
    Tooltip["Tooltip (Radix)"]
    Popover["Popover (Radix)"]
    Card["Card (GlassPanel)"]
    EmptyState["EmptyState"]
  end

  subgraph "Molecules"
    FormField["FormField (MISSING)"]
    NavigationBar["NavigationBar (MISSING)"]
    SearchBar["SearchBar (MISSING)"]
    DropdownMenu["DropdownMenu (MISSING)"]
    ProgressStepper["ProgressStepper (MISSING)"]
    PageHeader["PageHeader (MISSING)"]
  end

  subgraph "Organisms"
    AudioPlayer["AudioPlayer"]
    BookCard["BookCard"]
    SettingsPanel["SettingsPanel"]
    ImportModal["ImportModal"]
    AdminPanel["AdminPanel"]
  end

  AccountPage --> PageHeader
  AccountPage --> NavigationBar
  OnboardingPage --> ProgressStepper
  WorkspaceCatchall --> NavigationBar
  WorkspaceCatchall --> SearchBar
```

## 4. Design Token Relationships

```mermaid
graph LR
    subgraph "Brand"
        Brand[Brand Identity]
        Brand --> Primary["--vf-accent-primary (#38e8d0)"]
        Brand --> Secondary["--vf-accent-secondary (#4f7cff)"]
        Brand --> Tertiary["--vf-accent-tertiary (#ffb76b)"]
    end

    subgraph "Color Tokens"
        Primary --> Surface["Surface Colors"]
        Primary --> Text["Text Colors"]
        Primary --> Semantic["Semantic Colors"]
        Primary --> CyanRamp["Cyan 50-900"]

        Surface --> vf-bg["--vf-color-bg"]
        Surface --> vf-surface["--vf-color-surface"]
        Surface --> vf-elevated["--vf-color-bg-elevated"]

        Text --> vf-text["--vf-color-text"]
        Text --> vf-muted["--vf-color-text-muted"]
        Text --> vf-inverse["--vf-color-text-inverse"]

        Semantic --> Success["--vf-success #10b981"]
        Semantic --> Warning["--vf-warning #f59e0b"]
        Semantic --> Error["--vf-error #ef4444"]
    end

    subgraph "Design Tokens"
        Typography["Typography"] --> Sans["--font-sans (Sora)"]
        Typography --> Serif["--font-serif (Fraunces)"]
        Typography --> Mono["--font-mono (JetBrains Mono)"]

        Spacing["Spacing (4px grid)"] --> Space["--vf-space-*"]

        Radius["Border Radius"] --> Round["--vf-radius-*"]

        Shadow["Shadows"] --> Elevation["--vf-shadow-*"]

        ZIndex["Z-Index Ladder"] --> Z["--z-*"]

        Motion["Motion"] --> Duration["--dur-*"]
        Motion --> Easing["--ease-*"]
    end

    subgraph "Output"
        Tailwind["Tailwind @theme"] --> Utilities["Utility Classes"]
        Utilities --> bg-vf-bg
        Utilities --> text-vf-text
        Utilities --> shadow-glass-1
        Utilities --> rounded-card

        CSSVars["CSS Variables"] --> Components["Components (src/ui/)"]
        Components --> Button
        Components --> Card
        Components --> Dialog
    end

    Surface --> Tailwind
    Text --> Tailwind
    Shadow --> Tailwind
    Radius --> Tailwind
```

## 5. Accessibility Issue Map

```mermaid
graph TD
    A11y_Issues["Accessibility Issues"] --> SkipNav["Skip Navigation (2.4.1)"]
    A11y_Issues --> Contrast["Color Contrast (1.4.3)"]
    A11y_Issues --> Keyboard["Keyboard Access (2.1.1)"]
    A11y_Issues --> ScreenReader["Screen Reader (4.1.2)"]
    A11y_Issues --> Forms["Form Labels (1.3.1, 3.3.2)"]
    A11y_Issues --> ColorOnly["Color-Only Info (1.4.1)"]
    A11y_Issues --> Scrollbar["Hidden Scrollbars (4.1.3)"]
    A11y_Issues --> Focus["Focus Management (2.4.3, 2.4.7)"]
    A11y_Issues --> Motion["Reduced Motion (prefers-reduced-motion)"]

    SkipNav --> Fix1["Add SkipToContent component — HIGH"]
    Contrast --> Fix2["Verify glass panel text contrast — HIGH"]
    Contrast --> Fix3["Dark mode muted text contrast — MEDIUM"]
    Keyboard --> Fix4["Vaul Drawer focus trap — HIGH"]
    Keyboard --> Fix5["Custom interactive elements need tabIndex — MEDIUM"]
    ScreenReader --> Fix6["Avatar alt fallback — LOW"]
    ScreenReader --> Fix7["Radix Select version check — MEDIUM"]
    Forms --> Fix8["Create FormField molecule — HIGH"]
    Forms --> Fix9["Input aria-describedby for errors — HIGH"]
    ColorOnly --> Fix10["Badge icons for color-blind — MEDIUM"]
    Scrollbar --> Fix11["Remove global scrollbar hiding — HIGH"]
    Focus --> Fix12["AuthGuard redirect notification — MEDIUM"]
    Focus --> Fix13["Focus order in app shell — MEDIUM"]
    Motion --> Fix14["Verify prefers-reduced-motion — LOW"]

    classDef high fill:#ef444433,stroke:#ef4444
    classDef medium fill:#f59e0b33,stroke:#f59e0b
    classDef low fill:#3b82f633,stroke:#3b82f6
    class Fix1,Fix2,Fix4,Fix8,Fix9,Fix11 high
    class Fix3,Fix5,Fix7,Fix10,Fix12,Fix13 medium
    class Fix6,Fix14 low
```

## 6. UX Flow — Friction Heat Map

```mermaid
quadrantChart
    title UX Friction vs User Impact
    x-axis Low Friction --> High Friction
    y-axis Low Impact --> High Impact
    quadrant-1 "Fix Immediately"
    quadrant-2 "Monitor"
    quadrant-3 "Low Priority"
    quadrant-4 "Optimize Later"
    "Hidden scrollbars": [0.85, 0.90]
    "No skip-to-content": [0.10, 0.95]
    "Auth redirect (3+ hops)": [0.75, 0.85]
    "Generic page titles": [0.30, 0.50]
    "No breadcrumbs": [0.40, 0.60]
    "Dual reader routes": [0.60, 0.40]
    "No progress stepper": [0.70, 0.75]
    "No usage/upgrade prompts": [0.50, 0.65]
    "Command palette hidden": [0.55, 0.30]
    "Missing FormField": [0.65, 0.80]
    "Glass panel contrast": [0.45, 0.70]
    "Avatar alt text": [0.15, 0.25]
    "Badge color-only": [0.20, 0.35]
    "Workspace catchall masks 404s": [0.80, 0.70]
    "Loading states incomplete": [0.60, 0.85]
```

## 7. Implementation Roadmap (Gantt)

```mermaid
gantt
    title UI/UX Implementation Roadmap
    dateFormat  YYYY-MM-DD
    axisFormat  %b %d

    section Phase 1 — Critical A11y (Week 1)
    Skip-to-content link        :a11y1, 2026-06-15, 1d
    FormField molecule          :a11y2, after a11y1, 2d
    Input aria-describedby      :a11y3, after a11y2, 1d
    Remove global scrollbar hide :a11y4, after a11y1, 1d
    Vaul focus trap verification :a11y5, after a11y1, 1d

    section Phase 2 — UX Flow (Week 2)
    ProgressStepper component   :ux1, after a11y2, 2d
    PageHeader + Breadcrumbs    :ux2, after ux1, 2d
    NavigationBar component     :ux3, after ux2, 2d
    Consistent loading states   :ux4, after ux3, 2d

    section Phase 3 — Design Tokens (Week 3)
    Consolidate shadow systems  :dt1, after ux4, 1d
    Add missing --vf-danger     :dt2, after dt1, 0.5d
    Review glass contrast ratios:dt3, after dt2, 1d
    Dark mode text contrast fix :dt4, after dt3, 1d
    Design tokens audit         :dt5, after dt4, 2d

    section Phase 4 — Components (Week 3-4)
    DropdownMenu (Radix)        :comp1, after ux3, 2d
    SearchBar component         :comp2, after comp1, 2d
    DataTable component         :comp3, after comp2, 2d
    ToastNotification (Radix)   :comp4, after comp1, 1d

    section Phase 5 — Cleanup (Week 4)
    Consolidate landing versions :clean1, after comp3, 2d
    Resolve dual reader routes   :clean2, after clean1, 2d
    Update all page titles       :clean3, after clean2, 1d
    Auth redirect UX improvement :clean4, after clean1, 1d
```
