# WebNovel SaaS Platform Architecture Plan

## 1. Executive Summary
The goal is to restructure the V FLOW AI platform into a professional, production-grade SaaS application modeled after industry leaders like WebNovel, Wattpad, and Audible. The architecture will cleanly separate the **Consumer Experience (Reader/Listener)** from the **Creator Experience (Writer/Producer)**, while centralizing global concerns like Accounts and Billing.

## 2. Core Architectural Pillars

### A. The Consumer Portal (Reader & Listener Experience)
This is the primary acquisition and engagement area. It must be highly dense, immersive, and focused entirely on content discovery and consumption.

*   **Discover (Home)**: High-density grid of novels, comics, and audiobooks. Sections for "Trending," "New Releases," and algorithmic recommendations.
*   **Library (Shelf)**: User's personal collection. 
    *   *Continue Reading*: Quick access to current books and audiobooks with progress bars.
    *   *Favorites/Bookmarks*: Curated lists.
*   **The Player & Reader**:
    *   *Text Reader*: Distraction-free reading with typography/theme settings.
    *   *Audiobook Player*: Persistent bottom mini-player that seamlessly transitions to a full-screen or sidebar player (TTS, Voice Actors).
    *   *Social*: Chapter-level comments and book reviews.

### B. The Creator Studio (Writer & AI Production)
A dedicated, distraction-free environment for authors and producers. Modeled after "Inkstone" (WebNovel's creator center) but supercharged with AI.

*   **Studio Dashboard**: Analytics (views, read-through rates, earnings), recent drafts, and quick-actions.
*   **Book Manager**: Create/edit book metadata, cover art generation, and synopsis.
*   **Chapter Editor & AI Tools**:
    *   Rich text editor for drafting.
    *   *AI Writing Assistants*: Generate ideas, expand scenes, grammar checking.
    *   *AI Audio Production*: Assign TTS voices to characters, direct emotional delivery, generate audio previews.
    *   *Localization*: AI-driven one-click translation into multiple languages.
*   **Publishing Pipeline**: Schedule releases, manage locked/premium chapters.

### C. The Economy & Billing Center (Wallet)
Centralized monetization engine.

*   **Wallet/Tokens**: Users purchase virtual currency (Tokens/Coins) to unlock premium chapters or generate AI audio.
*   **Billing Dashboard**: Transaction history, subscription management (e.g., "Prime Listener Tier"), and payment methods.
*   **Creator Payouts**: Dashboard for authors to track token revenue and request payouts.

### D. Global Account Management
*   **Public Profile**: User avatars, reading stats, badges, and published works.
*   **Account Settings**: Security, preferences, notifications, and cross-device sync.

## 3. Proposed Application Routing Structure

```text
/ (Public Landing Page & SEO)
├── /discover                 # Main storefront (Novel Dashboard)
├── /library                  # User's reading shelf
├── /book/:id                 # Book details & reviews
├── /read/:id/:chapter        # The Reader/Player interface

/studio (Creator Center)
├── /studio/dashboard         # Creator analytics
├── /studio/books             # Manage works
├── /studio/editor/:bookId    # Writing & AI Audio Generation
├── /studio/assets            # Voice cloning & sound effects

/settings (Global)
├── /settings/profile         # User profile
├── /settings/account         # Security & preferences
├── /settings/billing         # Wallet, subscriptions, token top-up
```

## 4. UI/UX Strategy
*   **Layout Segregation**: The Consumer Portal uses a bottom-docked audio player and minimal sidebar. The Studio uses a professional, high-density SaaS sidebar with multi-pane layouts (Editor + AI Tools).
*   **Design System**: `ui-ux-pro-max` guidelines. Glassmorphism for consumer media, Brutalist/Minimalist high-contrast for the Creator Studio to maximize utility.
*   **Frictionless Switching**: A global user menu allows instant switching between "Reader Mode" and "Creator Mode" (like YouTube vs YouTube Studio).

## 5. Next Steps for Implementation
1.  **Route Restructuring**: Move billing out of the modal/app-shell into a dedicated `/settings/billing` global route. 
2.  **Studio Integration**: Refactor the current fragmented "Writing" and "Audio Studio" tools into a cohesive `/studio` route.
3.  **Account Centralization**: Consolidate `profile.tsx`, `account.tsx`, and `user-id-setup.tsx` into a clean `/settings` hub.
4.  **Database Alignment**: Ensure the schema supports the separation of `Consumer` vs `Creator` entities (e.g., wallet balances vs. creator earnings).