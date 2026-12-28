/*
  Portfolio content. Edit this file to change what the portfolio shows.

  person      your details
  proof       the big numbers under the hero
  projects    every project. Fields:
    id        short unique name, used in the page link (#p=<id>)
    name, role, period
    start     "YYYY-MM", places the project on the timeline
    category  one of the keys in CATEGORIES
    highlight a number: projects with a highlight are shown as large showcases, in this order
    summary   one line
    problem   why the project exists
    built     what you built (list)
    stack     technologies; the Skills section filters by these names
    facts     [value, label] pairs
    images    screenshots in img/: [{ src: "img/x.jpg", caption: "..." }]
    cover     drawn artwork used when there is no screenshot:
              "thoth", "mom", "systix", "helpdesk", "mcp", "modern", "sentiment", "data"
    url       label shown in the screenshot frame

  To add a real screenshot: save it in the img folder, then add it to "images".
  Roles: Co-developer / Lead developer only where git history shows other people's commits.
*/

window.PORTFOLIO = {
  person: {
    name: "Piyawat Saelim",
    title: "AI Engineer & Full-Stack Developer",
    company: "Siam Yamato Steel, Digital Transformation & IT",
    intro: "I build AI agents and business apps for a steel manufacturer, mostly on my own: the code, the deployment, the database and the AWS or Azure infrastructure. With AI coding agents I ship fast: a helpdesk app live in 3 days, a legacy system migrated in 2.",
    email: "piyawat.saelim@hotmail.com",
    phone: "+66 99 357 4800",
    linkedin: "https://www.linkedin.com/in/piyawat-saelim-88a5a0305",
    location: "Hat Yai, Songkhla, Thailand",
    resumePdf: "resume.pdf"
  },

  proof: [
    ["3", "days", "IT Helpdesk, from first line of code to live on Azure"],
    ["2", "days", "per legacy migration: PHP to React, .NET 2 to .NET 10"],
    ["20+", "", "projects shipped in 2 years, most of them solo: code, deploy, database, infra"],
    ["500+", "", "commits, written with AI coding agents"]
  ],

  CATEGORIES: {
    ai: "AI & agents",
    twin: "Digital twins",
    apps: "Business apps",
    data: "Data & dashboards",
    modern: "Modernization",
    platform: "Platform & cloud"
  },

  projects: [
    {
      id: "thoth",
      highlight: 1,
      name: "Thoth AI platform",
      role: "Solo developer",
      period: "May 2026 to now",
      start: "2026-05",
      category: "ai",
      cover: "thoth",
      url: "thoth / assistant",
      summary: "The company AI assistant. Staff chat with documents, data and CCTV in one safe place.",
      problem: "Staff needed one safe place to use AI on company documents and data, without copying files into public chatbots.",
      built: [
        "React and TypeScript chat app with file upload, charts and dark/light themes",
        "Python back end on AWS Bedrock (Claude, Nova) with specialised agents: document comparison, terms-of-reference writing, data analysis, CCTV",
        "MCP client that connects the agents to company data tools",
        "Thoth Portal: one Active Directory sign-in for every Thoth app, with per-app access rules and an audit log"
      ],
      stack: ["React", "TypeScript", "Python", "FastAPI", "AWS Bedrock", "Claude", "MCP", "MUI"],
      facts: [["149", "commits"], ["5+", "AI agents"], ["1", "sign-in for all apps"]],
      images: [
        { src: "img/thoth-chat.jpg", caption: "Chat: the assistant analyses an uploaded file (sample data)" },
        { src: "img/thoth-home.jpg", caption: "Home: conversations, agents and daily quota" }
      ]
    },
    {
      id: "twin",
      highlight: 2,
      name: "Plant 2 digital twin",
      role: "Solo developer",
      period: "Nov 2026",
      start: "2026-11",
      category: "twin",
      url: "hp-plant-2 / overview",
      summary: "A live 3D model of the Huay Pong steel mill, from scrap yard to warehouse.",
      problem: "Management wanted to see the whole plant and its status on one screen.",
      built: [
        "3D plant built from the CAD layout: scrap yard, EAF, ladle furnace, caster, rolling mill, finishing, warehouses",
        "Material flows through the plant in real time; steel colour shows its temperature",
        "Dashboards for 11 areas with KPI tiles, trends, power and production charts, limit alarms",
        "5 what-if fault scenarios, a first-person walk-through and a guided 16-step storyline"
      ],
      stack: ["TypeScript", "Three.js", "ECharts", "Vite"],
      facts: [["11", "plant areas"], ["5", "fault scenarios"], ["16", "tour steps"]],
      images: [
        { src: "img/twin-overview.jpg", caption: "Plant overview with live KPIs and line status" }
      ]
    },
    {
      id: "radar",
      highlight: 3,
      name: "SYS Radar: supply chain digital twin",
      role: "Solo developer",
      period: "Oct 2026",
      start: "2026-10",
      category: "twin",
      url: "sys-radar / command center",
      summary: "Follow every tonne from scrap to customer: plant flow, global shipping lanes and risks.",
      problem: "Supply chain numbers were spread across Excel files and a single-page legacy dashboard.",
      built: [
        "3D command center showing material flow through the plant, with live telemetry",
        "Flow board where every figure reconciles to the master values, node by node",
        "Globe with export lanes, inbound scrap, vessels and risk hotspots",
        "Production, inventory, order book, shipments, risk scenarios and demand forecast pages"
      ],
      stack: ["React", "TypeScript", "Three.js", "Recharts", "Vite"],
      facts: [["9", "views"], ["3D", "plant and globe"]],
      images: [
        { src: "img/radar-command.jpg", caption: "Command center: plant flow in 3D" },
        { src: "img/radar-network.jpg", caption: "Global network: lanes, vessels and risk hotspots" },
        { src: "img/radar-flow.jpg", caption: "Flow board: material to customer, node by node" }
      ]
    },
    {
      id: "sysight",
      highlight: 4,
      name: "SYSIGHT self-service dashboards",
      role: "Solo developer",
      period: "Nov to Dec 2026",
      start: "2026-11",
      category: "platform",
      url: "sysight / home",
      summary: "Business users build their own dashboards with Kiro. A reviewer approves before go-live.",
      problem: "Every dashboard request waited in the IT queue.",
      built: [
        "Portal with favourites, search across all divisions, and access by company directory group",
        "Dashboard kit: users describe what they want, Kiro builds and publishes it",
        "The portal creates the GitLab repository; every change passes checks and a reviewer",
        "SQL lives only in a central query API that holds the data-warehouse credentials",
        "Hands-on workshops and a Kiro and Tableau handbook for business users"
      ],
      stack: ["FastAPI", "Vite", "TypeScript", "GitLab CI", "AWS EC2", "Kiro"],
      facts: [["7", "divisions"], ["0", "SQL in user code"]],
      images: [
        { src: "img/sysight-home.jpg", caption: "Home: favourites, recent updates and divisions" },
        { src: "img/sysight-new.jpg", caption: "Admin: a new dashboard creates its repository" }
      ]
    },
    {
      id: "helpdesk",
      highlight: 5,
      name: "IT Helpdesk",
      role: "Solo developer",
      period: "Feb to Dec 2026",
      start: "2026-02",
      category: "apps",
      cover: "helpdesk",
      url: "helpdesk / tickets",
      summary: "Ticketing for the IT team with Microsoft 365 sign-in and a Teams app. Live on Azure in 3 days.",
      problem: "IT requests came by phone, chat and e-mail, with no tracking.",
      built: [
        "Full ticket lifecycle: assign, comment, attach files, close",
        "Microsoft Entra ID single sign-on and roles from an IT staff registry",
        "Microsoft Teams tab app",
        "Azure set-up in one script: App Service, PostgreSQL, Blob Storage, Entra app registration",
        "GitLab CI/CD deploys every merge to Azure"
      ],
      stack: ["Node.js", "Express", "TypeScript", "React", "PostgreSQL", "Azure", "Entra ID", "Jest", "GitLab CI"],
      facts: [["3 days", "start to live on Azure"], ["359", "automated tests"], ["152", "commits by me"]],
      images: [
        { src: "img/helpdesk-dashboard.jpg", caption: "IT staff dashboard" },
        { src: "img/helpdesk-tickets.jpg", caption: "All tickets by status and priority" },
        { src: "img/helpdesk-form.jpg", caption: "Step-by-step request form (DI801)" }
      ]
    },
    {
      id: "modernize",
      highlight: 6,
      name: "Legacy modernization with AWS Transform",
      role: "Solo developer",
      period: "Apr to Dec 2026",
      start: "2026-04",
      category: "modern",
      cover: "modern",
      url: "hbeamconnect.com",
      summary: "PHP to React and .NET 2 to .NET 10, in about 2 days per project.",
      problem: "Old systems were hard to maintain and risky to change.",
      built: [
        "SPIS, the steel plant's production information system (in use since 2008), moved from .NET 2 Web Forms in VB.NET to C# on .NET 10",
        "syssteel.com and hbeamconnect.com rebuilt from PHP (WordPress) as FastAPI and React with server-side rendering",
        "Playwright tests compare every route with the live site at 3 screen sizes, pixel by pixel"
      ],
      stack: ["AWS Transform", "C#", ".NET 10", "ASP.NET", "PHP", "FastAPI", "React", "MySQL", "Playwright"],
      facts: [["~2 days", "per project"], [".NET 2 to 10", "framework jump"], ["3", "systems rebuilt"]],
      images: [
        { src: "img/hbeam-new.jpg", caption: "hbeamconnect.com rebuilt in React, matching the original pixel for pixel" },
        { src: "img/hbeam-legacy.jpg", caption: "The original WordPress site, used as the reference in Playwright tests" }
      ]
    },
    {
      id: "mom",
      url: "thoth-mom / meetings",
      name: "Thoth MoM: AI meeting minutes",
      role: "Co-developer",
      period: "Sep to Oct 2026",
      start: "2026-09",
      category: "ai",
      cover: "mom",
      summary: "Upload a meeting recording. Get the transcript, the slides and the minutes.",
      problem: "Writing minutes by hand took hours and action items were lost.",
      built: [
        "Ten-stage pipeline: validate, extract audio, transcribe, detect slides, OCR, align, write minutes",
        "Minutes where every decision and action item links back to the transcript",
        "Thai, English and Japanese interface and reports (DOCX, PDF, PPTX)",
        "Role-based sharing, privacy by default and a per-user AI cost dashboard"
      ],
      stack: ["FastAPI", "Python", "SQLite", "FFmpeg", "Whisper", "Tesseract", "AWS Bedrock", "JavaScript"],
      facts: [["10", "pipeline stages"], ["3", "languages"]],
      images: [
        { src: "img/mom-report.jpg", caption: "Meeting result: decisions, action items, slides and AI cost" },
        { src: "img/mom-dashboard.jpg", caption: "Dashboard of meetings with status and AI cost" },
        { src: "img/mom-login.jpg", caption: "Sign-in page, Thai / English / Japanese" }
      ]
    },
    {
      id: "systix",
      url: "systix / worksheet",
      name: "Systix: statistics for quality",
      role: "Solo developer",
      period: "Jul 2026 to now",
      start: "2026-07",
      category: "apps",
      cover: "systix",
      summary: "An in-house replacement for the Minitab features our engineers use.",
      problem: "Quality engineers paid for Minitab licences but used a small part of it.",
      built: [
        "Worksheets from CSV, Excel or read-only SQL Server queries",
        "Control charts (I-MR, Xbar-R, Xbar-S, P, NP, C, U) with all 8 Nelson rules",
        "Process capability (Cp, Cpk, Pp, Ppk), t-tests, ANOVA, normality tests, regression",
        "Microsoft 365 sign-in, deployed by GitLab CI to AWS EC2"
      ],
      stack: ["Python", "FastAPI", "pandas", "SciPy", "statsmodels", "React", "TypeScript", "Plotly", "Entra ID", "GitLab CI", "AWS EC2"],
      facts: [["46", "commits"], ["7", "control chart types"]],
      images: [
        { src: "img/systix-imr.jpg", caption: "I-MR control chart with Nelson-rule points flagged" },
        { src: "img/systix-capability.jpg", caption: "Process capability report: Cp, Cpk, Pp, Ppk" },
        { src: "img/systix-login.jpg", caption: "Microsoft 365 sign-in" }
      ]
    },
    {
      id: "mcp",
      url: "mcp / architecture",
      name: "MCP servers for company data",
      role: "Solo developer",
      period: "Dec 2025 to now",
      start: "2025-12",
      category: "ai",
      cover: "mcp",
      summary: "Tools that let AI agents read company data safely.",
      problem: "AI agents are only useful with real data, but must never leak personal data or change records.",
      built: [
        "Model Context Protocol servers for SQL Server, the RIS production database, news sentiment, the employee directory and CCTV status",
        "Read-only by design. The employee server has no free-form SQL and never returns ID numbers, passwords or birthdays",
        "REST and SSE gateway so chat apps can use the tools",
        "Run as HTTP services, ready for agents on AWS Bedrock AgentCore"
      ],
      stack: ["Python", "MCP", "FastMCP", "SQL Server", "AWS Bedrock", "AgentCore"],
      facts: [["5+", "data sources"], ["0", "write access"]],
      images: [
        { src: "img/mcp-architecture.jpg", caption: "How a chat request reaches the MCP servers", fit: "contain" }
      ]
    },
    {
      id: "cloudlens",
      name: "CloudLens AWS cost dashboard",
      role: "Solo developer",
      period: "Oct 2026",
      start: "2026-10",
      category: "platform",
      url: "cloudlens / dashboard",
      summary: "Spend, budgets and savings across many AWS accounts. Strictly read-only.",
      problem: "AWS spend across several accounts was hard to follow.",
      built: [
        "Cost by account and service, forecasts, budgets and alerts",
        "Rightsizing, idle resources, unattached volumes and Savings Plans coverage",
        "AI insights that explain where the money goes",
        "Strictly read-only: suggests fixes as console links, never changes the account"
      ],
      stack: ["AWS", "Python", "React", "AWS Bedrock"],
      facts: [["0", "write calls to AWS"]],
      images: [
        { src: "img/cloudlens-dashboard.jpg", caption: "Dashboard on demo data" },
        { src: "img/cloudlens-rightsizing.jpg", caption: "Rightsizing recommendations" }
      ]
    },
    {
      id: "sentiment",
      url: "steel-market-sentiment",
      name: "Steel news sentiment",
      role: "Solo developer",
      period: "May to Dec 2026",
      start: "2026-05",
      category: "data",
      cover: "sentiment",
      summary: "A daily job that reads steel-industry news and scores the market mood.",
      problem: "Managers read many news e-mails each day to sense the market.",
      built: [
        "Reads news e-mails with Microsoft Graph and extracts articles with AWS Bedrock (Nova Pro)",
        "Scores sentiment with Claude and loads the results into SQL Server",
        "A dashboard and a Thoth chat agent read the results"
      ],
      stack: ["Python", "AWS Bedrock", "Claude", "SQL Server", "React"],
      facts: [["61", "commits by me"], ["daily", "runs"]],
      images: [
        { src: "img/sentiment-scrap.jpg", caption: "Domestic scrap price comparison" },
        { src: "img/sentiment-chat.jpg", caption: "Ask Thoth about steel markets" }
      ]
    },
    {
      id: "datatank",
      url: "steel-matching / sign-in",
      name: "DataTank B2B steel marketplace",
      role: "Co-developer",
      period: "Aug to Dec 2026",
      start: "2026-08",
      category: "apps",
      cover: "data",
      summary: "Matches steel contractors with suppliers, with a LINE chatbot.",
      problem: "Contractors and suppliers found each other by phone and word of mouth.",
      built: [
        "Marketplace with market data and document intake",
        "LINE chatbot webhook",
        "CI: type-check, lint, tests and build on every merge request; staging slot with health checks before production"
      ],
      stack: ["React", "TypeScript", "Express", "LINE API", "Azure", "GitLab CI"],
      facts: [["56", "commits by me"]],
      images: [
        { src: "img/datatank-login.jpg", caption: "Sign-in page" },
        { src: "img/datatank-register.jpg", caption: "Contractor and supplier registration" }
      ]
    },
    {
      id: "law",
      url: "thai-law / dashboard",
      name: "Law compliance management",
      role: "Lead developer",
      period: "Mar to May 2026",
      start: "2026-03",
      category: "apps",
      cover: "data",
      summary: "Tracks the Thai laws the factory must comply with, with AI help.",
      problem: "Compliance checks against Thai regulations were tracked in spreadsheets.",
      built: [
        "Web app with Active Directory login",
        "AI features through several LLM providers, including AWS Bedrock",
        "Moved stored passwords from SHA-256 to bcrypt"
      ],
      stack: ["FastAPI", "React", "Tailwind", "AWS Bedrock"],
      facts: [["20 / 26", "commits by me"]],
      images: [
        { src: "img/law-dashboard.jpg", caption: "Compliance dashboard by department and law category (sample data)" }
      ]
    },
    {
      id: "argon",
      url: "argon / dashboard",
      name: "Argon consumption dashboard",
      role: "Lead developer",
      period: "Oct to Nov 2026",
      start: "2026-10",
      category: "data",
      cover: "data",
      summary: "Argon use per tonne of steel and a reorder forecast.",
      problem: "The utility team worked out gas orders by hand from yearly workbooks.",
      built: [
        "Reads yearly workbooks and the casting plan to compute Nm³ per tonne",
        "Forecasts when stock falls below 2,000 m³ and when to order"
      ],
      stack: ["Python", "pandas", "JavaScript"],
      facts: [["13 / 18", "commits by me"]],
      images: [
        { src: "img/argon-kpis.jpg", caption: "KPIs and monthly argon trend" },
        { src: "img/argon-forecast.jpg", caption: "Refill recommendation and inventory forecast" }
      ]
    },
    {
      id: "control-tower",
      name: "Supply Chain Control Tower",
      role: "Solo developer",
      period: "2026",
      start: "2026-10",
      category: "data",
      cover: "data",
      summary: "Production planning and SCOR KPIs with weekly snapshots.",
      problem: "Planning numbers lived in large Excel files with no history.",
      built: [
        "Production planning table and executive charts from SQL Server",
        "SCOR KPI matrix with automatic weekly snapshots"
      ],
      stack: ["React", "TypeScript", "Recharts", "SQLite", "SQL Server"],
      facts: [],
      images: []
    },
    {
      id: "hr-portal",
      url: "hr-portal / home",
      name: "HR portal",
      role: "Solo developer",
      period: "2026",
      start: "2026-06",
      category: "apps",
      cover: "data",
      summary: "One login for certificate and licence management.",
      problem: "Two HR apps had separate logins and employee lists.",
      built: [
        "Shared login checked against the HR database; the national ID is never read by the app",
        "Employee list refreshes automatically for new hires and leavers"
      ],
      stack: ["Python", "SQL Server", "JavaScript"],
      facts: [],
      images: [
        { src: "img/hr-home.jpg", caption: "Portal home with the two modules" },
        { src: "img/hr-login.jpg", caption: "Shared sign-in" }
      ]
    },
    {
      id: "dw-access",
      url: "warehouse-accounts",
      name: "Data-warehouse access tool",
      role: "Solo developer",
      period: "2026",
      start: "2026-09",
      category: "platform",
      cover: "data",
      summary: "Creates read-only SQL logins limited to chosen tables.",
      problem: "Giving people data access by hand was slow and often too broad.",
      built: [
        "Creates the login, user and per-table SELECT grants in one step, and rolls back on error",
        "Password shown once, never stored or logged"
      ],
      stack: ["Python", "SQL Server"],
      facts: [],
      images: [
        { src: "img/dw-access.jpg", caption: "Create a read-only login and pick its tables (sample data)" }
      ]
    }
  ],

  skills: {
    "AI & agents": ["AWS Bedrock", "Claude", "MCP", "FastMCP", "AgentCore", "Whisper", "Kiro", "AWS Transform"],
    "Languages": ["Python", "TypeScript", "JavaScript", "C#"],
    "Back end": ["FastAPI", "Node.js", "Express", ".NET 10"],
    "Front end": ["React", "Vite", "Three.js", "Tailwind", "MUI", "Plotly", "ECharts"],
    "Data": ["SQL Server", "PostgreSQL", "MySQL", "SQLite", "pandas", "SciPy"],
    "Cloud admin & DevOps": ["AWS EC2", "AWS", "Azure", "Entra ID", "GitLab CI"],
    "Testing": ["Jest", "Playwright"]
  },

  process: [
    ["Spec", "Requirements and design written as Kiro specs before any code."],
    ["Build", "The AI agent writes the code under project steering rules."],
    ["Verify", "Automated tests, type-checks and my own code review."],
    ["Ship", "GitLab CI/CD deploys to AWS, Azure or on-prem servers."]
  ]
};
