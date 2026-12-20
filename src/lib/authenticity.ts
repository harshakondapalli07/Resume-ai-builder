export interface AuthenticityCheckResult {
  isClean: boolean;
  newNumbers: string[];
  newTools: string[];
  warnings: string[];
}

const KNOWN_SKILLS_AND_TOOLS = [
  'sql',
  'postgresql',
  'mysql',
  'sqlite',
  'nosql',
  'mongodb',
  'python',
  'r',
  'pandas',
  'numpy',
  'scikit-learn',
  'tensorflow',
  'pytorch',
  'keras',
  'power bi',
  'tableau',
  'looker',
  'excel',
  'vlookup',
  'dax',
  'etl',
  'airflow',
  'dbt',
  'spark',
  'hadoop',
  'snowflake',
  'bigquery',
  'redshift',
  'aws',
  'azure',
  'gcp',
  'docker',
  'kubernetes',
  'terraform',
  'git',
  'github',
  'ci/cd',
  'javascript',
  'typescript',
  'react',
  'next.js',
  'node.js',
  'express',
  'html',
  'css',
  'tailwind',
  'java',
  'c++',
  'c#',
  'go',
  'rust',
  'graphql',
  'rest api',
  'fastapi',
  'django',
  'flask',
  'jira',
  'figma',
  'salesforce',
  'hubspot',
  'google analytics',
  'a/b testing',
  'machine learning',
  'deep learning',
  'nlp',
  'llm',
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractNumericTokens(text: string): string[] {
  const matches = text.match(/(?:[$€£]\s?\d[\d,.]*[kKmMbB]?|\b\d[\d,.]*\s?(?:%|\+|x|X|k|K|m|M|b|B)?\b)/g);
  if (!matches) return [];
  return Array.from(new Set(matches.map((m) => m.replace(/\s+/g, '').toLowerCase())));
}

function extractKnownTools(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const tool of KNOWN_SKILLS_AND_TOOLS) {
    const pattern = new RegExp(`(?<![a-z0-9])${escapeRegExp(tool)}(?![a-z0-9])`, 'i');
    if (pattern.test(lower)) {
      found.push(tool);
    }
  }
  return Array.from(new Set(found));
}

function displayToolName(lowerTool: string): string {
  const upperMap: Record<string, string> = {
    sql: 'SQL',
    nosql: 'NoSQL',
    mysql: 'MySQL',
    sqlite: 'SQLite',
    postgresql: 'PostgreSQL',
    mongodb: 'MongoDB',
    'power bi': 'Power BI',
    dax: 'DAX',
    etl: 'ETL',
    aws: 'AWS',
    gcp: 'GCP',
    'ci/cd': 'CI/CD',
    html: 'HTML',
    css: 'CSS',
    'rest api': 'REST API',
    'a/b testing': 'A/B Testing',
    nlp: 'NLP',
    llm: 'LLM',
    r: 'R',
  };
  return (
    upperMap[lowerTool] ??
    lowerTool
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
  );
}

/**
 * Deterministic fact-check comparing a rewritten resume bullet against
 * the original sentence and verified candidate context.
 * Flags any newly introduced numbers/metrics or technical tools not supported by the source.
 */
export function checkAuthenticity(
  originalBullet: string,
  rewrittenBullet: string,
  verifiedContext = ''
): AuthenticityCheckResult {
  const sourceText = `${originalBullet}\n${verifiedContext}`;
  const sourceNumbers = new Set(extractNumericTokens(sourceText));
  const rewrittenNumbers = extractNumericTokens(rewrittenBullet);
  const newNumbers = rewrittenNumbers.filter((n) => !sourceNumbers.has(n));

  const sourceTools = new Set(extractKnownTools(sourceText));
  const rewrittenTools = extractKnownTools(rewrittenBullet);
  const newTools = rewrittenTools
    .filter((t) => !sourceTools.has(t))
    .map(displayToolName);

  const warnings: string[] = [];
  if (newNumbers.length > 0) {
    warnings.push(
      `Contains metric(s) or number(s) not found in your original bullet or resume: ${newNumbers.join(
        ', '
      )}. Verify before accepting.`
    );
  }
  if (newTools.length > 0) {
    warnings.push(
      `Mentions tool(s)/skill(s) not found in your original bullet or verified skills: ${newTools.join(
        ', '
      )}. Confirm you actually used them.`
    );
  }

  return {
    isClean: warnings.length === 0,
    newNumbers,
    newTools,
    warnings,
  };
}
