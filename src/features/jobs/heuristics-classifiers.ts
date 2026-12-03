import { listedSkills } from "./resume-match";

export type JobRole = "frontend" | "backend" | "fullstack" | "other";
export type TechnologyCategory =
  "language" | "framework" | "database" | "cloud" | "tool" | "platform";
export type JobTechnology = { key: string; label: string; category: TechnologyCategory };

const fullstack = /\bfull[\s-]*stack\b/i;
const frontend =
  /\bfront[\s-]*end\b|\bclient[\s-]*side\b|\b(?:web\s+)?ui\s+(?:engineer|developer)\b/i;
const backend = /\bback[\s-]*end\b|\bserver[\s-]*side\b|\bapi\s+(?:engineer|developer)\b/i;
const both = /\b(?:front[\s-]*(?:and|y|&|\/)\s*back|back[\s-]*(?:and|y|&|\/)\s*front)[\s-]*end\b/i;
const dutyStart =
  /^(?:(?:you (?:will be responsible for|will|would)|you['’]ll|we (?:will|would)|responsible for)\s+)?(?:build(?:ing|s)?|develop(?:ing|s)?|design(?:ing|s)?|implement(?:ing|s)?|own(?:ing|s)?|maintain(?:ing|s)?|ship(?:ping|s)?|creat(?:e|ing|es)|architect(?:ing|s)?|deliver(?:ing|s)?|writ(?:e|ing|es)|improv(?:e|ing|es)|scal(?:e|ing|es)|operat(?:e|ing|es)|desarrollar|construir|diseñar|implementar|mantener|crear)\b/i;
const frontWork =
  /\bfront[\s-]*end\b|\bclient[\s-]*side\b|\b(?:web|browser|user)\s+(?:interfaces?|uis?)\b|\b(?:ui|react|vue|angular|svelte)\s+(?:components?|interfaces?)\b|\binterfaces? (?:de usuario|web)\b/i;
const backWork =
  /\bback[\s-]*end\b|\bserver[\s-]*side\b|\b(?:web\s+servers?|microservic(?:es?|ios?))\b/i;
const apiOwnership =
  /\b(?:build(?:ing|s)?|develop(?:ing|s)?|design(?:ing|s)?|implement(?:ing|s)?|own(?:ing|s)?|maintain(?:ing|s)?|creat(?:e|ing|es)|architect(?:ing|s)?|desarrollar|construir|diseñar|implementar|mantener|crear)\s+(?:(?:a|an|the|robust|secure|scalable|stable|new|existing|rest(?:ful)?|graphql|grpc|internal|external|public|reliable|versioned)\s+){0,4}apis?\b/i;
const coordination =
  /\b(?:collaborat\w*|partner\w*|work(?:ing)? with|consum\w*|integrat\w* with|coordinate\w*)\b/i;

export function classifyJobRole(title: string, duties: readonly string[] = []): JobRole {
  const normalizedTitle = title.replace(/[‐‑‒–—−]/g, "-");
  const titleFront = frontend.test(normalizedTitle);
  const titleBack = backend.test(normalizedTitle);
  if (fullstack.test(normalizedTitle) || both.test(normalizedTitle) || (titleFront && titleBack))
    return "fullstack";
  if (titleFront) return "frontend";
  if (titleBack) return "backend";

  let front = false;
  let back = false;
  for (const duty of duties) {
    for (const raw of duty.replace(/[‐‑‒–—−]/g, "-").split(/[\n;]+|[.!?](?:\s+|$)/)) {
      const clause = raw.trim().replace(/^(?:[-*•]\s*|\d+[.)]\s*)/, "");
      if (!dutyStart.test(clause)) continue;
      // Collaborating with (or consuming the work of) a team is not ownership of that side.
      const owned = clause.split(coordination, 1)[0]!;
      if (both.test(owned)) return "fullstack";
      front ||= frontWork.test(owned);
      back ||= backWork.test(owned) || apiOwnership.test(owned);
    }
  }
  return front && back ? "fullstack" : front ? "frontend" : back ? "backend" : "other";
}

const categories: Record<TechnologyCategory, readonly string[]> = {
  language: [
    "TypeScript",
    "JavaScript",
    "Java",
    "Clojure",
    "C",
    "C++",
    "C#",
    "Python",
    "Rust",
    "Go",
    "PHP",
    "Ruby",
    "Kotlin",
    "Scala",
    "Swift",
    "Perl",
    "Elixir",
    "Dart",
    "Haskell",
    "Lua",
    "HTML",
    "CSS",
    "SQL",
    "Bash",
    "Objective-C",
    "R",
    "PowerShell",
    "Groovy",
    "Julia",
  ],
  framework: [
    ".NET",
    "React Native",
    "React",
    "Next.js",
    "Vue.js",
    "Nuxt",
    "Angular",
    "Svelte",
    "Redux",
    "Tailwind CSS",
    "Express",
    "NestJS",
    "Spring",
    "Prisma",
    "Django",
    "Flask",
    "FastAPI",
    "Laravel",
    "Rails",
    "Flutter",
    "WPF",
    "Blazor",
    "PyTorch",
    "TensorFlow",
    "Pandas",
    "NumPy",
    "LangChain",
    "LangGraph",
    "TypeORM",
    "Jotai",
    "TanStack Query",
    "D3.js",
  ],
  database: [
    "PostgreSQL",
    "SQL Server",
    "MySQL",
    "MongoDB",
    "Redis",
    "DynamoDB",
    "Snowflake",
    "Elasticsearch",
    "BigQuery",
    "ClickHouse",
    "Couchbase",
    "Aurora",
    "pgvector",
    "SQLite",
    "MariaDB",
    "Oracle Database",
    "Cassandra",
  ],
  cloud: [
    "AWS",
    "EC2",
    "EKS",
    "Lambda",
    "SQS",
    "SNS",
    "S3",
    "Kinesis",
    "CloudFormation",
    "GCP",
    "Azure",
    "CloudWatch",
    "Fargate",
    "Vercel",
    "Supabase",
    "Cloudflare",
    "Google Kubernetes Engine",
    "Google Cloud Run",
    "Azure Functions",
  ],
  tool: [
    "Docker",
    "Kubernetes",
    "Terraform",
    "Ansible",
    "Helm",
    "GitHub Actions",
    "Jenkins",
    "Argo",
    "OpenTelemetry",
    "New Relic",
    "Coralogix",
    "Logz.io",
    "Datadog",
    "Grafana",
    "Prometheus",
    "Playwright",
    "Cypress",
    "Jest",
    "Git",
    "Figma",
    "CDK",
    "Storybook",
    "Pulumi",
    "FFmpeg",
    "Emscripten",
    "dbt",
    "Looker",
    "Power BI",
    "Tableau",
    "Vite",
    "Webpack",
    "Vitest",
    "Mocha",
  ],
  platform: [
    "Node.js",
    "Bun",
    "Deno",
    "GraphQL",
    "REST APIs",
    "gRPC",
    "WebSockets",
    "Apache Kafka",
    "Spark",
    "Airflow",
    "RabbitMQ",
    "Salesforce",
    "Linux",
    "WebAssembly",
    "Capacitor",
    "Temporal",
    "Hasura",
    "WebGPU",
    "iOS",
    "Android",
    "RubyMotion",
    "Unity",
    "Unreal Engine",
    "Apache Beam",
    "Flink",
    "Hugging Face",
    "OIDC",
    "OAuth",
    "WebGL",
  ],
};

const technologies = new Map<string, JobTechnology>();
for (const [category, labels] of Object.entries(categories) as [
  TechnologyCategory,
  readonly string[],
][]) {
  for (const label of labels)
    technologies.set(label, { key: label.toLowerCase(), label, category });
}

const extraAliases: readonly [string, RegExp][] = [
  ["SQLite", /\bsqlite3?\b/i],
  ["MariaDB", /\bmaria\s*db\b/i],
  ["Oracle Database", /\boracle\s+(?:database|db)\b/i],
  ["Cassandra", /\b(?:apache\s+)?cassandra\b/i],
  ["Cloudflare", /\bcloudflare\b/i],
  ["Google Kubernetes Engine", /\b(?:google kubernetes engine|gke)\b/i],
  ["Google Cloud Run", /\b(?:google\s+)?cloud run\b/i],
  ["Azure Functions", /\bazure functions\b/i],
  ["PowerShell", /\bpower\s*shell\b/i],
  ["Groovy", /\b(?:apache\s+)?groovy\b/i],
  ["Julia", /\b(?:julia language|julia\.jl)\b/i],
  ["C", /^(?:c|ansi c|iso c|c language)$/i],
  ["R", /^(?:r|r language|r programming)$/i],
  ["Go", /^(?:go|go language|go programming|golang)$/i],
  ["Julia", /^julia$/i],
];

// Exclude unqualified common words from prose without losing structured stack entries.
const contextualNames: Readonly<Record<string, RegExp>> = {
  Go: /\bgolang\b|\bgo (?:language|programming)\b|\b(?:using|with|in) Go\b/,
  "Node.js": /\b(?:node\.?js|node\s+js)\b/i,
  Express: /\bexpress(?:\.js|js)\b|\b(?:experience (?:with|in)|using|with) Express\b/,
  Spring: /\bspring\s+boot\b|\b(?:java|using|with) Spring\b/i,
  Rust: /\b(?:Rust|rust\s+language|rust\s+programming)\b/,
  Spark: /\bapache\s+spark\b|\b(?:using|with) Spark\b/i,
  Lambda: /\baws\s+lambda\b|\b(?:using|with) Lambda\b/i,
  Aurora: /\b(?:amazon|aws)\s+aurora\b|\bauroradb\b/i,
  Unity: /\bunity\s+(?:engine|3d)\b|\b(?:using|with) Unity\b/i,
  Bun: /\b(?:using|with) Bun\b|\bbun\.sh\b/,
};

export function extractJobTechnologies(values: readonly string[]): JobTechnology[] {
  const matched = new Set<string>();
  for (const raw of values) {
    const value = raw.trim().replace(/\b(node|next|vue|react|nest)\s+js\b/gi, "$1.js");
    for (const skill of listedSkills(value)) {
      const contextual = contextualNames[skill];
      if (!contextual || contextual.test(value)) matched.add(skill);
    }
    for (const rawPart of value.split(/[,;\n|/]+/)) {
      const part = rawPart.trim().replace(/^(?:[-*•]\s*)/, "");
      // A single recognized stack label can safely disambiguate a name such as Node or Spring.
      const atom = listedSkills(part);
      if (atom.length === 1 && /^[A-Za-z0-9.+#-]+$/.test(part)) {
        const skill = atom[0]!;
        if (
          !contextualNames[skill] ||
          /^(?:node|express|spring|rust|spark|lambda|aurora|unity|bun)$/i.test(part) ||
          contextualNames[skill].test(part)
        )
          matched.add(skill);
      }
      for (const [label, pattern] of extraAliases) {
        if (pattern.test(part)) matched.add(label);
      }
    }
  }
  return [...matched]
    .flatMap((label) => technologies.get(label) ?? [])
    .sort((a, b) => a.label.localeCompare(b.label));
}
