import type {
  AnalysisResult,
  AppState,
  ChatMessage,
  MiniProject,
  ReadinessHistoryEntry,
  RoadmapCourse,
  TargetRole,
  TimelineEntry,
} from '../types';

export const ALEX_AVATAR_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrCuX9T0_XTY2e4HVFd9E8mQ5sSBT1q0O3ri2ELZ0JC_Bu7DTcBSPti75uWnUtG2VDNmz2cn7R4vXMfbGmH_0wyrEdtxFrNbyoq3FlpBGSpAMTEk5EYGFwonB3aqT0rWMw5AnEtVM3dBTs4loknTMV_8zH0rfZxSQz7OwfitKyH6_ABaWWCTK73cCegU6nkpda_ZCyEKlYe_4bX2mL3f_Fuwov-CQQW0crO2Eg6cM1fWYFULhOg';

export const TARGET_ROLES: TargetRole[] = [
  'Data Analyst',
  'Python Developer',
  'Frontend Developer',
  'Software Engineer',
  'AI/ML Engineer',
];

export const SAMPLE_JDS: Record<TargetRole, string> = {
  'Data Analyst':
    'We are seeking a Junior Data Analyst to clean datasets, write SQL queries and aggregations, build Power BI dashboards, and communicate KPI insights using Python and Excel.',
  'Python Developer':
    'Looking for a Junior Python Developer with hands-on experience building REST APIs (FastAPI or Flask), writing clean unit-tested Python scripts, working with SQL databases, and using Git.',
  'Frontend Developer':
    'Hiring a Frontend Developer skilled in React, TypeScript, responsive Tailwind CSS layouts, accessible UI patterns, and consuming REST APIs with clean state management.',
  'Software Engineer':
    'Seeking an Entry-Level Software Engineer comfortable with data structures, Python or JavaScript, relational databases (SQL), automated testing, and collaborative Git workflows.',
  'AI/ML Engineer':
    'Looking for a Junior AI/ML Engineer experienced in Python, pandas/NumPy data pipelines, scikit-learn fundamentals, model evaluation metrics, and deploying inference APIs.',
};

export const DEFAULT_RESUME_TEXT = `Alex Rivera — B.S. Information Systems (2026)
Email: alex.rivera@university.edu
Skills: Python, Microsoft Excel, Data Analysis, Statistics, Basic SQL
Experience: Academic Data Project — Worked with Excel for college project to clean 5,000 survey rows and compute summary metrics. Built Python scripts to clean 5,000+ survey rows using pandas. Presented monthly trend charts in Excel for capstone and summarized findings for a 12-person research seminar.
Education: B.S. in Information Systems — State University (2026) • Dean's List (3 semesters)`;

export const DEFAULT_ANALYSIS: AnalysisResult = {
  currentScore: 64,
  projectedScore: 92,
  breakdown: {
    coreSkills: {
      score: 78,
      note: 'Strong Python and Excel foundation; missing Power BI and Advanced SQL.',
    },
    experienceRelevance: {
      score: 65,
      note: 'Academic reporting aligns well, though business KPI context is limited.',
    },
    projectsProof: {
      score: 52,
      note: 'SQL is listed as a skill but lacks a linked query or dashboard project.',
    },
    atsAlignment: {
      score: 70,
      note: 'Clean section headers and readable structure; add measurable outcomes.',
    },
  },
  counts: {
    matched: 8,
    transferable: 4,
    weak: 2,
    missing: 3,
  },
  skills: {
    matched: [
      {
        name: 'Python & Data Analysis',
        badge: 'Strong Evidence',
        evidence: '"Built Python scripts to clean 5,000+ survey rows using pandas."',
        note: 'Directly satisfies core data wrangling requirements.',
        importance: 'High — Core daily analytics requirement',
        recommendedImprovement: 'Keep prominent and link to a reproducible notebook.',
        actionLabel: 'Action: Keep prominent in Skills & Projects',
        actionRoute: 'none',
      },
      {
        name: 'Microsoft Excel',
        badge: 'Strong Evidence',
        evidence: '"Organized college dataset and computed summary pivot tables."',
        note: 'Matches spreadsheet modeling criteria.',
        importance: 'High — Essential for ad-hoc reporting',
        recommendedImprovement: 'Reframe bullet with clear calculation context.',
        actionLabel: 'Action: Reframe bullet with specific metrics',
        actionRoute: 'resume-builder',
      },
    ],
    transferable: [
      {
        name: 'Data Visualization',
        badge: 'From Excel Charts',
        evidence: '"Presented monthly trend charts in Excel for capstone."',
        note: 'Charting & KPI storytelling transfer directly to BI tools.',
        importance: 'High — Translates insights for stakeholders',
        recommendedImprovement: 'Rebuild trend views in Power BI to prove BI readiness.',
        actionLabel: 'Action: Apply to Power BI Dashboards →',
        actionRoute: 'roadmap',
      },
      {
        name: 'Stakeholder Reporting',
        badge: 'From Lab Briefs',
        evidence: '"Summarized findings for 12-person research seminar."',
        note: 'Translating technical numbers into plain summaries fits analyst roles.',
        importance: 'Medium — Differentiates junior analysts',
        recommendedImprovement: 'Highlight executive summary framing in Experience.',
        actionLabel: 'Action: Highlight executive summary framing',
        actionRoute: 'resume-builder',
      },
    ],
    weak: [
      {
        name: 'SQL Queries',
        badge: 'Mentioned Only',
        evidence: 'Listed "Basic SQL" under Skills with no project or work bullet.',
        note: 'Recruiters filter out unsubstantiated tool keywords.',
        importance: 'Critical — Screened in most Data Analyst interviews',
        recommendedImprovement: 'Complete and verify the SQL Sales Analysis Dashboard.',
        actionLabel: 'Action: Build SQL Sales Analysis Dashboard →',
        actionRoute: 'projects',
      },
      {
        name: 'Data Cleaning',
        badge: 'Low Detail',
        evidence: '"Cleaned survey data" lacks volume or method.',
        note: 'Specify null handling, deduplication, or validation steps.',
        importance: 'High — Foundational data integrity skill',
        recommendedImprovement: 'Describe exact cleaning steps used in your project.',
        actionLabel: 'Action: Refine in Resume Builder →',
        actionRoute: 'resume-builder',
      },
    ],
    missing: [
      {
        name: 'Power BI',
        badge: 'Not Found',
        evidence: 'Mentioned 3× in the Data Analyst job description for KPI reporting.',
        note: 'Required for executive dashboarding and recurring business reporting.',
        importance: 'High — Explicitly requested by the target JD',
        recommendedImprovement: 'Follow the Microsoft Learn Power BI path.',
        actionLabel: 'Action: Start Microsoft Learn Power BI Path →',
        actionRoute: 'roadmap',
      },
      {
        name: 'Advanced SQL (JOINs & Window Functions)',
        badge: 'Not Found',
        evidence: 'Essential for multi-table revenue and cohort analysis.',
        note: 'Frequently assessed in live technical interviews for junior analysts.',
        importance: 'High — Core querying capability',
        recommendedImprovement: 'Complete Step 01 SQL course and submit query evidence.',
        actionLabel: 'Action: Start Step 01 SQL Course →',
        actionRoute: 'roadmap',
      },
    ],
  },
  reframing: {
    original: 'Worked with Excel for college project.',
    improved:
      'Used Microsoft Excel to organize project data, perform calculations and present findings.',
  },
  fitSummary: {
    strongest: 'Python data cleaning and Excel quantitative modeling.',
    transferable: 'Academic trend charting transfers smoothly to BI dashboards.',
    gaps: 'Power BI and multi-table SQL aggregations lack project evidence.',
    nextSteps: 'Complete Step 01 SQL course and build the Sales Analysis Dashboard.',
  },
};

export const ROADMAP_COURSES: RoadmapCourse[] = [
  {
    id: 'sql-fundamentals',
    stepLabel: 'STEP 01 — SQL FUNDAMENTALS',
    title: 'SQL for Data Analysis',
    provider: 'IBM SkillsBuild',
    certificate: 'Verified Free Digital Credential (account required)',
    description:
      'Master SELECT queries, multi-table JOINs, GROUP BY aggregations, and filtering to extract business metrics from relational databases.',
    hours: 10,
    impactPct: 11,
    level: 'Beginner',
    relatedSkill: 'SQL Queries & Aggregations',
    isFreeLearning: true,
    tags: ['all', 'certificate', 'beginner'],
    courseUrl: 'https://skillsbuild.org/',
    highlights: [
      'Filtering and sorting with WHERE, ORDER BY, and DISTINCT',
      'Joining normalized retail tables with INNER and LEFT JOIN',
      'Computing regional and monthly KPIs using GROUP BY and HAVING',
      'Digital credential issued free by IBM SkillsBuild upon completion',
    ],
    miniProject: {
      label: 'ATTACHED MINI-PROJECT • 3–5 HOURS',
      title: 'Build a SQL Sales Analysis Dashboard',
      outcome: 'Outcome: Demonstrate SQL queries, aggregations, and revenue insights.',
    },
  },
  {
    id: 'power-bi',
    stepLabel: 'STEP 02 — BI & VISUALIZATION',
    title: 'Get Started Building with Power BI',
    provider: 'Microsoft Learn',
    certificate: 'Free Learning Badge (certification exams are paid)',
    description:
      'Connect data sources, model relationships, and design interactive executive KPI dashboards.',
    hours: 8,
    impactPct: 9,
    level: 'Beginner',
    relatedSkill: 'Power BI',
    isFreeLearning: true,
    tags: ['all', 'under10', 'beginner'],
    courseUrl: 'https://learn.microsoft.com/en-us/training/powerplatform/power-bi',
    highlights: [
      'Importing CSV and relational sources via Power Query',
      'Building clean star-schema relationships across tables',
      'Creating DAX measures for YoY growth and profit margin',
      'Publishing clean executive summary dashboards',
    ],
    miniProject: {
      label: 'ATTACHED MINI-PROJECT • 3 HOURS',
      title: 'Executive Retail KPI Dashboard',
      outcome: 'Outcome: Publish interactive regional sales & margin visualizations.',
    },
  },
  {
    id: 'python-analytics',
    stepLabel: 'STEP 03 — PYTHON ANALYTICS',
    title: 'Data Analysis with Python',
    provider: 'freeCodeCamp',
    certificate: 'Verified Free Certification after graded projects',
    description:
      'Deepen NumPy, Pandas, and Matplotlib proficiency with real-world exploratory data analysis notebooks.',
    hours: 12,
    impactPct: 5,
    level: 'Intermediate',
    relatedSkill: 'Python Analytics',
    isFreeLearning: true,
    tags: ['all', 'certificate', 'intermediate'],
    courseUrl: 'https://www.freecodecamp.org/learn/data-analysis-with-python/',
    highlights: [
      'Vectorized transformations with NumPy arrays',
      'Cleaning messy survey and transaction tables in Pandas',
      'Visualizing distributions and correlations in Matplotlib & Seaborn',
      'Five graded projects required for the free verified certificate',
    ],
    miniProject: {
      label: 'ATTACHED MINI-PROJECT • 4 HOURS',
      title: 'Customer Churn Exploratory Notebook',
      outcome: 'Outcome: Quantify retention drivers with clean reproducible code.',
    },
  },
  {
    id: 'cloud-nosql',
    stepLabel: 'STEP 04 — CLOUD & NOSQL DATA',
    title: 'MongoDB Aggregation & AWS Data Foundations',
    provider: 'MongoDB University',
    certificate: 'Free Proof of Completion (official cert exam paid)',
    description:
      'Understand document pipelines and cloud analytics storage used by modern product teams.',
    hours: 6,
    impactPct: 3,
    level: 'Intermediate',
    relatedSkill: 'Cloud Data Foundations',
    isFreeLearning: true,
    tags: ['all', 'under10', 'intermediate'],
    courseUrl: 'https://learn.mongodb.com/',
    highlights: [
      'Structuring aggregation pipelines ($match, $group, $project)',
      'Overview of S3 data lakes and cloud warehouse workflows',
      'Choosing relational vs. document models for analytics',
    ],
  },
];

export const DEFAULT_PROJECTS: MiniProject[] = [
  {
    id: 'sql-sales-dashboard',
    title: 'Build a SQL Sales Analysis Dashboard.',
    objective:
      'Analyze 12 months of retail transactions to surface top-performing product categories, regional revenue trends, and repeat customer cohorts.',
    difficulty: 'Beginner',
    duration: '3–5 Hours',
    skillTag: 'SQL QUERIES & AGGREGATION',
    requiredTools: ['SQLite / PostgreSQL', 'Sample Retail CSV', 'Charts or Power BI'],
    skillsDemonstrated: ['SQL Queries', 'Power BI', 'KPI Aggregation', 'Business Reporting'],
    architecture:
      'Raw Retail CSV -> Staging & Cleaning (null/type checks) -> Normalized SQL Tables (orders, order_items, customers) -> Analytical Aggregation Queries -> Summary Dashboard & README Insights',
    workflowSteps: [
      '1. Inspect CSV schema & nulls',
      '2. Load into SQLite/PostgreSQL',
      '3. Write JOIN & GROUP BY queries',
      '4. Summarize top 3 revenue drivers',
      '5. Publish README & charts',
    ],
    instructions: [
      'Download or create a sample retail dataset with orders, order_date, region, category, and revenue.',
      'Check for null customer IDs, duplicate order IDs, and negative quantities before querying.',
      'Write multi-table JOIN queries linking orders to products and customers.',
      'Compute monthly revenue, average order value, and top 5 categories with GROUP BY and HAVING.',
      'Document 3 concise business insights supported directly by your query output.',
    ],
    learningObjectives: [
      'Translate business questions into readable, accurate SQL queries.',
      'Validate aggregations with row-count and null sanity checks.',
      'Present findings clearly for non-technical stakeholders.',
    ],
    milestones: [
      { id: 'm1', text: '1. Understand the dataset (schema, nulls, date range)', completed: true },
      { id: 'm2', text: '2. Create SQL queries (SELECT, WHERE, JOIN)', completed: true },
      { id: 'm3', text: '3. Perform aggregations (GROUP BY, HAVING, CASE)', completed: false },
      { id: 'm4', text: '4. Analyze business insights (top 3 growth drivers)', completed: false },
      { id: 'm5', text: '5. Present final results (README + summary chart)', completed: false },
    ],
    acceptanceCriteria: [
      'Includes at least one multi-table JOIN or clean filtered SELECT query.',
      'Includes GROUP BY aggregation computing total revenue and order count by region or category.',
      'Documents at least 2 concrete business findings derived strictly from the query results.',
      'Submits reproducible SQL/code snippet or a public repository URL plus project description.',
    ],
    deliverables: [
      'SQL query script (.sql) or code snippet',
      'Brief executive summary report with top findings',
      'GitHub repository URL or dashboard screenshot reference',
    ],
    sampleSnippet:
      'SELECT region, SUM(revenue) AS total_sales, COUNT(DISTINCT order_id) AS orders FROM sales_data GROUP BY region ORDER BY total_sales DESC;',
    status: 'Not Submitted',
    submission: null,
    verification: null,
    addedToResume: false,
  },
];

export const DEFAULT_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: 'welcome-1',
    role: 'assistant',
    text: "Hi! I'm your SkillBridge AI Copilot. I can help you interpret your skill gaps, prioritize free learning steps, review your SQL mini-project evidence, and strengthen your resume without inventing experience.",
    timestamp: '10:04 AM',
    meta: 'Grounded in Your Saved Context',
    suggestions: [
      'Why am I missing SQL?',
      'Which mini-project should I build first?',
      'Why did my readiness score change?',
    ],
  },
];

export const DEFAULT_TIMELINE: TimelineEntry[] = [
  {
    id: 't1',
    title: 'Started SQL Sales Analysis Dashboard',
    subtitle: 'Completed 2 of 5 milestones (40%)',
    date: 'Today',
    isHighlight: true,
  },
  {
    id: 't2',
    title: 'Sample Data Analyst Baseline Loaded',
    subtitle: 'Baseline readiness: 64% (Projected: 92%)',
    date: 'Ready',
  },
];

export const DEFAULT_READINESS_HISTORY: ReadinessHistoryEntry[] = [
  {
    id: 'rh-baseline',
    score: 64,
    projectedScore: 92,
    delta: 0,
    reason: 'Initial baseline sample assessment against Data Analyst requirements.',
    source: 'Baseline',
    dateLabel: 'Initial',
  },
];

export const DEFAULT_ROADMAP_RATIONALE =
  'SQL is sequenced first because it appears in 90% of Data Analyst screens and closes your largest evidence gap (+11%). Power BI follows immediately to turn your existing Excel charting into a modern BI portfolio piece.';

export const SUGGESTED_COPILOT_QUESTIONS = [
  'Why am I missing SQL?',
  'Which skill should I learn first?',
  'Which project will help demonstrate my missing skills?',
  'How can I improve my resume?',
  'Why did my readiness score change?',
  'Which verified project should I add to my resume?',
];

export const INITIAL_STATE: AppState = {
  userName: 'Alex Rivera',
  userEmail: '',
  photoURL: '',
  experienceLevel: 'Student / Grad',
  targetRole: 'Data Analyst',
  onboardingComplete: false,
  resumeFileName: null,
  resumeFileMeta: '',
  resumeText: DEFAULT_RESUME_TEXT,
  savedResumes: [],
  activeResumeId: null,
  jobDescription: SAMPLE_JDS['Data Analyst'],
  analysis: DEFAULT_ANALYSIS,
  roadmapRationale: DEFAULT_ROADMAP_RATIONALE,
  roadmapCourses: ROADMAP_COURSES,
  completedCourseIds: [],
  projects: DEFAULT_PROJECTS,
  activeProjectId: DEFAULT_PROJECTS[0].id,
  verifiedSkills: [],
  resumeDraft: {
    name: 'Alex Rivera',
    email: '',
    summary:
      'Information Systems graduate skilled in Python, Microsoft Excel, and quantitative analysis, seeking a Junior Data Analyst role.',
    skillsLine:
      'Python (pandas), Microsoft Excel (Pivot Tables, Charts), Data Analysis, Statistics, Basic SQL',
    experienceTitle: 'Academic Data Research Project',
    primaryBullet: 'Worked with Excel for college project.',
    secondaryBullet:
      'Cleaned 5,000+ survey rows using Python pandas scripts to ensure consistent formatting.',
    experiences: [
      {
        id: 'exp-1',
        title: 'Academic Data Research Project',
        bullets: [
          'Worked with Excel for college project.',
          'Cleaned 5,000+ survey rows using Python pandas scripts to ensure consistent formatting.',
        ],
      },
    ],
    projects: [
      {
        id: 'proj-unverified-1',
        title: 'Survey Cleaning & KPI Trend Report',
        description:
          'Built summary pivot tables and visual trend charts for a 12-person research seminar.',
        technologies: ['Python', 'Microsoft Excel'],
        verified: false,
      },
    ],
    education: [
      {
        id: 'edu-1',
        text: "B.S. in Information Systems — State University (2026) • Dean's List (3 semesters)",
      },
    ],
    achievements: ["Dean's List (3 semesters)"],
    projectsAboveEducation: false,
  },
  resumeVersions: [],
  acceptedSuggestion: false,
  chatMessages: DEFAULT_CHAT_MESSAGES,
  readinessHistory: DEFAULT_READINESS_HISTORY,
  timeline: DEFAULT_TIMELINE,
  preferences: {
    authenticGuardrails: true,
    weeklyReminders: true,
  },
};
