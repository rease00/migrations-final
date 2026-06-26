export type LegalDocumentId =
  | 'terms'
  | 'privacy'
  | 'acceptable-use'
  | 'cookies'
  | 'billing-refunds'
  | 'copyright'
  | 'ai-disclosure';

export interface LegalSection {
  heading: string;
  paragraphs: string[];
}

export interface LegalDocument {
  id: LegalDocumentId;
  path: string;
  title: string;
  description: string;
  lastUpdated: string;
  sections: LegalSection[];
}

export interface LegalLink {
  path: string;
  label: string;
}

export const LEGAL_LINKS: LegalLink[] = [
  { path: '/legal/terms', label: 'Terms' },
  { path: '/legal/privacy', label: 'Privacy' },
  { path: '/legal/ai-disclosure', label: 'AI Disclosure' },
  { path: '/legal/acceptable-use', label: 'Acceptable Use' },
  { path: '/legal/cookies', label: 'Cookies' },
  { path: '/legal/billing-refunds', label: 'Billing & Refunds' },
  { path: '/legal/copyright', label: 'Copyright' },
];

const LEGAL_DOCUMENTS: LegalDocument[] = [
  {
    id: 'terms',
    path: '/legal/terms',
    title: 'Terms of Service',
    description:
      'Rules for accessing and using V-Flow AI services, products, and websites.',
    lastUpdated: 'March 14, 2026',
    sections: [
      {
        heading: '1. Agreement and scope',
        paragraphs: [
          'By using V-Flow AI, you agree to these Terms. If you do not agree, do not use the service.',
          'These Terms apply to the V-Flow AI website, app, APIs, and related services provided under the V-Flow AI brand.',
        ],
      },
      {
        heading: '2. Eligibility',
        paragraphs: [
          'V-Flow AI is intended for users aged 13 and above.',
          'If you are under 18, you confirm that a parent or legal guardian has reviewed and consented to your use of the service.',
        ],
      },
      {
        heading: '3. Accounts and security',
        paragraphs: [
          'You are responsible for account credentials, device security, and activities under your account.',
          'You must provide accurate registration information and keep it reasonably up to date.',
        ],
      },
      {
        heading: '4. Acceptable use',
        paragraphs: [
          'You may not use V-Flow AI for unlawful, infringing, deceptive, abusive, or harmful activity.',
          "You may not attempt to bypass limits, extract other users' data, reverse engineer protected systems, or disrupt platform availability.",
        ],
      },
      {
        heading: '5. AI and service outputs',
        paragraphs: [
          'V-Flow AI uses a mix of in-house and third-party AI technologies. Provider stack, models, and implementation details may change at any time to improve quality, reliability, or compliance.',
          'Outputs are probabilistic and may contain errors. You are responsible for review, editorial decisions, and legal compliance before publishing or distributing generated content.',
        ],
      },
      {
        heading: '6. Intellectual property',
        paragraphs: [
          'V-Flow AI and related branding, software, and product design remain property of the platform operator and licensors.',
          'You must only upload or generate content you have the rights or permissions to use.',
        ],
      },
      {
        heading: '7. Suspension and termination',
        paragraphs: [
          'V-Flow AI may suspend or terminate access for Terms violations, abuse, legal requests, fraud risk, or platform security concerns.',
          'You may stop using the service at any time.',
        ],
      },
      {
        heading: '8. Disclaimer and liability limits',
        paragraphs: [
          "V-Flow AI is provided on an \"as available\" basis without warranties of uninterrupted operation or specific commercial outcomes.",
          'To the maximum extent allowed by law, V-Flow AI is not liable for indirect, consequential, special, or punitive damages.',
        ],
      },
      {
        heading: '9. AI-generated content and deepfake disclosure',
        paragraphs: [
          'You must clearly and conspicuously disclose to any end listener that audio content delivered through V-Flow AI is AI-generated synthetic speech when such audio could reasonably be mistaken for a real person\'s speech. This disclosure must be in a clear and distinguishable manner at the time of first exposure.',
          'You may not use V-Flow AI to generate audio that impersonates a candidate for public office within 60 days of an election (as required by California AB 730, Texas SB 1601, New York\'s deepfake election law, and similar state laws). Violation will result in immediate account termination and may be reported to law enforcement.',
          'You may not use V-Flow AI to generate non-consensual intimate audio or visual content depicting a real person without their express consent, as prohibited by California AB 602 (Civil Code § 1708.86) and similar laws. Violation will result in immediate account termination and may be reported to law enforcement.',
          'V-Flow AI generates AI content and does not qualify as a passive intermediary under Section 79 of the Information Technology Act, 2000 (India). The platform exercises control over content generation and is an information content provider for AI-generated outputs. Users are solely responsible for ensuring their use of generated content complies with all applicable laws, including but not limited to the IT Rules 2021 and state-specific deepfake regulations.',
        ],
      },
      {
        heading: '10. Grievance Officer (India IT Rules 2021)',
        paragraphs: [
          'In compliance with the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021, V-Flow AI has appointed a Grievance Officer to address user complaints and concerns regarding AI-generated content, platform usage, and data protection.',
          'Grievance Officer Name: Wasim Akram (Platform Compliance Officer)',
          'Email: support@v-flow-ai.com',
          'Response Time: Written acknowledgment within 24 hours; resolution within 15 days from receipt.',
          'To file a grievance, please email support@v-flow-ai.com with the subject line "Grievance — [brief description]" and include your account email, detailed description of the issue, and any supporting evidence.',
          'V-Flow AI generates AI content and may not qualify as a passive intermediary under Section 79 of the Information Technology Act, 2000 (India). The platform exercises control over content generation and is an information content provider for AI-generated outputs.',
        ],
      },
      {
        heading: '11. Governing framework and contact',
        paragraphs: [
          'These Terms are designed with India-first legal framing and global user protections in mind, including rights-style disclosures for international users.',
          'For legal notices or questions, contact support@v-flow-ai.com.',
        ],
      },
    ],
  },
  {
    id: 'privacy',
    path: '/legal/privacy',
    title: 'Privacy Policy',
    description:
      'How V-Flow AI collects, uses, stores, and protects personal data.',
    lastUpdated: 'March 14, 2026',
    sections: [
      {
        heading: '1. What we collect',
        paragraphs: [
          'We may collect account identifiers (such as email and user ID), authentication state, subscription and entitlement records, product usage metrics, support communications, and user-provided content required to operate features.',
          'Technical data may include IP-derived region, browser/device signals, request logs, and security diagnostics.',
        ],
      },
      {
        heading: '2. Why we process data',
        paragraphs: [
          'We process data to provide, secure, maintain, and improve V-Flow AI features.',
          'We also process data for abuse prevention, reliability monitoring, billing operations, and legal compliance.',
        ],
      },
      {
        heading: '3. AI processing and providers',
        paragraphs: [
          'Some processing may be handled by in-house systems and some by third-party service providers, including AI infrastructure providers.',
          'Provider details can change over time as part of product operations and reliability management.',
        ],
      },
      {
        heading: '4. Retention',
        paragraphs: [
          'We retain personal data only as long as needed for service delivery, legal obligations, dispute handling, and legitimate business or security purposes.',
          'Retention periods can vary by data category and legal requirement.',
        ],
      },
      {
        heading: '5. Data sharing',
        paragraphs: [
          'We do not sell personal data as a data broker.',
          'We may share data with trusted processors and infrastructure providers under contractual controls, or when required by law.',
        ],
      },
      {
        heading: '6. User rights',
        paragraphs: [
          'Depending on your region, you may request access, correction, deletion, portability, and restriction/objection rights where applicable.',
          'You can submit requests through support@v-flow-ai.com. We may need to verify identity before fulfilling requests.',
        ],
      },
      {
        heading: '7. Cross-border handling',
        paragraphs: [
          'V-Flow AI may process data in multiple jurisdictions through secure infrastructure and approved providers.',
          'Where required, we use contractual and operational safeguards for lawful cross-border processing.',
        ],
      },
      {
        heading: '8. Security',
        paragraphs: [
          'We use reasonable technical and organizational safeguards, including access controls, monitoring, and encryption in transit where applicable.',
          'No internet service can guarantee absolute security.',
        ],
      },
      {
        heading: '9. Children and minors',
        paragraphs: [
          'V-Flow AI is not intended for children under 13.',
          'For users under 18, guardian consent is required.',
        ],
      },
      {
        heading: '10. Contact',
        paragraphs: [
          'For privacy requests: support@v-flow-ai.com',
        ],
      },
    ],
  },
  {
    id: 'acceptable-use',
    path: '/legal/acceptable-use',
    title: 'Acceptable Use Policy',
    description:
      'Rules for safe, lawful, and responsible use of V-Flow AI.',
    lastUpdated: 'March 14, 2026',
    sections: [
      {
        heading: '1. Prohibited content and behavior',
        paragraphs: [
          'Do not use V-Flow AI for unlawful conduct, harassment, hate speech, explicit non-consensual content, fraud, impersonation, or deceptive manipulation.',
          'Do not upload or generate content that infringes intellectual property or violates privacy/personality rights.',
          'Creating or distributing AI-generated audio that impersonates a political candidate within 60 days of an election is strictly prohibited.',
        ],
      },
      {
        heading: '2. Platform abuse',
        paragraphs: [
          'Do not attempt unauthorized access, scraping of restricted data, credential attacks, reverse engineering of protected systems, or denial-of-service behavior.',
          'Do not bypass quotas, controls, or account limitations.',
        ],
      },
      {
        heading: '3. High-risk use restrictions',
        paragraphs: [
          'V-Flow AI is not intended as a sole decision system for legal, medical, emergency, or life-critical outcomes.',
          'You must include appropriate human review and safeguards for any high-impact workflow.',
        ],
      },
      {
        heading: '4. Enforcement',
        paragraphs: [
          'Violations may result in content removal, temporary suspension, permanent termination, or legal escalation.',
          'V-Flow AI may investigate suspected abuse and cooperate with lawful requests from competent authorities.',
        ],
      },
    ],
  },
  {
    id: 'cookies',
    path: '/legal/cookies',
    title: 'Cookie Policy',
    description:
      'How cookies and similar technologies are used on V-Flow AI properties.',
    lastUpdated: 'March 14, 2026',
    sections: [
      {
        heading: '1. Categories of cookies',
        paragraphs: [
          'Essential cookies: required for authentication, security, and core session continuity.',
          'Functional cookies: remember preferences such as UI state and selected options.',
          'Performance/analytics cookies: help understand reliability and product usage trends.',
        ],
      },
      {
        heading: '2. Why we use cookies',
        paragraphs: [
          'Cookies help us provide secure sign-in, maintain session state, improve performance, and reduce repeated friction for users.',
          'Some storage is also used for local client settings and product continuity features.',
        ],
      },
      {
        heading: '3. Controls',
        paragraphs: [
          'You can manage cookies in browser settings, but disabling essential cookies may break core app functionality.',
          'Where consent controls are required by local law, we will apply those controls for affected regions.',
        ],
      },
      {
        heading: '4. Contact',
        paragraphs: [
          'For cookie and tracking questions, contact support@v-flow-ai.com.',
        ],
      },
    ],
  },
  {
    id: 'billing-refunds',
    path: '/legal/billing-refunds',
    title: 'Billing and Refund Policy',
    description:
      'How billing, renewals, and refunds work for V-Flow AI plans — credit-first approach.',
    lastUpdated: 'June 25, 2026',
    sections: [
      {
        heading: '1. Current product state',
        paragraphs: [
          'V-Flow AI supports free access tiers, paid subscriptions, and token packs in the product.',
          'Pricing, credits, renewals, and refund terms are shown in the app and may be updated over time with notice.',
        ],
      },
      {
        heading: '2. Pricing and taxes',
        paragraphs: [
          'Any paid pricing, billing cadence, and taxes/fees will be shown at checkout before charge authorization.',
          'You are responsible for ensuring your payment details remain valid and accurate.',
        ],
      },
      {
        heading: '3. Renewals and cancellation',
        paragraphs: [
          'If subscriptions are enabled, recurring plans renew automatically unless canceled before the next billing cycle.',
          'Cancellation stops future renewals but does not retroactively reverse prior usage.',
        ],
      },
      {
        heading: '4. Refund policy — credit-first approach',
        paragraphs: [
          'V-Flow AI delivers digital services (AI-generated audio, voice clones) that are non-reversible once rendered. As such, completed billing periods, consumed usage credits, and delivered digital content are non-refundable in cash.',
          'VF CREDITS ARE THE PRIMARY RESOLUTION METHOD. Where a valid billing error, duplicate charge, or technical issue on our side is confirmed, V-Flow AI will issue a VF credit adjustment to your account rather than a cash refund. Credits are non-transferable and may not be exchanged, sold, or transferred to another account. They never expire and may be applied to any future generation across any engine.',
          'Cash refunds (via Razorpay bank transfer) are used ONLY when legally mandated — such as the EU 14-day right of withdrawal under the Consumer Rights Directive 2011/83/EU. The EU 14-day withdrawal right is honored on a case-by-case basis; digital services that have been fully consumed or rendered are non-reversible and thus excluded from the right of withdrawal under Article 16 of the Directive. If you believe you qualify, contact support@v-flow-ai.com within 14 days of purchase.',
          'Changed mind, dissatisfaction with AI output quality, or no longer needing the service does not qualify for a cash refund, as digital services are consumed at the moment of generation.',
        ],
      },
      {
        heading: '5. Refund decision flow',
        paragraphs: [
          'When you submit a refund request, the following decision process applies:',
          '• Billing error or duplicate charge → VF credit adjustment (no cash). If the total transaction value is ₹500 or less, adjustment is issued as VF credits only — no cash refund will be processed for amounts below this threshold.',
          '• Technical issue on our side → Fix the issue + VF credit compensation.',
          '• Changed mind or dissatisfied with output → Policy decline; goodwill VF credits may be offered on a case-by-case basis.',
          '• EU 14-day withdrawal right → Cash refund via Razorpay (bank transfer) if exercised within 14 days of purchase; reviewed and honored on a case-by-case basis. Fully consumed digital services are excluded.',
          '• Chargeback or dispute abuse → Immediate account suspension pending review. Abuse of the dispute process will result in permanent account termination and may be reported to relevant authorities.',
          'All refund decisions are logged in our wallet transaction ledger for audit trail and compliance.',
        ],
      },
      {
        heading: '6. What is non-refundable',
        paragraphs: [
          '• AI-generated audio that has been rendered (digital service — irreversible).',
          '• Completed billing periods and subscription months that have elapsed.',
          '• Consumed VF or VC credits that have been used for generation.',
          '• Delivered voice clone outputs, regardless of satisfaction with quality.',
        ],
      },
      {
        heading: '7. Chargebacks and disputes — permanent termination',
        paragraphs: [
          'If you initiate a chargeback or payment dispute through your bank, V-Flow AI will immediately suspend your account pending resolution. Suspended accounts cannot access the studio, initiate new generations, or download existing content.',
          'Abuse of the dispute process — including filing a chargeback after fully consuming purchased credits, filing fraudulent disputes, or using chargebacks as a means to avoid legitimate payment obligations — will result in permanent account termination without exception and may be reported to relevant authorities and credit agencies.',
          'If you believe a chargeback was filed in error, contact support@v-flow-ai.com with your payment details for immediate resolution before the dispute escalates.',
        ],
      },
      {
        heading: '8. Support and SLA',
        paragraphs: [
          'For billing help, refund requests, and dispute intake: support@v-flow-ai.com.',
          'Include your registered email address and payment ID (pay_XXXX) for faster processing.',
          'Our support team commits to a 48-hour response SLA for all billing and refund inquiries received via email. Complex cases requiring additional investigation will be acknowledged within 48 hours with an estimated resolution timeline.',
        ],
      },
    ],
  },
  {
    id: 'ai-disclosure',
    path: '/legal/ai-disclosure',
    title: 'AI Disclosure',
    description:
      'Transparency information about AI-generated content on V-Flow AI, as required by the EU AI Act and applicable regulations.',
    lastUpdated: 'June 24, 2026',
    sections: [
      {
        heading: '1. AI-generated content notice',
        paragraphs: [
          'V-Flow AI uses artificial intelligence to generate synthetic speech audio. All audio output produced by this platform is AI-generated and does not represent the voice of a real person unless explicit voice cloning consent has been obtained from the voice owner.',
          'In accordance with the EU AI Act (Regulation 2024/1689), Article 50 — Transparency obligations for certain AI systems, all AI-generated audio content is clearly marked and disclosed.',
        ],
      },
      {
        heading: '2. What AI generates',
        paragraphs: [
          'Text-to-speech: Written scripts are converted to spoken audio by AI voice models (Google Vertex AI, OpenVoice, Seed VC).',
          'Voice cloning: With explicit owner consent, a reference audio sample is used to create a synthetic voice profile. The cloned voice is AI-generated — not a recording of the original speaker.',
          'Multi-speaker scenes: Multiple AI voices are combined and stitched to produce a dialogue or narration with different speakers.',
        ],
      },
      {
        heading: '3. EU AI Act compliance',
        paragraphs: [
          'V-Flow AI classifies its AI systems under the EU AI Act as follows: voice generation and voice cloning are general-purpose AI systems used for content generation — not classified as high-risk under Annex III.',
          'Transparency obligations under Article 50 are met through: (a) the AI disclosure banner on all public-facing pages, (b) the "AI-Generated" label on all audio output, (c) this AI Disclosure policy document, and (d) deepfake disclosure in voice clone consent flow.',
          'For users in the EU, AI-generated content that could reasonably be mistaken for a real person\'s speech must be disclosed. V-Flow AI proactively discloses this for all users globally.',
        ],
      },
      {
        heading: '4. Intermediary status',
        paragraphs: [
          'V-Flow AI generates AI content and may not qualify as a passive intermediary under Section 79 of the Information Technology Act, 2000 (India) or Section 230 of the Communications Decency Act (US). The platform exercises control over content generation and is an information content provider for AI-generated outputs.',
          'For users in India, V-Flow AI complies with the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021. Grievance related to AI-generated content can be sent to support@v-flow-ai.com with a 24-hour acknowledgment and 15-day resolution commitment.',
        ],
      },
      {
        heading: '5. Deepfake and synthetic media policy',
        paragraphs: [
          'Voice cloning on V-Flow AI produces synthetic media. Use of cloned or generated voices for impersonation, fraud, defamation, political manipulation, non-consensual likeness, or any deceptive purpose is strictly prohibited.',
          'Users who clone voices must confirm: (a) they are 18 years of age or older, (b) they own the voice or have explicit written permission from the voice owner, and (c) they will not use the output for prohibited purposes.',
          'V-Flow AI reserves the right to suspend or terminate accounts that violate this policy and to cooperate with law enforcement.',
        ],
      },
      {
        heading: '6. Contact',
        paragraphs: [
          'For questions about AI disclosure, synthetic media, or compliance: support@v-flow-ai.com.',
        ],
      },
    ],
  },
  {
    id: 'copyright',
    path: '/legal/copyright',
    title: 'Copyright and IP Notice',
    description:
      'Copyright ownership expectations, reporting flow, and takedown process.',
    lastUpdated: 'March 14, 2026',
    sections: [
      {
        heading: '1. Ownership',
        paragraphs: [
          'You retain rights to content you lawfully own and submit, subject to rights needed for service operation.',
          'V-Flow AI branding, software, and platform materials remain protected intellectual property of the platform operator and licensors.',
        ],
      },
      {
        heading: '2. User responsibility',
        paragraphs: [
          'You must only upload, synthesize, or distribute content where you have rights, licenses, or legal permission.',
          'You are responsible for obtaining required permissions for voice likeness, scripts, media assets, and distribution.',
        ],
      },
      {
        heading: '3. Takedown requests',
        paragraphs: [
          'If you believe your copyright or related rights are being infringed, send a notice to support@v-flow-ai.com with sufficient identifying details, ownership basis, and requested action.',
          'Good-faith misuse or fraudulent notices may lead to enforcement action under applicable law.',
        ],
      },
      {
        heading: '4. Repeat infringement policy',
        paragraphs: [
          'V-Flow AI may remove content and suspend or terminate repeat infringers.',
          'We may preserve relevant evidence and cooperate with lawful legal requests.',
        ],
      },
    ],
  },
];

const normalizePath = (pathname: string): string => {
  const raw = String(pathname || '/').trim().toLowerCase();
  if (!raw) return '/';
  const sanitized = raw.startsWith('/') ? raw : `/${raw}`;
  if (sanitized !== '/' && sanitized.endsWith('/')) {
    return sanitized.slice(0, -1);
  }
  return sanitized;
};

export const resolveLegalDocument = (pathname: string): LegalDocument | null => {
  const safePath = normalizePath(pathname);
  return LEGAL_DOCUMENTS.find((document) => document.path === safePath) || null;
};

export const isLegalPath = (pathname: string): boolean => {
  const safePath = normalizePath(pathname);
  return safePath === '/legal' || safePath.startsWith('/legal/');
};

export const getLegalDocuments = (): LegalDocument[] => LEGAL_DOCUMENTS.slice();

