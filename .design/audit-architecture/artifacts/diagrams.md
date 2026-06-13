# V-Flow AI Architecture Diagrams

## 1. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    User ||--o| UserProfile : "has"
    User ||--o| Wallet : "has"
    User ||--o{ Session : "has"
    User ||--o{ Account : "has"
    User ||--o{ Subscription : "has"
    User ||--o{ Novel : "writes"
    User ||--o{ TTSJob : "submits"
    User ||--o{ TTSAudio : "owns"
    User ||--o{ VoiceClone : "creates"
    User ||--o{ ApiKey : "manages"
    User ||--o{ BillingInvoice : "receives"
    Wallet ||--o{ Transaction : "records"
    Subscription ||--o{ BillingInvoice : "generates"
    Novel ||--o{ Chapter : "contains"
    Novel ||--o{ TTSJob : "references"
    Novel }|--|| Category : "belongs_to"
    VoiceClone ||--o{ VoiceSample : "has"
    VoiceClone ||--o{ TTSJob : "uses"
    Chapter ||--o{ TTSJob : "references"
    TTSJob ||--o| TTSAudio : "produces"

    User {
        text id PK
        text email UK
        boolean emailVerified
        text name
        text image
        text role "user|admin|superadmin"
        boolean banned
        text banReason
        integer banExpires
        integer createdAt
        integer updatedAt
    }

    UserProfile {
        text id PK
        text userId FK,UK
        text displayName
        text bio
        text avatarUrl
        text preferredLanguage
        text timezone
        boolean onboardingComplete
        text googleProfileJson
        integer createdAt
        integer updatedAt
        integer deletedAt
    }

    Wallet {
        text id PK
        text userId FK,UK
        integer balance
        integer lifetimeCredits
        integer createdAt
        integer updatedAt
    }

    Transaction {
        text id PK
        text walletId FK
        integer amount
        text type "tts_characters|voice_clone|subscription|refund|bonus|admin_adjustment"
        text description
        text referenceId
        integer createdAt
    }

    Subscription {
        text id PK
        text userId FK
        text plan "free|creator|pro|enterprise"
        text status "active|canceled|past_due|trialing|incomplete|expired"
        text stripeCustomerId
        text stripeSubscriptionId
        integer currentPeriodStart
        integer currentPeriodEnd
        integer trialStart
        integer trialEnd
        integer canceledAt
        integer createdAt
        integer updatedAt
    }

    Novel {
        text id PK
        text userId FK
        text title
        text description
        text coverImageUrl
        text categoryId FK
        text status "draft|published|archived"
        text tags
        text language
        integer wordCount
        integer publishedAt
        integer createdAt
        integer updatedAt
        integer deletedAt
    }

    Chapter {
        text id PK
        text novelId FK
        text title
        text content
        integer chapterNumber
        integer wordCount
        integer characterCount
        boolean isPublished
        integer sortOrder
        integer createdAt
        integer updatedAt
        integer deletedAt
    }

    TTSJob {
        text id PK
        text userId FK
        text novelId FK
        text chapterId FK
        text voiceCloneId FK
        text text
        integer characterCount
        text status "queued|processing|completed|failed|expired"
        text gcpProject
        text gcpRegion
        text errorMessage
        integer attemptCount
        text queueId
        text ttsAudioId FK
        integer createdAt
        integer updatedAt
    }

    TTSAudio {
        text id PK
        text userId FK
        text ttsJobId FK
        text r2Key
        text r2Bucket
        integer fileSize
        integer duration
        text format
        text status "active|expired|deleted"
        integer expiresAt
        integer deletedAt
        integer createdAt
    }

    VoiceClone {
        text id PK
        text userId FK
        text name
        text description
        text status "processing|active|failed|deleted"
        text gender
        text accent
        integer sampleCount
        text voiceId
        integer createdAt
        integer updatedAt
        integer deletedAt
    }

    VoiceSample {
        text id PK
        text voiceCloneId FK
        text r2Key
        text r2Bucket
        integer duration
        text format
        integer createdAt
    }

    BillingInvoice {
        text id PK
        text userId FK
        text subscriptionId FK
        text stripeInvoiceId
        integer amount
        text currency
        text status "draft|open|paid|uncollectible|void"
        integer periodStart
        integer periodEnd
        integer paidAt
        text receiptUrl
        integer createdAt
    }

    Category {
        text id PK
        text name UK
        text slug UK
        text description
        integer createdAt
    }

    ApiKey {
        text id PK
        text userId FK
        text name
        text keyHash UK
        text keyPrefix
        text scopes
        integer lastUsedAt
        integer expiresAt
        integer createdAt
        integer deletedAt
    }

    RateLimitLog {
        text id PK
        text userId FK
        text action "tts_generate|voice_clone|api_call"
        text identifier
        integer windowStart
        integer requestCount
        boolean limited
        integer createdAt
    }

    AnalyticsEvent {
        text id PK
        text userId FK
        text event
        text properties
        text sessionId
        text ipAddress
        text userAgent
        integer createdAt
    }

    GcpProjectUsage {
        text id PK
        text projectName UK
        text gcpRegion
        text apiKeyPrefix
        integer rpmLimit
        integer currentRpm
        integer totalRequests
        integer lastResetAt
        text status "active|degraded|exhausted|disabled"
        integer createdAt
        integer updatedAt
    }
```

## 2. API Sequence Diagram — TTS Generation (Core Happy Path)

```mermaid
sequenceDiagram
    actor User
    participant Browser as React SPA
    participant CF as Cloudflare Edge
    participant TTSWorker as TTS Worker
    participant Queue as CF Queue
    participant Consumer as Queue Consumer
    participant GCP as Vertex AI REST
    participant R2 as CF R2
    participant DB as Turso DB

    User->>Browser: Clicks "Generate TTS"
    Browser->>CF: POST /api/tts/generate
    CF->>CF: Check rate limit (15 RPM)
    alt Rate Limited
        CF-->>Browser: 429 Rate Limit Exceeded
        Browser-->>User: Show rate limit error
    else Within Limit
        CF->>TTSWorker: Forward request
        TTSWorker->>DB: INSERT tts_job (status: queued)
        TTSWorker->>Queue: Send TTS job message
        TTSWorker-->>CF: 202 Accepted (jobId)
        CF-->>Browser: { jobId, status: "queued" }
        Browser-->>User: Show job queued state

        Note over Consumer,GCP: Async processing
        Queue->>Consumer: Deliver job message
        Consumer->>Consumer: Select GCP region (round-robin via KV)
        Consumer->>GCP: POST https://{region}-aiplatform.googleapis.com/...
        GCP-->>Consumer: Audio binary response
        Consumer->>R2: PUT audio file (7-day TTL key)
        Consumer->>Consumer: Update GcpProjectUsage RPM counter
        Consumer->>DB: UPDATE tts_job (status: completed)
        Consumer->>DB: INSERT tts_audio (expiresAt: now+7d)

        Browser->>CF: GET /api/tts/jobs/:jobId (polling)
        CF->>TTSWorker: Forward
        TTSWorker->>DB: SELECT status
        TTSWorker-->>CF: { status: "completed", audioId }
        CF-->>Browser: Updated status
        Browser-->>User: Show audio ready
    end
```

## 3. Component Tree

```mermaid
graph TD
    Root[Root Layout] --> LandingRoutes
    Root --> AuthRoutes
    Root --> AppLayout
    Root --> AdminLayout

    LandingRoutes --> LandingPage
    LandingRoutes --> AboutPage
    LandingRoutes --> PricingPage
    LandingRoutes --> BlogListPage
    LandingRoutes --> BlogPostPage
    LandingRoutes --> DocsPage
    LandingRoutes --> ContactPage
    LandingRoutes --> LegalPages

    AuthRoutes --> SignInPage
    AuthRoutes --> SignUpPage
    AuthRoutes --> ForgotPasswordPage
    AuthRoutes --> ResetPasswordPage
    AuthRoutes --> GoogleCallbackPage

    AppLayout --> AppSidebar
    AppLayout --> AppContent[App Content Area]
    AppContent --> DashboardPage
    AppContent --> NovelListPage
    AppContent --> NovelEditorPage
    AppContent --> ChapterEditorPage
    AppContent --> TTSListPage
    AppContent --> TTSJobDetailPage
    AppContent --> VoiceCloneListPage
    AppContent --> VoiceCloneDetailPage
    AppContent --> BillingPage
    AppContent --> SettingsPage

    NovelEditorPage --> ChapterList
    NovelEditorPage --> NovelForm
    ChapterEditorPage --> RichTextEditor
    ChapterEditorPage --> AutoSaveIndicator

    TTSListPage --> TTSGenerateForm
    TTSListPage --> TTSCardList[TTSCard List]
    TTSCard --> AudioPlayer

    VoiceCloneListPage --> VoiceCloneForm
    VoiceCloneListPage --> VoiceCloneCardList[VoiceCloneCard List]
    VoiceCloneDetailPage --> SampleUploader

    BillingPage --> SubscriptionCard
    BillingPage --> UsageMeter
    BillingPage --> InvoiceList

    AdminLayout --> AdminSidebar
    AdminLayout --> AdminContent[Admin Content Area]
    AdminContent --> AdminDashboardPage
    AdminContent --> AdminUsersPage
    AdminContent --> AdminUserDetailPage
    AdminContent --> AdminAnalyticsPage
    AdminContent --> AdminSystemPage

    subgraph Shared Components
        Button
        Input
        Select
        Dialog
        Toast
        Sheet
        DropdownMenu
        Tabs
        Tooltip
        Avatar
        Badge
        Card
        Skeleton
        EmptyState
        ErrorBoundary
        Pagination
        FileUpload
    end
```

## 4. System Architecture Overview

```mermaid
graph LR
    subgraph "Client Layer"
        Browser["Browser (React SPA)"]
        Crawler["Search Engine Crawler"]
    end

    subgraph "Cloudflare Edge"
        CF_DNS["Cloudflare DNS"]
        CF_WAF["WAF + DDoS Protection"]
        CF_RL["Rate Limiting"]
        CF_Cache["CDN Cache"]
    end

    subgraph "Cloudflare Pages"
        Pages_SSR["Landing SSR Function"]
        Pages_SPA["App SPA Static"]
        Pages_API["API Functions"]
        Pages_Admin["Admin SPA Static"]
    end

    subgraph "Domain Workers"
        Worker_Novel["Novel Worker"]
        Worker_TTS["TTS Worker"]
        Worker_Billing["Billing Worker"]
    end

    subgraph "Background Processing"
        Queue["CF Queue vf-tts-jobs"]
        Consumer["Queue Consumer"]
        Cron["Cron Cleanup (6h)"]
    end

    subgraph "Data Layer"
        Turso["Turso DB (libsql)"]
        KV["KV Namespaces"]
        R2_Audio["R2: Audio Storage"]
        R2_Novel["R2: Novel Storage"]
        R2_Billing["R2: Billing Receipts"]
    end

    subgraph "External Services"
        VertexAI["Vertex AI REST API"]
        Stripe["Stripe API"]
        Google["Google OAuth"]
        Resend["Resend Email"]
        GCP_P1["GCP Project 1"]
        GCP_P2["GCP Project 2"]
        GCP_P3["GCP Project 3"]
    end

    Browser --> CF_DNS
    Crawler --> CF_DNS
    CF_DNS --> CF_WAF
    CF_WAF --> CF_RL
    CF_RL --> CF_Cache

    CF_Cache --> Pages_SSR
    CF_Cache --> Pages_SPA
    CF_Cache --> Pages_Admin

    Pages_SSR --> Turso
    Pages_SSR --> KV
    Pages_API --> Turso
    Pages_API --> KV

    Worker_Novel --> Turso
    Worker_Novel --> KV
    Worker_Novel --> R2_Novel

    Worker_TTS --> Turso
    Worker_TTS --> KV
    Worker_TTS --> Queue
    Worker_TTS --> R2_Audio

    Worker_Billing --> Turso
    Worker_Billing --> KV
    Worker_Billing --> R2_Billing
    Worker_Billing --> Stripe

    Queue --> Consumer
    Consumer --> VertexAI
    Consumer --> R2_Audio
    Consumer --> Turso
    Consumer --> GCP_P1
    Consumer --> GCP_P2
    Consumer --> GCP_P3

    Cron --> Turso
    Cron --> R2_Audio
    Cron --> R2_Novel

    Pages_SSR --> Resend
    Pages_API --> Google

    style Pages_SSR fill:#f9f,stroke:#333
    style Pages_SPA fill:#bbf,stroke:#333
    style Worker_TTS fill:#f96,stroke:#333
    style Consumer fill:#f96,stroke:#333
    style Turso fill:#6f6,stroke:#333
    style VertexAI fill:#99f,stroke:#333
```

## 5. User Flow — Full Auth + TTS Generation

```mermaid
flowchart TD
    Start([User visits vflowai.com]) --> Landing{Landing Page}
    Landing -->|Not signed in| LandingContent[View landing, pricing, blog]
    Landing -->|Clicks Sign In| SignIn[Sign In Page]
    
    SignIn -->|Email/Password| EmailAuth[better-auth email sign-in]
    SignIn -->|Google OAuth| GoogleAuth[Google OAuth flow]
    
    EmailAuth -->|Success| AuthCheck
    GoogleAuth -->|Success| AuthCheck
    
    AuthCheck{New user?}
    AuthCheck -->|Yes| Onboarding[Onboarding Wizard]
    AuthCheck -->|No| Dashboard[Dashboard]
    
    Onboarding --> Dashboard
    
    Dashboard -->|Create novel| NovelEditor[Novel Editor]
    Dashboard -->|Manage novels| NovelList[Novel List]
    Dashboard -->|TTS| TTSFlow
    
    NovelEditor -->|Write chapters| ChapterEdit[Chapter Editor]
    NovelEditor -->|Select text| TTSSelection[Text Selection]
    
    TTSSelection --> GenerateTTS[Generate TTS]
    NovelList --> GenerateTTS
    
    subgraph TTSFlow [TTS Generation Flow]
        GenerateTTS --> RL{15 RPM check}
        RL -->|Rate limited| RateLimited[429 Error]
        RL -->|OK| JobQueued[Job Queued]
        JobQueued --> PollStatus[Poll job status]
        PollStatus -->|Processing| Waiting[Wait 2s...]
        Waiting --> PollStatus
        PollStatus -->|Completed| AudioReady[Audio Ready]
        AudioReady -->|Play| AudioPlay[Inline player]
        AudioReady -->|Download| AudioDL[Presigned URL]
        AudioReady -->|7 days| AudioExpire[Auto-deleted]
    end
    
    RateLimited -->|Wait 60s| Retry[Retry]
    
    Dashboard -->|Voice| VCFlow
    subgraph VCFlow [Voice Clone Flow]
        VCCreate[Create Voice Clone] --> UploadSamples[Upload audio samples]
        UploadSamples --> VCRL{15 RPM check}
        VCRL -->|OK| VCProcessing[Processing]
        VCProcessing --> VCActive[Active]
        VCActive --> UseInTTS[Use in TTS]
    end
    
    Dashboard -->|Billing| BillingFlow
    subgraph BillingFlow [Subscription Flow]
        ViewPlans[View Plans] --> SelectPlan[Select Plan]
        SelectPlan --> StripeCheckout[Stripe Checkout]
        StripeCheckout -->|Success| PlanActive[Plan Active]
        PlanActive --> UsageMeter[Usage Meter]
    end
    
    Dashboard -->|Admin| AdminPanel[Admin Panel]
    AdminPanel --> UserMgmt[User Management]
    AdminPanel --> Analytics[Analytics Dashboard]
    AdminPanel --> SystemHealth[System Health]
```

## 6. GCP Region Round-Robin for TTS

```mermaid
flowchart LR
    subgraph "TTS Queue Consumer"
        Receive[Receive Job] --> KV_Read[Read GCP routing table from KV]
        KV_Read --> Select[Select optimal region]
        Select --> R1{Project 1}
        Select --> R2{Project 2}
        Select --> R3{Project 3}
    end

    subgraph "GCP Regions"
        R1 -->|us-central1| US["GCP US Central"]
        R2 -->|europe-west4| EU["GCP Europe West"]
        R3 -->|asia-east1| ASIA["GCP Asia East"]
    end

    subgraph "RPM Tracking"
        US --> UpdateKV[Update RPM counters in KV]
        EU --> UpdateKV
        ASIA --> UpdateKV
        UpdateKV --> Check{RPM threshold?}
        Check -->|Under 60 RPM| Route[Route to selected region]
        Check -->|Over threshold| Next[Next region]
        Next --> Check2{All exhausted?}
        Check2 -->|No| Route
        Check2 -->|Yes| RetryDelay[Retry with delay]
    end

    Route --> VertexCall[Vertex AI REST Call]
    VertexCall --> Success[Success]
    VertexCall --> Error[Error]
    Error --> Retry[Retry next region]
    Retry --> KV_Read
```

## 7. Rate Limiting Architecture

```mermaid
flowchart TD
    Request[Incoming Request] --> CF_RL{Cloudflare Native Rate Limiting}
    
    CF_RL -->|TTS/VC: >15 RPM| Block429[Block: 429 Too Many Requests]
    CF_RL -->|Other: >60 RPM| Block429
    CF_RL -->|Within limits| Pass[Pass to Worker]
    
    Pass --> Worker[Domain Worker]
    Worker --> DBRateLog[Log to rate_limit_log table]
    Worker --> Process[Process request]
    
    subgraph "Rate Limit Config (wrangler.jsonc)"
        TTS_LIMITER["TTS_LIMITER: 15 RPM per user<br/>period: 60s<br/>burst: 3"]
        VC_LIMITER["VOICE_CLONE_LIMITER: 15 RPM per user<br/>period: 60s"]
        STANDARD_LIMITER["STANDARD_LIMITER: 60 RPM per user<br/>period: 60s"]
        ADMIN_LIMITER["ADMIN_LIMITER: 300 RPM<br/>period: 60s"]
    end
    
    Block429 --> Response[Response: 429 + Retry-After header]
    Process --> Success[200/201 Response]
```
