const config = require('../config');

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function wordBoundaryRegex(term) {
  return new RegExp(`(?<![a-z0-9])${escapeRegex(term)}(?![a-z0-9])`, 'i');
}

const TECH_DICTIONARY = [
  // Frontend
  { pattern: wordBoundaryRegex('next.js'), skill: 'Next.js', category: 'frontend' },
  { pattern: wordBoundaryRegex('nextjs'), skill: 'Next.js', category: 'frontend' },
  { pattern: /(?<![a-z0-9])react(?:\.?js)?(?![a-z0-9])/i, skill: 'React', category: 'frontend' },
  { pattern: /(?<![a-z0-9])vue(?:\.?js)?(?![a-z0-9])/i, skill: 'Vue.js', category: 'frontend' },
  { pattern: wordBoundaryRegex('angular'), skill: 'Angular', category: 'frontend' },
  { pattern: wordBoundaryRegex('typescript'), skill: 'TypeScript', category: 'frontend' },
  { pattern: wordBoundaryRegex('javascript'), skill: 'JavaScript', category: 'frontend' },
  { pattern: wordBoundaryRegex('tailwind'), skill: 'Tailwind CSS', category: 'frontend' },
  { pattern: wordBoundaryRegex('bootstrap'), skill: 'CSS', category: 'frontend' },
  { pattern: wordBoundaryRegex('ui/ux'), skill: 'UI/UX Design', category: 'design' },
  { pattern: wordBoundaryRegex('figma'), skill: 'Figma', category: 'design' },
  // Mobile
  { pattern: wordBoundaryRegex('react native'), skill: 'React Native', category: 'mobile' },
  { pattern: wordBoundaryRegex('flutter'), skill: 'Flutter', category: 'mobile' },
  { pattern: wordBoundaryRegex('ios'), skill: 'iOS', category: 'mobile' },
  { pattern: wordBoundaryRegex('android'), skill: 'Android', category: 'mobile' },
  // Backend
  { pattern: /(?<![a-z0-9])spring(?:\s+boot)?(?![a-z0-9])/i, skill: 'Spring Boot', category: 'backend' },
  { pattern: wordBoundaryRegex('java'), skill: 'Java', category: 'backend' },
  { pattern: /(?<![a-z0-9])node(?:\.?js)?(?![a-z0-9])/i, skill: 'Node.js', category: 'backend' },
  { pattern: /(?<![a-z0-9])express(?:\.?js)?(?![a-z0-9])/i, skill: 'Express', category: 'backend' },
  { pattern: wordBoundaryRegex('python'), skill: 'Python', category: 'backend' },
  { pattern: wordBoundaryRegex('fastapi'), skill: 'FastAPI', category: 'backend' },
  { pattern: wordBoundaryRegex('django'), skill: 'Django', category: 'backend' },
  { pattern: wordBoundaryRegex('flask'), skill: 'Flask', category: 'backend' },
  { pattern: wordBoundaryRegex('php'), skill: 'PHP', category: 'backend' },
  { pattern: wordBoundaryRegex('laravel'), skill: 'Laravel', category: 'backend' },
  { pattern: wordBoundaryRegex('.net'), skill: '.NET', category: 'backend' },
  { pattern: wordBoundaryRegex('golang'), skill: 'Go', category: 'backend' },
  { pattern: wordBoundaryRegex('graphql'), skill: 'GraphQL', category: 'backend' },
  { pattern: wordBoundaryRegex('rest api'), skill: 'REST APIs', category: 'backend' },
  { pattern: wordBoundaryRegex('restful'), skill: 'REST APIs', category: 'backend' },
  { pattern: /(?<![a-z0-9])microservices?(?![a-z0-9])/i, skill: 'Microservices', category: 'backend' },
  { pattern: /(?<![a-z0-9])websockets?(?![a-z0-9])/i, skill: 'WebSockets', category: 'backend' },
  // Database
  { pattern: wordBoundaryRegex('mysql'), skill: 'MySQL', category: 'database' },
  { pattern: /(?<![a-z0-9])postgres(?:ql)?(?![a-z0-9])/i, skill: 'PostgreSQL', category: 'database' },
  { pattern: wordBoundaryRegex('mongodb'), skill: 'MongoDB', category: 'database' },
  { pattern: wordBoundaryRegex('sqlite'), skill: 'SQLite', category: 'database' },
  { pattern: wordBoundaryRegex('oracle'), skill: 'Oracle SQL', category: 'database' },
  { pattern: wordBoundaryRegex('redis'), skill: 'Redis', category: 'database' },
  { pattern: wordBoundaryRegex('sql'), skill: 'SQL', category: 'database' },
  // DevOps / Cloud
  { pattern: wordBoundaryRegex('docker'), skill: 'Docker', category: 'devops' },
  { pattern: wordBoundaryRegex('kubernetes'), skill: 'Kubernetes', category: 'devops' },
  { pattern: wordBoundaryRegex('aws'), skill: 'AWS', category: 'devops' },
  { pattern: wordBoundaryRegex('azure'), skill: 'Azure', category: 'devops' },
  { pattern: wordBoundaryRegex('gcp'), skill: 'GCP', category: 'devops' },
  { pattern: wordBoundaryRegex('ci/cd'), skill: 'CI/CD', category: 'devops' },
  // AI/ML — strict whole-word patterns so words like "aims", "details", "available" never false-match
  { pattern: wordBoundaryRegex('machine learning'), skill: 'Machine Learning', category: 'ai' },
  { pattern: wordBoundaryRegex('deep learning'), skill: 'Machine Learning', category: 'ai' },
  { pattern: wordBoundaryRegex('artificial intelligence'), skill: 'AI/ML', category: 'ai' },
  { pattern: wordBoundaryRegex('llm'), skill: 'LLM Integration', category: 'ai' },
  { pattern: wordBoundaryRegex('nlp'), skill: 'NLP', category: 'ai' },
  { pattern: wordBoundaryRegex('chatbot'), skill: 'AI/ML', category: 'ai' },
  { pattern: /(?<![a-z0-9])ai(?![a-z0-9])/i, skill: 'AI/ML', category: 'ai' },
  // Domain capabilities
  { pattern: wordBoundaryRegex('analytics'), skill: 'Data Analytics', category: 'data' },
  { pattern: wordBoundaryRegex('dashboard'), skill: 'Data Visualization', category: 'frontend' },
  { pattern: /(?<![a-z0-9])payments?(?![a-z0-9])/i, skill: 'Payment Integration', category: 'integration' },
  { pattern: wordBoundaryRegex('stripe'), skill: 'Payment Integration', category: 'integration' },
  { pattern: wordBoundaryRegex('razorpay'), skill: 'Payment Integration', category: 'integration' },
  { pattern: wordBoundaryRegex('jwt'), skill: 'Security & Auth', category: 'security' },
  { pattern: wordBoundaryRegex('oauth'), skill: 'Security & Auth', category: 'security' },
  { pattern: wordBoundaryRegex('rbac'), skill: 'Security & Auth', category: 'security' },
  { pattern: wordBoundaryRegex('encryption'), skill: 'Security & Auth', category: 'security' },
  { pattern: /(?<![a-z0-9])(?:log\s?in|sign\s?up|register|authentication|authorization|auth)(?![a-z0-9])/i, skill: 'Security & Auth', category: 'security' },
  { pattern: wordBoundaryRegex('security'), skill: 'Security & Auth', category: 'security' },
  { pattern: /(?<![a-z0-9])notifications?(?![a-z0-9])/i, skill: 'Notifications', category: 'backend' },
  { pattern: wordBoundaryRegex('email'), skill: 'Notifications', category: 'backend' },
  { pattern: wordBoundaryRegex('playwright'), skill: 'Playwright', category: 'qa' },
  { pattern: wordBoundaryRegex('junit'), skill: 'Unit Testing', category: 'qa' },
  { pattern: wordBoundaryRegex('jest'), skill: 'Unit Testing', category: 'qa' },
  { pattern: wordBoundaryRegex('testing'), skill: 'QA Automation', category: 'qa' },
  { pattern: wordBoundaryRegex('qa'), skill: 'QA Automation', category: 'qa' },
];

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'their', 'they',
  'them', 'will', 'would', 'could', 'should', 'can', 'are', 'was', 'were', 'been', 'being',
  'have', 'has', 'had', 'does', 'did', 'not', 'but', 'all', 'any', 'both', 'each', 'few',
  'more', 'most', 'other', 'some', 'such', 'only', 'own', 'same', 'than', 'too', 'very',
  'just', 'also', 'well', 'web', 'based', 'application', 'platform', 'system', 'allows',
  'allow', 'provides', 'provide', 'aims', 'aim', 'developed', 'using', 'used', 'users',
  'user', 'create', 'manage', 'view', 'add', 'online', 'features', 'feature', 'efficient',
  'convenient', 'simplify', 'experience', 'management', 'database', 'frontend', 'backend',
  'react', 'reactjs', 'java', 'spring', 'boot', 'mysql', 'postgresql', 'postgres', 'node',
  'nodejs', 'python', 'express', 'mongodb', 'sql', 'api', 'apis', 'rest', 'new', 'upcoming',
  'account', 'log', 'login', 'register', 'explore', 'browse', 'details', 'detail', 'through',
  'over', 'under', 'about', 'after', 'before', 'between', 'while', 'where', 'when', 'which',
]);

// Domain-specific module templates keyed with strict word boundaries.
// Names and descriptions are dynamically tailored using the abstract's exact terms.
const DOMAIN_MODULE_RULES = [
  {
    id: 'restaurants-menu',
    regex: /\b(restaurants?|food menus?|menus?|dishes?|cuisines?|food items?|meals?)\b/i,
    name: 'Restaurant & Menu Catalog',
    entities: ['restaurants', 'menu_items', 'food_categories'],
    routes: ['/restaurants', '/restaurants/:id/menu'],
    priority: 'CRITICAL',
    complexity: 'MEDIUM',
    extraSkills: ['REST APIs'],
    apiSummary: (ctx) => `Build restaurant listing, food menu browsing, and category-backed item retrieval APIs for ${ctx.projectName}.`,
    uiSummary: () => 'Create restaurant discovery cards, detailed menu views, item prices, and category tabs.',
    acceptance: 'Users can browse restaurants, open menus, and view accurate item details and pricing from the database.',
  },
  {
    id: 'events-discovery',
    regex: /\b(events?|concerts?|venues?|workshops?|conferences?|shows?|upcoming events?)\b/i,
    name: 'Event Discovery & Details',
    entities: ['events', 'venues', 'event_categories'],
    routes: ['/events', '/events/:id'],
    priority: 'CRITICAL',
    complexity: 'MEDIUM',
    extraSkills: ['REST APIs'],
    apiSummary: (ctx) => `Build upcoming event listing, event detail, venue metadata, and schedule retrieval APIs for ${ctx.projectName}.`,
    uiSummary: () => 'Create upcoming event cards, event detail pages, schedules, venue info, and ticket availability indicators.',
    acceptance: 'Users can discover upcoming events and inspect accurate descriptions, schedules, venues, and ticket counts.',
  },
  {
    id: 'cart-ordering',
    regex: /\b(carts?|shopping carts?|add food|place orders?|food ordering|order food|order items?)\b/i,
    name: 'Shopping Cart & Food Ordering',
    entities: ['carts', 'cart_items', 'orders', 'order_items'],
    routes: ['/cart', '/checkout'],
    priority: 'CRITICAL',
    complexity: 'HIGH',
    extraSkills: ['REST APIs'],
    apiSummary: () => 'Implement persistent cart CRUD (add, update quantity, remove items), subtotal calculation, and transactional order placement.',
    uiSummary: () => 'Build interactive cart drawer/page, item quantity controls, price breakdown, and place-order confirmation flow.',
    acceptance: 'Cart totals stay consistent with backend pricing and placing an order atomically creates order line items.',
  },
  {
    id: 'seat-ticket-reservation',
    regex: /\b(seat selection|seats?|ticket availability|reserve tickets?|ticket reservation|book tickets?|tickets?)\b/i,
    name: 'Seat Selection & Ticket Reservation',
    entities: ['seats', 'ticket_tiers', 'reservations'],
    routes: ['/events/:id/seats', '/reserve'],
    priority: 'CRITICAL',
    complexity: 'EXPERT',
    extraSkills: ['REST APIs'],
    apiSummary: () => 'Implement real-time ticket availability checks, interactive seat hold/locking, and concurrency-safe ticket reservation endpoints.',
    uiSummary: () => 'Build visual seat map selection UI, ticket tier picker, live availability status, and reservation timer.',
    acceptance: 'Concurrent requests cannot double-book the same seat and ticket availability decrements transactionally.',
  },
  {
    id: 'order-tracking',
    regex: /\b(order tracking|track orders?|delivery status|food delivery|order delivery|delivery tracking|dispatch|process customer orders?)\b/i,
    name: 'Order Tracking & Fulfillment',
    entities: ['order_status_history', 'deliveries'],
    routes: ['/orders', '/orders/:id/track'],
    priority: 'HIGH',
    complexity: 'HIGH',
    extraSkills: ['REST APIs'],
    apiSummary: () => 'Implement order lifecycle state machine (Placed, Preparing, Out for Delivery, Delivered) and real-time status lookup APIs.',
    uiSummary: () => 'Create customer order tracking timeline view, status badges, and order history details.',
    acceptance: 'Order status transitions are validated server-side and immediately visible on customer tracking views.',
  },
  {
    id: 'booking-history',
    regex: /\b(booking history|track bookings?|bookings?|past reservations?|my tickets?)\b/i,
    name: 'Booking History & Confirmation',
    entities: ['bookings', 'booking_items'],
    routes: ['/bookings', '/bookings/:id'],
    priority: 'HIGH',
    complexity: 'MEDIUM',
    extraSkills: ['REST APIs'],
    apiSummary: () => 'Build booking record retrieval, ticket confirmation summaries, cancellation rules, and reservation history APIs.',
    uiSummary: () => 'Create booking history list, ticket pass details modal, seat summary, and booking status filters.',
    acceptance: 'Users can view past and active bookings with exact event, seat, and payment confirmation details.',
  },
  {
    id: 'search-filtering',
    regex: /\b(search|category filtering|filtering|filters?)\b/i,
    name: (ctx) => `${ctx.primaryNounTitle} Search & Category Filtering`,
    entities: [],
    routes: [],
    priority: 'HIGH',
    complexity: 'MEDIUM',
    extraSkills: ['REST APIs'],
    apiSummary: (ctx) => `Implement indexed keyword search, category filtering, sorting, and paginated query endpoints for ${ctx.primaryNounPlural}.`,
    uiSummary: (ctx) => `Add search bar, category filter chips, sort controls, and graceful empty states for ${ctx.primaryNounPlural}.`,
    acceptance: (ctx) => `Combined search and category filters return accurate paginated ${ctx.primaryNounPlural} quickly.`,
  },
  {
    id: 'payments',
    regex: /\b(online payments?|payment options?|payments?|billing|invoices?|stripe|razorpay|wallet|checkout)\b/i,
    name: (ctx) => {
      if (ctx.hasOrders) return 'Order Payments & Checkout';
      if (ctx.hasTickets) return 'Ticket Payments & Checkout';
      return 'Payments & Checkout';
    },
    entities: ['payments', 'transactions'],
    routes: ['/payment'],
    priority: 'CRITICAL',
    complexity: 'HIGH',
    extraSkills: ['Payment Integration', 'Security & Auth'],
    apiSummary: (ctx) => {
      if (ctx.hasOrders) return 'Integrate food order payment options, idempotent transaction verification, and payment failure/retry handling.';
      if (ctx.hasTickets) return 'Integrate online ticket payment flow, idempotent reservation confirmation, and refund/failure rollback.';
      return 'Integrate payment processing, transaction verification, and idempotent status updates.';
    },
    uiSummary: (ctx) =>
      ctx.hasOrders
        ? 'Build payment method selector, checkout summary, receipt confirmation, and retry UX for failed food orders.'
        : ctx.hasTickets
        ? 'Build online payment step, booking confirmation receipt, and safe retry flow for ticket reservations.'
        : 'Build checkout payment screen, receipt view, and error/retry states.',
    acceptance: 'Duplicate callbacks are handled safely and failed payments never leave confirmed records.',
  },
  {
    id: 'courses-lms',
    regex: /\b(courses?|lessons?|quizzes?|students?|instructors?|enrollments?|e-?learning|lms)\b/i,
    name: 'Course Catalog & Enrollment',
    entities: ['courses', 'lessons', 'enrollments'],
    routes: ['/courses', '/enrollments'],
    priority: 'CRITICAL',
    complexity: 'HIGH',
    extraSkills: ['REST APIs'],
    apiSummary: () => 'Build course CRUD, lesson progression tracking, and student enrollment endpoints.',
    uiSummary: () => 'Create course catalog, lesson viewer, and enrollment progress screens.',
    acceptance: 'Students can enroll in courses and track lesson completion persistently.',
  },
  {
    id: 'healthcare-appointments',
    regex: /\b(patients?|doctors?|appointments?|clinics?|hospitals?|prescriptions?|medical)\b/i,
    name: 'Doctor Scheduling & Appointments',
    entities: ['doctors', 'patients', 'appointments'],
    routes: ['/doctors', '/appointments'],
    priority: 'CRITICAL',
    complexity: 'HIGH',
    extraSkills: ['REST APIs', 'Security & Auth'],
    apiSummary: () => 'Implement doctor availability slots, conflict-free appointment booking, and patient record endpoints.',
    uiSummary: () => 'Create doctor directory, slot picker, and appointment management screens.',
    acceptance: 'Time-slot conflicts are prevented transactionally and records remain access-controlled.',
  },
  {
    id: 'library-catalog',
    regex: /\b(library|librarian|borrow books?|return books?|book catalog|book lending|loans?)\b/i,
    name: 'Book Catalog & Lending Workflow',
    entities: ['books', 'authors', 'loans'],
    routes: ['/catalog', '/loans'],
    priority: 'CRITICAL',
    complexity: 'MEDIUM',
    extraSkills: ['REST APIs'],
    apiSummary: () => 'Implement book inventory, borrow/return transactions, and due-date/overdue tracking APIs.',
    uiSummary: () => 'Create searchable book catalog, borrow request controls, and active loan views.',
    acceptance: 'Available copy counts update accurately on every borrow and return operation.',
  },
  {
    id: 'analytics-dashboard',
    regex: /\b(dashboard|analytics|reports?|kpis?|charts?|insights?)\b/i,
    name: 'Analytics & Reporting Dashboard',
    entities: [],
    routes: ['/analytics'],
    priority: 'HIGH',
    complexity: 'MEDIUM',
    extraSkills: ['Data Visualization'],
    apiSummary: (ctx) => `Build aggregated metrics and reporting endpoints tailored to ${ctx.projectName}.`,
    uiSummary: () => 'Create interactive charts, KPI summary cards, and date-range filters.',
    acceptance: 'Dashboard aggregates match live database records accurately.',
  },
  {
    id: 'notifications',
    regex: /\b(notifications?|alerts?|email|sms|push notifications?|real[- ]?time|websockets?)\b/i,
    name: 'Notifications & Alerts',
    entities: ['notifications'],
    routes: ['/notifications'],
    priority: 'MEDIUM',
    complexity: 'MEDIUM',
    extraSkills: ['Notifications'],
    apiSummary: () => 'Implement transactional event triggers and notification delivery APIs with read/unread tracking.',
    uiSummary: () => 'Add notification center, toast alerts, and status updates across user workflows.',
    acceptance: 'Key workflow actions dispatch timely notifications without blocking primary requests.',
  },
  {
    id: 'sprint-planning',
    regex: /\b(sprint planning|plan sprints?|resource allocation|assign developers?|task complexity|task estimation|workload distribution|team workloads?|project management|story points?|agile)\b/i,
    name: 'Sprint Planning & Resource Allocation',
    entities: ['projects', 'sprints', 'tasks', 'developers', 'allocations', 'workloads'],
    routes: ['/projects', '/sprints', '/allocations'],
    priority: 'CRITICAL',
    complexity: 'HIGH',
    extraSkills: ['REST APIs'],
    apiSummary: () => 'Build sprint plan generation, task complexity estimation, developer workload tracking, and automated resource allocation APIs.',
    uiSummary: () => 'Create interactive sprint boards, task estimation editors, capacity utilization bars, and allocation review screens.',
    acceptance: 'Sprints and developer assignments respect capacity limits and reflect accurate workload distribution.',
  },
  {
    id: 'ai-ml',
    regex: /\b(ai|artificial intelligence|llm|machine learning|deep learning|nlp|chatbot|predictive model|rag|recommendation engine)\b/i,
    name: 'AI & ML Processing Service',
    entities: ['model_runs'],
    routes: ['/assistant'],
    priority: 'HIGH',
    complexity: 'EXPERT',
    extraSkills: ['AI/ML'],
    apiSummary: (ctx) => `Build validated AI/ML inference pipeline and fallback guards for ${ctx.projectName}.`,
    uiSummary: () => 'Create interactive AI workflow UI with confidence indicators and error handling.',
    acceptance: 'Model outputs pass schema validation with graceful fallback on provider timeouts.',
  },
  {
    id: 'file-docs',
    regex: /\b(file upload|uploads?|documents?|pdf|csv|export|import|attachments?|media)\b/i,
    name: 'File Upload & Document Management',
    entities: ['files'],
    routes: ['/documents'],
    priority: 'MEDIUM',
    complexity: 'MEDIUM',
    extraSkills: ['REST APIs'],
    apiSummary: () => 'Implement secure file upload validation, storage metadata, and controlled download/export endpoints.',
    uiSummary: () => 'Create drag-and-drop uploader, file list preview, and export triggers.',
    acceptance: 'Unsupported MIME types or oversized files are rejected cleanly.',
  },
  {
    id: 'audit-compliance',
    regex: /\b(audit log|audit|compliance|gdpr|hipaa|governance|encryption)\b/i,
    name: 'Audit Logging & Compliance',
    entities: ['audit_logs'],
    routes: ['/audit'],
    priority: 'MEDIUM',
    complexity: 'MEDIUM',
    extraSkills: ['Security & Auth'],
    apiSummary: () => 'Record immutable audit trails for sensitive mutations and enforce compliance policies.',
    uiSummary: () => 'Add filterable audit log viewer for authorized administrators.',
    acceptance: 'All privileged operations append tamper-evident audit entries.',
  },
];

function diffDays(startIso, endIso) {
  const s = new Date(`${startIso}T00:00:00Z`);
  const e = new Date(`${endIso}T00:00:00Z`);
  return Math.max(7, Math.round((e - s) / 86400000));
}

function addDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function splitSentences(text) {
  return (text || '')
    .replace(/\r\n/g, '\n')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((s) => s.length >= 16);
}

function titleCase(str) {
  return String(str || '')
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function cleanPhrase(phrase) {
  return String(phrase || '')
    .replace(/^[,\s]*(and|or|such as|including|like)\s+/i, '')
    .replace(/[.;:,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitFeatureList(rawList) {
  return rawList
    .replace(/\s+and\s+/gi, ', ')
    .split(',')
    .map(cleanPhrase)
    .filter((p) => p.length >= 3 && p.length <= 70);
}

function extractActorCapabilities(sentences) {
  const actorGroups = [];
  const actorPattern = /^([A-Z][a-z]+(?:\s+[a-zA-Z]+){0,2})\s+(?:can|will be able to|may)\s+(.+?)\.?$/;
  const allowsPattern = /(?:allows|enables)\s+([a-z]+(?:\s+[a-z]+){0,1})\s+to\s+(.+?)\.?$/i;
  const featuresPattern = /(?:provides features such as|features include|includes features such as|supports features such as|key features include|features such as|supports)\s+(.+?)\.?$/i;

  const featureItems = [];
  const userFlows = [];

  for (const s of sentences) {
    const fm = s.match(featuresPattern);
    if (fm) {
      featureItems.push(...splitFeatureList(fm[1]));
      continue;
    }

    const am = s.match(actorPattern);
    if (am) {
      const actor = am[1].trim();
      const items = splitFeatureList(am[2]);
      if (/(admin|administrator|organizer|manager|staff|operator|owner|moderator|instructor|doctor|librarian|vendor|merchant|seller)/i.test(actor)) {
        actorGroups.push({ actor, isAdmin: true, items, sentence: s });
      } else {
        userFlows.push(...items);
      }
      continue;
    }

    const lm = s.match(allowsPattern);
    if (lm) {
      userFlows.push(...splitFeatureList(lm[2]));
    }
  }

  return { actorGroups, featureItems, userFlows };
}

function detectTechStack(combinedText) {
  const detected = [];
  const seen = new Set();
  for (const entry of TECH_DICTIONARY) {
    if (entry.pattern.test(combinedText) && !seen.has(entry.skill)) {
      seen.add(entry.skill);
      detected.push(entry);
    }
  }

  const byCategory = (cat) => detected.filter((d) => d.category === cat).map((d) => d.skill);

  const frontend = byCategory('frontend');
  const backend = byCategory('backend');
  const database = byCategory('database');
  const devops = byCategory('devops');
  const ai = byCategory('ai');
  const security = byCategory('security');
  const qa = byCategory('qa');

  const allSkills = detected.map((d) => d.skill);
  if (allSkills.length === 0) {
    allSkills.push('React', 'REST APIs', 'SQL', 'QA Automation');
  }

  const primaryFrontend = frontend[0] || 'React';
  const secondaryFrontend = frontend[1] || 'UI/UX Design';
  // Respect explicit backend stack (e.g. Java + Spring Boot); never substitute Node.js if another backend is specified
  const backendSkills = backend.length > 0 ? backend : ['REST APIs'];
  const primaryBackendLabel = backend.includes('Java') && backend.includes('Spring Boot')
    ? 'Java Spring Boot'
    : backend.slice(0, 2).join(' ') || 'backend API';
  const primaryDb = database[0] || 'SQL';
  const hasAuth = security.length > 0 || /\b(account|accounts|register|sign[- ]?up|log[- ]?in|login|authentication|rbac|sso)\b/i.test(combinedText);

  return {
    allSkills,
    frontend,
    backend: backendSkills,
    database: database.length > 0 ? database : ['SQL'],
    devops,
    ai,
    security,
    qa,
    primaryFrontend,
    secondaryFrontend,
    primaryBackendLabel,
    primaryDb,
    hasAuth,
  };
}

function extractTopKeywords(text, limit = 6) {
  const counts = new Map();
  const tokens = (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w) && !/^\d+$/.test(w));

  for (const w of tokens) {
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, limit)
    .map(([w]) => w);
}

function detectPrimaryNoun(combinedText, projectName) {
  if (/\b(sprint planning|plan sprints?|resource allocation|workload distribution|task estimation)\b/i.test(combinedText)) {
    return { singular: 'Sprint', plural: 'sprints & allocations', title: 'Sprint Planning' };
  }
  if (/\b(restaurants?|food items?|menus?|food)\b/i.test(combinedText)) {
    return { singular: 'Food', plural: 'food items & restaurants', title: 'Food' };
  }
  if (/\b(events?|concerts?|tickets?)\b/i.test(combinedText)) {
    return { singular: 'Event', plural: 'events', title: 'Event' };
  }
  if (/\b(patients?|doctors?|appointments?|clinics?|hospitals?)\b/i.test(combinedText)) {
    return { singular: 'Appointment', plural: 'doctors & appointments', title: 'Appointment' };
  }
  if (/\b(courses?|lessons?)\b/i.test(combinedText)) {
    return { singular: 'Course', plural: 'courses', title: 'Course' };
  }
  if (/\b(library|librarian|borrow books?|book catalog|book lending)\b/i.test(combinedText)) {
    return { singular: 'Book', plural: 'books', title: 'Book' };
  }
  if (/\b(products?|items?|inventory)\b/i.test(combinedText)) {
    return { singular: 'Product', plural: 'products', title: 'Product' };
  }
  const kw = extractTopKeywords(`${projectName} ${combinedText}`, 1)[0] || 'Core';
  return { singular: titleCase(kw), plural: `${kw} records`, title: titleCase(kw) };
}

function computeTargetSprints(totalDays, requestedSprints = null) {
  const req = Number(requestedSprints);
  if (Number.isInteger(req) && req >= 2 && req <= 8) return req;
  if (totalDays <= 14) return 2;
  if (totalDays <= 28) return 3;
  if (totalDays <= 49) return 4;
  if (totalDays <= 70) return 5;
  return 6;
}

function buildPrompt({ projectName, description, abstractText, startDate, deadline, teamSkills, targetSprints }) {
  const totalDays = diffDays(startDate, deadline);
  const perSprintDays = Math.max(4, Math.round(totalDays / targetSprints));
  return `You are a senior Technical Program Manager and Software Architect.
Analyze the following project abstract and generate a realistic, uniquely structured Agile Sprint Plan strictly as valid JSON (no markdown fences, no prose outside JSON).

Project Name: ${projectName}
Description: ${description || 'N/A'}
Start Date: ${startDate}
Deadline: ${deadline}
Total Duration Days: ${totalDays}
REQUIRED Sprint Count: EXACTLY ${targetSprints} sprints (~${perSprintDays} days per sprint)
Available Team Skills: ${teamSkills.join(', ') || 'General Software Engineering'}

Project Abstract:
"""
${abstractText}
"""

Return a JSON object matching this exact schema:
{
  "analysis": {
    "objectives": ["string"],
    "functional_requirements": ["string"],
    "technical_requirements": ["string"],
    "major_modules": [{ "name": "string", "description": "string", "complexity": "LOW|MEDIUM|HIGH|EXPERT" }],
    "dependencies": ["string"],
    "development_phases": [{ "phase": "string", "focus": "string", "estimated_weeks": 2 }],
    "potential_risks": [{ "risk": "string", "severity": "LOW|MEDIUM|HIGH", "mitigation": "string" }]
  },
  "sprints": [
    {
      "sprint_number": 1,
      "name": "Domain-specific Sprint 1 title",
      "objective": "Clear milestone goal for Sprint 1",
      "duration_days": ${perSprintDays},
      "deliverables": ["string"],
      "tasks": [
        {
          "task_code": "SP1-T1",
          "title": "Concrete task derived directly from the abstract",
          "description": "Implementation details specific to this project",
          "priority": "CRITICAL|HIGH|MEDIUM|LOW",
          "complexity": "LOW|MEDIUM|HIGH|EXPERT",
          "required_skills": ["string"],
          "dependency_codes": [],
          "estimated_hours": 12,
          "deliverable": "string",
          "acceptance_criteria": "string"
        }
      ]
    },
    "... include ALL ${targetSprints} sprint objects (sprint_number 1 through ${targetSprints}) ..."
  ]
}

Critical Rules:
- You MUST output EXACTLY ${targetSprints} sprint objects in "sprints" (sprint_number 1..${targetSprints}) whose duration_days sum to roughly ${totalDays} days. NEVER collapse the whole project into 1 sprint.
- Map EVERY module listed in "analysis.major_modules" across the ${targetSprints} sprints so the entire scope is covered.
- Do NOT reuse generic cookie-cutter sprint templates like "Initialize repository and CI/CD pipeline" or "Foundation & System Architecture" unless uniquely appropriate. Tailor every sprint name, task title, ordering, and deliverable to this exact project domain.
- Vary task counts naturally per sprint (3 to 5 concrete tasks per sprint, depending on complexity).
- Match required_skills strictly to the technologies stated in the abstract (e.g., React/Java/Spring Boot/MySQL, Phaser/WebSockets, Python/FastAPI/PostgreSQL — do NOT substitute unrelated stacks).
- Do NOT invent AI/ML, LLM, or billing modules unless explicitly requested by the abstract.
- Use valid dependency_codes referencing earlier task_codes only (no circular dependencies).
- Keep estimated_hours realistic (4 to 24 hours per task).`;
}

function extractJsonObject(raw) {
  const cleaned = String(raw || '').trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('LLM response did not contain a JSON object.');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

function resolveAutoProvider() {
  const pref = config.llm.provider;
  if (pref && pref !== 'auto') return pref;

  const key = config.llm.apiKey || '';
  const model = config.llm.model || '';
  const baseUrl = config.llm.baseUrl || '';

  if (/gemini/i.test(model) || key.startsWith('AIza')) return 'gemini';
  if (key.startsWith('gsk_') || /groq\.com/i.test(baseUrl)) return 'groq';
  if (key.startsWith('sk-') || key) return 'openai';
  if (baseUrl && !/localhost|127\.0\.0\.1|api\.openai\.com|api\.groq\.com/i.test(baseUrl)) return 'ollama';
  return 'local';
}

async function callOllama(prompt) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.llm.timeoutMs);
  try {
    const res = await fetch(`${config.llm.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.llm.model,
        prompt,
        stream: false,
        format: 'json',
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      const detail = errBody?.error?.message || errBody?.error || '';
      throw new Error(`Ollama HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
    }
    const data = await res.json();
    return extractJsonObject(data.response);
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAICompatible(prompt, { defaultBaseUrl, defaultModel, label }) {
  if (!config.llm.apiKey) throw new Error(`LLM_API_KEY is not configured for ${label} provider.`);
  const baseUrl =
    !config.llm.baseUrl ||
    config.llm.baseUrl.includes('11434') ||
    (label === 'Groq' && /api\.openai\.com/i.test(config.llm.baseUrl))
      ? defaultBaseUrl
      : config.llm.baseUrl;
  const model =
    config.llm.model &&
    !/^llama3\.1$/i.test(config.llm.model) &&
    !(label === 'Groq' && /^llama-3\.3-70b-versatile$/i.test(config.llm.model))
      ? config.llm.model
      : defaultModel;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.llm.timeoutMs);
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.llm.apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_completion_tokens: 8000,
        ...(label === 'Groq' && /gpt-oss/i.test(model) ? { reasoning_effort: 'low' } : {}),
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You are a Technical Program Manager who outputs strictly valid JSON sprint plans tailored uniquely to each project abstract. Always generate ALL requested sprints (never collapse into a single sprint).',
          },
          { role: 'user', content: prompt },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      const detail = errBody?.error?.message || '';
      throw new Error(`${label} HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
    }
    const data = await res.json();
    return { parsed: extractJsonObject(data.choices?.[0]?.message?.content), model };
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(prompt) {
  if (!config.llm.apiKey) throw new Error('LLM_API_KEY is not configured for Gemini provider.');
  const model =
    config.llm.model && /gemini/i.test(config.llm.model)
      ? config.llm.model
      : 'gemini-3.5-flash-lite';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.llm.timeoutMs);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.llm.apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.25 },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      const detail = errBody?.error?.message || '';
      throw new Error(`Gemini HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
    }
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return { parsed: extractJsonObject(text), model };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Domain-aware NLP abstract analyzer used when no external LLM API key is configured.
 * Strictly preserves the abstract's stated tech stack, actors, entities, and features
 * using word-boundary matching and clause extraction so different abstracts produce
 * distinct, tailored sprints.
 */
function runLocalAbstractAnalyzer({ projectName, description, abstractText, startDate, deadline, teamSkills }) {
  const combined = `${projectName}. ${description || ''}\n${abstractText}`.trim();
  const sentences = splitSentences(`${description || ''}\n${abstractText}`);
  const stack = detectTechStack(combined);
  const { actorGroups, featureItems, userFlows } = extractActorCapabilities(sentences);
  const primaryNoun = detectPrimaryNoun(combined, projectName);

  const ctx = {
    projectName,
    primaryNounTitle: primaryNoun.title,
    primaryNounPlural: primaryNoun.plural,
    hasOrders: /\b(orders?|food ordering|carts?)\b/i.test(combined),
    hasTickets: /\b(tickets?|seats?|bookings?|reservations?)\b/i.test(combined),
  };

  // Match domain modules strictly using word boundaries
  const modules = [];
  const entitySet = new Set(['users']);
  const routeSet = new Set(['/']);

  if (stack.hasAuth) {
    routeSet.add('/login');
    routeSet.add('/register');
  }

  for (const rule of DOMAIN_MODULE_RULES) {
    if (rule.regex.test(combined)) {
      const modName = typeof rule.name === 'function' ? rule.name(ctx) : rule.name;
      const apiDesc = typeof rule.apiSummary === 'function' ? rule.apiSummary(ctx) : rule.apiSummary;
      const uiDesc = typeof rule.uiSummary === 'function' ? rule.uiSummary(ctx) : rule.uiSummary;
      const accept = typeof rule.acceptance === 'function' ? rule.acceptance(ctx) : rule.acceptance;
      const matchingSentence = sentences.find((s) => rule.regex.test(s));

      (rule.entities || []).forEach((e) => entitySet.add(e));
      (rule.routes || []).forEach((r) => routeSet.add(r));

      modules.push({
        id: rule.id,
        name: modName,
        description: apiDesc,
        uiDescription: uiDesc,
        acceptance: accept,
        sourceSentence: matchingSentence || '',
        complexity: rule.complexity,
        priority: rule.priority,
        extraSkills: rule.extraSkills || ['REST APIs'],
      });
    }
  }

  // Extract dedicated admin/organizer/management modules directly from actor clauses
  for (const ag of actorGroups) {
    const cleanActor = titleCase(ag.actor.replace(/s$/i, ''));
    const itemsLabel = ag.items.join(', ');
    const modName = `${cleanActor} Console`;
    const adminRoute = /organizer/i.test(ag.actor) ? '/organizer' : '/admin';
    routeSet.add(adminRoute);

    modules.push({
      id: `actor-${ag.actor.toLowerCase().replace(/\s+/g, '-')}`,
      name: modName,
      description: `Build role-protected backend endpoints so ${ag.actor.toLowerCase()} can ${itemsLabel}.`,
      uiDescription: `Build dedicated ${cleanActor} dashboard with management forms and tables to ${itemsLabel}.`,
      acceptance: `Authorized ${ag.actor.toLowerCase()} can ${itemsLabel} while standard users receive 403 Forbidden.`,
      sourceSentence: ag.sentence,
      complexity: 'HIGH',
      priority: 'HIGH',
      extraSkills: ['Security & Auth', 'REST APIs'],
    });
  }

  // Fallback for novel domains that didn't hit enough rules: cluster real keywords & extracted features
  if (modules.length < 3) {
    const uniqueFeatures = Array.from(new Set([...featureItems, ...userFlows]));
    if (uniqueFeatures.length > 0) {
      for (let i = 0; i < uniqueFeatures.length && modules.length < 4; i += 2) {
        const pair = uniqueFeatures.slice(i, i + 2);
        const label = titleCase(pair[0].slice(0, 42));
        modules.push({
          id: `feature-${i}`,
          name: `${label} Workflow`,
          description: `Implement backend business logic, validation, and persistence to ${pair.join(' and ')}.`,
          uiDescription: `Develop responsive ${stack.primaryFrontend} views allowing users to ${pair.join(' and ')}.`,
          acceptance: `Users can reliably ${pair.join(' and ')} with persisted ${stack.primaryDb} state.`,
          sourceSentence: '',
          complexity: 'MEDIUM',
          priority: i === 0 ? 'CRITICAL' : 'HIGH',
          extraSkills: ['REST APIs'],
        });
      }
    }

    if (modules.length < 3) {
      const kws = extractTopKeywords(combined, 4);
      kws.forEach((kw, idx) => {
        if (modules.length >= 3) return;
        const kwTitle = titleCase(kw);
        entitySet.add(`${kw}s`);
        routeSet.add(`/${kw}s`);
        modules.push({
          id: `domain-${kw}`,
          name: `${kwTitle} Management Module`,
          description: `Design and build CRUD APIs, validation, and domain rules for ${kw} workflows in ${projectName}.`,
          uiDescription: `Build interactive ${stack.primaryFrontend} forms and list/detail screens for ${kw} management.`,
          acceptance: `All ${kw} operations validate inputs, enforce access rules, and persist cleanly in ${stack.primaryDb}.`,
          sourceSentence: '',
          complexity: idx === 0 ? 'HIGH' : 'MEDIUM',
          priority: idx === 0 ? 'CRITICAL' : 'HIGH',
          extraSkills: ['REST APIs'],
        });
      });
    }
  }

  // Prioritize explicit actor admin/organizer modules before slicing so they are never dropped
  const uniqueModules = [];
  const seenNames = new Set();
  for (const m of [...modules.filter((m) => m.id.startsWith('actor-')), ...modules.filter((m) => !m.id.startsWith('actor-'))]) {
    if (!seenNames.has(m.name)) {
      seenNames.add(m.name);
      uniqueModules.push(m);
    }
  }
  // Keep original domain flow order after deduplicating to top 6
  const selectedIds = new Set(uniqueModules.slice(0, 6).map((m) => m.id));
  const selectedModules = modules.filter((m) => selectedIds.has(m.id)).slice(0, 6);

  // Extract objectives directly from abstract sentences (prefer system goals over problem statements)
  const trimClean = (s, max = 240) => {
    if (s.length <= max) return s;
    const cut = s.slice(0, max - 3);
    const lastSpace = cut.lastIndexOf(' ');
    return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trim()}...`;
  };
  const isProblemStatement = (s) =>
    /\b(often rely on manual|time-consuming|prone to human error|poor resource utilization|uneven workload|delayed project delivery|reduced team productivity)\b/i.test(s);
  const goalSentences = sentences.filter(
    (s) =>
      !isProblemStatement(s) &&
      /\b(build|create|develop|enable|provide|automate|automates|streamline|deliver|improve|allow|allows|design|aims|simplify|addresses|platform that|system that|application that)\b/i.test(s)
  );
  const objectiveSentences = goalSentences.length
    ? goalSentences
    : sentences.filter((s) => !isProblemStatement(s));
  const objectives = (objectiveSentences.length ? objectiveSentences : sentences)
    .slice(0, 4)
    .map((s) => trimClean(s, 240));
  if (objectives.length === 0) {
    objectives.push(`Deliver ${projectName} using ${stack.primaryFrontend}, ${stack.primaryBackendLabel}, and ${stack.primaryDb}.`);
  }

  // Functional requirements grounded in actual features/actors
  const functionalRequirements = [];
  for (const f of [...userFlows, ...featureItems]) {
    const line = `Support ${f}.`;
    if (!functionalRequirements.includes(line) && functionalRequirements.length < 5) {
      functionalRequirements.push(line);
    }
  }
  for (const ag of actorGroups) {
    if (functionalRequirements.length < 7) {
      functionalRequirements.push(`Enable ${ag.actor.toLowerCase()} to ${ag.items.join(', ')}.`);
    }
  }
  if (functionalRequirements.length < 3) {
    selectedModules.forEach((m) => {
      if (functionalRequirements.length < 5) functionalRequirements.push(m.description);
    });
  }

  const technicalRequirements = [
    `Frontend: ${stack.frontend.length ? stack.frontend.join(', ') : stack.primaryFrontend} with responsive routing and reusable UI components.`,
    `Backend: ${stack.backend.join(', ')} exposing validated endpoints and role-based access control.`,
    `Database: ${stack.database.join(', ')} schema covering ${Array.from(entitySet).slice(0, 8).join(', ')}.`,
    `Quality: Automated unit and end-to-end tests across core ${primaryNoun.plural} workflows.`,
  ];
  if (stack.ai.length > 0) {
    technicalRequirements.push(`AI/ML: Validated ${stack.ai.join(', ')} inference pipeline with schema guards and timeouts.`);
  }
  if (stack.security.length > 0 || stack.hasAuth) {
    technicalRequirements.push('Security: Password hashing, JWT/session auth, parameterized queries, and server-side RBAC enforcement.');
  }

  const dependencies = [
    `${stack.primaryDb} schema and ${stack.primaryBackendLabel} entity/DTO contracts must be finalized before feature modules.`,
    selectedModules[0]
      ? `${selectedModules[0].name} APIs must be stable before ${selectedModules[1]?.name || 'frontend views'} integrate end-to-end.`
      : 'Frontend views depend on finalized backend REST contracts.',
    `QA regression and release verification depend on completion of all ${primaryNoun.plural} and admin modules.`,
  ];
  if (stack.hasAuth) {
    dependencies.unshift('User registration, login, and role middleware must be completed before protected routes.');
  }

  const totalDays = diffDays(startDate, deadline);
  // Dynamically fit 3-4 sprints (or 2 for very short timelines)
  const middleCount = totalDays >= 42 ? 2 : totalDays >= 26 ? Math.min(2, Math.max(1, Math.ceil(selectedModules.length / 3))) : 1;
  const sprintCount = middleCount + 2;
  const baseDays = Math.floor(totalDays / sprintCount);

  const phases = [
    {
      phase: `Phase 1: ${primaryNoun.title} Architecture & Auth`,
      focus: `${stack.primaryDb} schema (${Array.from(entitySet).slice(0, 5).join(', ')}), ${stack.primaryBackendLabel} bootstrap, and ${stack.primaryFrontend} shell.`,
      estimated_weeks: Math.max(1, Math.round(baseDays / 7)),
    },
    ...Array.from({ length: middleCount }, (_, i) => {
      const perSprint = Math.ceil(selectedModules.length / middleCount);
      const chunk = selectedModules.slice(i * perSprint, (i + 1) * perSprint);
      return {
        phase: `Phase ${i + 2}: ${chunk.map((c) => c.name.split(' & ')[0]).join(' & ') || 'Core Modules'}`,
        focus: chunk.map((c) => c.name).join(', '),
        estimated_weeks: Math.max(1, Math.round(baseDays / 7)),
      };
    }),
    {
      phase: `Phase ${sprintCount}: QA, Hardening & Launch`,
      focus: `End-to-end verification of ${primaryNoun.plural} flows, performance tuning, and ${stack.primaryBackendLabel} deployment.`,
      estimated_weeks: Math.max(1, Math.round(baseDays / 7)),
    },
  ];

  const risks = [];
  if (ctx.hasTickets) {
    risks.push({
      risk: 'Race conditions causing double-booked seats or oversold tickets under concurrent reservations.',
      severity: 'HIGH',
      mitigation: `Use ${stack.primaryDb} transactional row locking (SELECT ... FOR UPDATE) and time-limited seat holds.`,
    });
  }
  if (ctx.hasOrders) {
    risks.push({
      risk: 'Stale cart prices or inconsistent order totals if menu prices change during checkout.',
      severity: 'HIGH',
      mitigation: 'Recompute line-item prices and totals server-side from live catalog records when placing an order.',
    });
  }
  if (selectedModules.some((m) => /payment/i.test(m.id))) {
    risks.push({
      risk: 'Payment webhook retries or partial network failures leaving orders/bookings in inconsistent states.',
      severity: 'HIGH',
      mitigation: 'Enforce idempotency keys and transactional state transitions between payment and fulfillment tables.',
    });
  }
  if (stack.ai.length > 0) {
    risks.push({
      risk: 'Non-deterministic AI output formatting or latency spikes.',
      severity: 'HIGH',
      mitigation: 'Validate outputs against strict JSON schemas with timeout fallbacks.',
    });
  }
  risks.push({
    risk: `Scope expansion across ${selectedModules.length} ${primaryNoun.singular.toLowerCase()} modules within the ${totalDays}-day deadline.`,
    severity: totalDays < 30 ? 'HIGH' : 'MEDIUM',
    mitigation: 'Lock Sprint 1 data models and acceptance criteria early; prioritize CRITICAL tasks first.',
  });

  // Helper: preserve the abstract's exact tech skills; only map generic QA/DevOps if team has a matching synonym
  const normalizeSkillList = (skills) => {
    const out = [];
    const seen = new Set();
    for (const sk of skills) {
      if (!sk) continue;
      const lower = sk.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      out.push(sk);
    }
    return out.slice(0, 4);
  };

  const pickGenericSkill = (preferred) => {
    for (const p of preferred) {
      const match = teamSkills.find((s) => s.toLowerCase() === p.toLowerCase());
      if (match) return match;
    }
    return preferred[0];
  };

  const entityListStr = Array.from(entitySet).slice(0, 7).join(', ');
  const routeListStr = Array.from(routeSet).slice(0, 6).join(', ');
  const authSummary = stack.hasAuth
    ? (/\bregister\b/i.test(combined) ? 'user registration, login' : 'account creation, login')
    : 'request validation & centralized error handling';

  // Build Sprint 1 dynamically with exact stack & domain entities
  const sprints = [
    {
      sprint_number: 1,
      name: `${primaryNoun.title} Foundation & ${stack.primaryDb} Schema`,
      objective: `Design the ${stack.primaryDb} schema (${entityListStr}), bootstrap ${stack.primaryBackendLabel}, and scaffold the ${stack.primaryFrontend} shell for ${projectName}.`,
      duration_days: baseDays,
      deliverables: [
        `${stack.primaryDb} schema for ${entityListStr}`,
        `${stack.primaryBackendLabel} base service${stack.hasAuth ? ' & auth endpoints' : ''}`,
        `${stack.primaryFrontend} routing shell (${routeListStr})`,
      ],
      tasks: [
        {
          task_code: 'SP1-T1',
          title: `Design ${stack.primaryDb} schema for ${entityListStr}`,
          description: `Model normalized ${stack.primaryDb} tables, foreign keys, and indexes for ${projectName} covering: ${entityListStr}.`,
          priority: 'CRITICAL',
          complexity: 'HIGH',
          required_skills: normalizeSkillList([stack.primaryDb, 'SQL', ...stack.backend.slice(0, 1)]),
          dependency_codes: [],
          estimated_hours: 12,
          deliverable: `${stack.primaryDb} ERD & migration scripts`,
          acceptance_criteria: `All tables (${entityListStr}) migrate cleanly with foreign-key constraints and indexes.`,
        },
        {
          task_code: 'SP1-T2',
          title: `Bootstrap ${stack.primaryBackendLabel} API & ${stack.hasAuth ? 'auth' : 'validation'}`,
          description: `Configure the ${stack.primaryBackendLabel} backend, database connectivity to ${stack.primaryDb}, ${authSummary}, and global error handling.`,
          priority: 'CRITICAL',
          complexity: 'HIGH',
          required_skills: normalizeSkillList([...stack.backend.slice(0, 2), stack.hasAuth ? 'Security & Auth' : 'REST APIs']),
          dependency_codes: ['SP1-T1'],
          estimated_hours: 14,
          deliverable: `${stack.primaryBackendLabel} API skeleton with ${authSummary}`,
          acceptance_criteria: stack.hasAuth
            ? `Users can complete ${authSummary} securely and unauthorized requests return 401/403.`
            : 'Backend starts cleanly against MySQL/SQL and validates malformed payloads with 400 errors.',
        },
        {
          task_code: 'SP1-T3',
          title: `Scaffold ${stack.primaryFrontend} UI shell & routes`,
          description: `Set up ${stack.primaryFrontend} project routing for ${routeListStr}, shared API client, header navigation, and auth/error states.`,
          priority: 'HIGH',
          complexity: 'MEDIUM',
          required_skills: normalizeSkillList([stack.primaryFrontend, stack.secondaryFrontend]),
          dependency_codes: ['SP1-T1'],
          estimated_hours: 10,
          deliverable: `${stack.primaryFrontend} navigable layout shell`,
          acceptance_criteria: `Routes (${routeListStr}) render responsively on desktop and mobile with zero console errors.`,
        },
      ],
    },
  ];

  // Middle sprints: distribute the abstract's unique domain modules evenly
  const perSprint = Math.ceil(selectedModules.length / middleCount);
  let prevLastTaskCode = 'SP1-T2';

  for (let idx = 0; idx < middleCount; idx++) {
    const sprintNum = idx + 2;
    const chunk = selectedModules.slice(idx * perSprint, (idx + 1) * perSprint);
    if (chunk.length === 0) continue;

    const tasks = [];
    chunk.forEach((mod, mIdx) => {
      const tIdx = mIdx * 2 + 1;
      const apiCode = `SP${sprintNum}-T${tIdx}`;
      const uiCode = `SP${sprintNum}-T${tIdx + 1}`;
      const backendSkills = normalizeSkillList([
        ...stack.backend.slice(0, 1),
        stack.primaryDb,
        ...mod.extraSkills,
      ]);
      const frontendSkills = normalizeSkillList([
        stack.primaryFrontend,
        ...mod.extraSkills.filter((s) => /visualization|ui/i.test(s)),
        stack.secondaryFrontend,
      ]);

      tasks.push({
        task_code: apiCode,
        title: `${mod.name} — ${stack.primaryBackendLabel} API`,
        description: mod.description,
        priority: mod.priority || 'HIGH',
        complexity: mod.complexity || 'MEDIUM',
        required_skills: backendSkills,
        dependency_codes: [prevLastTaskCode],
        estimated_hours: mod.complexity === 'EXPERT' ? 18 : mod.complexity === 'HIGH' ? 14 : 10,
        deliverable: `${mod.name} REST endpoints & service tests`,
        acceptance_criteria: mod.acceptance,
      });

      tasks.push({
        task_code: uiCode,
        title: `${mod.name} — ${stack.primaryFrontend} UI`,
        description: mod.uiDescription,
        priority: mIdx === 0 ? 'HIGH' : 'MEDIUM',
        complexity: mod.complexity === 'EXPERT' ? 'HIGH' : 'MEDIUM',
        required_skills: frontendSkills,
        dependency_codes: [apiCode],
        estimated_hours: mod.complexity === 'EXPERT' ? 14 : 10,
        deliverable: `Interactive ${mod.name} views`,
        acceptance_criteria: `Users can complete ${mod.name.toLowerCase()} workflows end-to-end with live API data.`,
      });
      prevLastTaskCode = apiCode;
    });

    const shortName = (n) =>
      n
        .replace(/\s*&\s*.*$/, '')
        .replace(/\s+(Workflow|Console|Module|Service|Catalog|Dashboard|Details)$/i, '')
        .trim();

    const sprintTitle = chunk.length === 1
      ? chunk[0].name
      : chunk.length === 2
      ? `${chunk[0].name} & ${shortName(chunk[1].name)}`
      : `${shortName(chunk[0].name)}, ${shortName(chunk[1].name)} & ${shortName(chunk[2].name)}`;

    sprints.push({
      sprint_number: sprintNum,
      name: sprintTitle.length > 72 ? `${sprintTitle.slice(0, 69)}...` : sprintTitle,
      objective: `Deliver end-to-end API and ${stack.primaryFrontend} functionality for: ${chunk.map((c) => c.name).join(', ')}.`,
      duration_days: baseDays,
      deliverables: chunk.map((c) => `Working ${c.name}`),
      tasks: tasks.slice(0, 6),
    });
  }

  // Final sprint: domain-specific E2E tests, hardening & release
  const finalNum = sprints.length + 1;
  const finalDays = Math.max(5, totalDays - baseDays * sprints.length);
  // Avoid odd grammar like "user & restaurant administrators flows"
  const adminActorSingular = actorGroups[0]?.actor
    ? actorGroups[0].actor.toLowerCase().replace(/s$/i, '')
    : 'admin';

  const keyJourneys = selectedModules.slice(0, 4).map((m) => m.name.toLowerCase()).join(' → ');
  sprints.push({
    sprint_number: finalNum,
    name: `${primaryNoun.title} QA, Hardening & Release`,
    objective: `Validate ${projectName} journeys (${keyJourneys}), optimize ${stack.primaryDb} performance, and prepare deployment.`,
    duration_days: finalDays,
    deliverables: [
      `E2E test report for ${primaryNoun.plural} journeys`,
      `Security & ${stack.primaryDb} performance review`,
      `${stack.primaryBackendLabel} & ${stack.primaryFrontend} deployment guide`,
    ],
    tasks: [
      {
        task_code: `SP${finalNum}-T1`,
        title: `End-to-end testing: ${primaryNoun.title} user & ${adminActorSingular} flows`,
        description: `Verify complete flows across ${keyJourneys}, invalid inputs, edge cases, and role permissions.`,
        priority: 'CRITICAL',
        complexity: 'MEDIUM',
        required_skills: normalizeSkillList([
          pickGenericSkill(['QA Automation', 'Playwright', 'Unit Testing']),
          stack.primaryFrontend,
        ]),
        dependency_codes: [prevLastTaskCode],
        estimated_hours: 12,
        deliverable: 'Automated QA & regression report',
        acceptance_criteria: `All ${primaryNoun.plural} workflows pass verification with zero P1/P2 defects open.`,
      },
      {
        task_code: `SP${finalNum}-T2`,
        title: `Security review & ${stack.primaryDb} query tuning`,
        description: `Audit ${stack.primaryBackendLabel} endpoint authorization, input sanitization, and slow ${stack.primaryDb} queries/indexes.`,
        priority: 'HIGH',
        complexity: 'HIGH',
        required_skills: normalizeSkillList([
          'Security & Auth',
          stack.primaryDb,
          ...stack.backend.slice(0, 1),
        ]),
        dependency_codes: [prevLastTaskCode],
        estimated_hours: 10,
        deliverable: 'Security & query optimization checklist',
        acceptance_criteria: 'No unauthorized access paths or unindexed hot queries remain.',
      },
      {
        task_code: `SP${finalNum}-T3`,
        title: `Package & deploy ${projectName}`,
        description: `Configure production builds for ${stack.primaryFrontend}, ${stack.primaryBackendLabel}, and ${stack.primaryDb} environment setup docs.`,
        priority: 'MEDIUM',
        complexity: 'LOW',
        required_skills: normalizeSkillList([
          pickGenericSkill(['Docker', 'CI/CD', 'Cloud Infrastructure']),
          ...stack.backend.slice(0, 1),
        ]),
        dependency_codes: [`SP${finalNum}-T1`, `SP${finalNum}-T2`],
        estimated_hours: 8,
        deliverable: 'Deployment artifacts & runbook',
        acceptance_criteria: 'Application builds reproducibly and starts cleanly with documented env vars.',
      },
    ],
  });

  return {
    analysis: {
      objectives,
      functional_requirements: functionalRequirements,
      technical_requirements: technicalRequirements,
      major_modules: selectedModules.map(({ name, description: desc, complexity }) => ({
        name,
        description: desc,
        complexity,
      })),
      dependencies,
      development_phases: phases,
      potential_risks: risks,
    },
    sprints,
  };
}

function normalizeAndFitPlan(rawPlan, startDate, deadline, targetSprints = null) {
  const totalDays = diffDays(startDate, deadline);
  let rawSprints = Array.isArray(rawPlan?.sprints) && rawPlan.sprints.length > 0 ? rawPlan.sprints : [];

  // Safety net: if an LLM collapses a multi-week plan into 1 giant sprint, split tasks across balanced sprints
  if (rawSprints.length === 1 && Array.isArray(rawSprints[0]?.tasks) && rawSprints[0].tasks.length >= 4) {
    const desired = Math.min(
      targetSprints || computeTargetSprints(totalDays),
      Math.max(2, Math.floor(rawSprints[0].tasks.length / 2))
    );
    const allTasks = rawSprints[0].tasks;
    const perSprint = Math.ceil(allTasks.length / desired);
    const baseDays = Math.max(4, Math.round(totalDays / desired));
    const reSplit = [];
    const codeMap = new Map();
    for (let i = 0; i < desired; i++) {
      const slice = allTasks.slice(i * perSprint, (i + 1) * perSprint);
      if (slice.length === 0) continue;
      const sprintNumber = reSplit.length + 1;
      const renamedTasks = slice.map((t, idx) => {
        const newCode = `SP${sprintNumber}-T${idx + 1}`;
        if (t.task_code) codeMap.set(String(t.task_code).trim().toUpperCase(), newCode);
        return { ...t, task_code: newCode };
      });
      reSplit.push({
        sprint_number: sprintNumber,
        name: slice[0]?.title ? `${slice[0].title.slice(0, 42)}` : `Phase ${sprintNumber}`,
        objective: `Deliver: ${slice.map((t) => t.title).slice(0, 2).join(' & ')}`,
        duration_days: baseDays,
        deliverables: slice.map((t) => t.deliverable || t.title).filter(Boolean).slice(0, 3),
        tasks: renamedTasks,
      });
    }
    for (const sp of reSplit) {
      for (const tk of sp.tasks) {
        if (Array.isArray(tk.dependency_codes)) {
          tk.dependency_codes = tk.dependency_codes
            .map((d) => codeMap.get(String(d).trim().toUpperCase()) || d)
            .filter(Boolean);
        }
      }
    }
    if (reSplit.length >= 2) rawSprints = reSplit;
  }

  const validPriorities = new Set(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);
  const validComplexities = new Set(['LOW', 'MEDIUM', 'HIGH', 'EXPERT']);

  const allTaskCodes = new Set();
  const sumDuration = rawSprints.reduce((acc, s) => acc + (Number(s.duration_days) || 14), 0) || 1;
  let cursorDate = startDate;

  const sprints = rawSprints.map((s, idx) => {
    const sprintNumber = idx + 1;
    let durationDays;
    let endDate;
    if (idx === rawSprints.length - 1) {
      endDate = deadline;
      durationDays = Math.max(1, diffDays(cursorDate, deadline));
    } else {
      const proportion = (Number(s.duration_days) || 14) / sumDuration;
      durationDays = Math.max(3, Math.round(totalDays * proportion));
      endDate = addDays(cursorDate, durationDays - 1);
      if (endDate >= deadline) endDate = addDays(deadline, -1);
    }
    const sprintStart = cursorDate;
    cursorDate = addDays(endDate, 1);
    if (cursorDate > deadline) cursorDate = deadline;

    const rawTasks = Array.isArray(s.tasks) ? s.tasks : [];
    const tasks = rawTasks.map((t, tIdx) => {
      let code = String(t.task_code || `SP${sprintNumber}-T${tIdx + 1}`).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      while (allTaskCodes.has(code)) code = `${code}_${tIdx + 1}`;
      allTaskCodes.add(code);

      const priority = validPriorities.has(String(t.priority || '').toUpperCase())
        ? String(t.priority).toUpperCase()
        : 'MEDIUM';
      const complexity = validComplexities.has(String(t.complexity || '').toUpperCase())
        ? String(t.complexity).toUpperCase()
        : 'MEDIUM';
      const estimatedHours = Math.max(1, Math.min(80, Number(t.estimated_hours) || 8));
      const requiredSkills = Array.isArray(t.required_skills)
        ? t.required_skills.map((sk) => String(sk).trim()).filter(Boolean).slice(0, 6)
        : [];
      const depCodes = Array.isArray(t.dependency_codes)
        ? t.dependency_codes.map((d) => String(d).trim().toUpperCase()).filter((d) => d && d !== code)
        : [];

      return {
        task_code: code,
        title: String(t.title || `Task ${tIdx + 1}`).trim(),
        description: String(t.description || '').trim(),
        priority,
        complexity,
        required_skills: requiredSkills,
        dependency_codes: depCodes,
        estimated_hours: estimatedHours,
        due_date: endDate,
        deliverable: String(t.deliverable || '').trim(),
        acceptance_criteria: String(t.acceptance_criteria || '').trim(),
        sort_order: tIdx,
      };
    });

    return {
      sprint_number: sprintNumber,
      name: String(s.name || `Sprint ${sprintNumber}`).trim(),
      objective: String(s.objective || '').trim(),
      duration_days: durationDays,
      start_date: sprintStart,
      end_date: endDate,
      deliverables: Array.isArray(s.deliverables) ? s.deliverables.map(String).filter(Boolean) : [],
      tasks,
    };
  });

  // Strip dependencies referencing non-existent task codes
  for (const s of sprints) {
    for (const t of s.tasks) {
      t.dependency_codes = t.dependency_codes.filter((d) => allTaskCodes.has(d));
    }
  }

  const analysis = rawPlan?.analysis || {};
  return {
    analysis: {
      objectives: Array.isArray(analysis.objectives) ? analysis.objectives.map(String) : [],
      functional_requirements: Array.isArray(analysis.functional_requirements)
        ? analysis.functional_requirements.map(String)
        : [],
      technical_requirements: Array.isArray(analysis.technical_requirements)
        ? analysis.technical_requirements.map(String)
        : [],
      major_modules: Array.isArray(analysis.major_modules) ? analysis.major_modules : [],
      dependencies: Array.isArray(analysis.dependencies) ? analysis.dependencies.map(String) : [],
      development_phases: Array.isArray(analysis.development_phases) ? analysis.development_phases : [],
      potential_risks: Array.isArray(analysis.potential_risks) ? analysis.potential_risks : [],
    },
    sprints,
  };
}

async function generateSprintPlan({
  projectName,
  description,
  abstractText,
  startDate,
  deadline,
  teamSkills = [],
  targetSprints: requestedSprints = null,
}) {
  const totalDays = diffDays(startDate, deadline);
  const targetSprints = computeTargetSprints(totalDays, requestedSprints);
  const minExpectedSprints = Math.min(targetSprints, 3);
  const prompt = buildPrompt({
    projectName,
    description,
    abstractText,
    startDate,
    deadline,
    teamSkills,
    targetSprints,
  });
  const provider = resolveAutoProvider();
  let usedProvider = 'local-nlp-engine';
  let llmNote = '';
  let rawPlan = null;

  const tryExternal = async (name, fn) => {
    try {
      const out = await fn(prompt);
      let result = out?.parsed || out;
      const modelUsed = out?.model ? `${name}:${out.model}` : name;
      if (!result || !Array.isArray(result.sprints) || result.sprints.length === 0) {
        throw new Error('Returned empty sprint plan');
      }

      // Retry once if the LLM returned too few sprints for the project timeline
      if (result.sprints.length < minExpectedSprints) {
        console.warn(
          `[AI Retry] ${modelUsed} returned only ${result.sprints.length} sprint(s); retrying for ${targetSprints} sprints.`
        );
        const retryPrompt = `${prompt}\n\nIMPORTANT CORRECTION: Your previous response only included ${result.sprints.length} sprint(s). That is too few. You MUST return EXACTLY ${targetSprints} separate sprint objects in the "sprints" array (sprint_number 1 through ${targetSprints}), each with 3 to 5 domain-specific tasks covering all major_modules.`;
        const retryOut = await fn(retryPrompt);
        const retryResult = retryOut?.parsed || retryOut;
        if (retryResult && Array.isArray(retryResult.sprints) && retryResult.sprints.length > result.sprints.length) {
          result = retryResult;
        }
      }

      usedProvider = modelUsed;
      return result;
    } catch (err) {
      llmNote = `${name} unavailable (${err.message}); used domain-aware local NLP analyzer.`;
      console.warn('[AI Fallback]', llmNote);
      return null;
    }
  };

  if (provider === 'ollama') {
    rawPlan = await tryExternal(`ollama:${config.llm.model}`, callOllama);
  } else if (provider === 'gemini') {
    rawPlan = await tryExternal('gemini', callGemini);
  } else if (provider === 'groq') {
    rawPlan = await tryExternal('groq', (p) =>
      callOpenAICompatible(p, {
        defaultBaseUrl: 'https://api.groq.com/openai/v1',
        defaultModel: 'openai/gpt-oss-120b',
        label: 'Groq',
      })
    );
  } else if (provider === 'openai') {
    rawPlan = await tryExternal('openai', (p) =>
      callOpenAICompatible(p, {
        defaultBaseUrl: 'https://api.openai.com/v1',
        defaultModel: 'gpt-4o-mini',
        label: 'OpenAI',
      })
    );
  }

  if (!rawPlan) {
    rawPlan = runLocalAbstractAnalyzer({
      projectName,
      description,
      abstractText,
      startDate,
      deadline,
      teamSkills,
    });
    usedProvider = 'local-nlp-engine';
    if (!llmNote) {
      llmNote =
        'No external LLM_API_KEY is configured, so this plan was generated by the domain-aware local NLP analyzer. Set LLM_API_KEY (Gemini, OpenAI, or Groq) on Render for full generative LLM planning.';
    }
  }

  const normalized = normalizeAndFitPlan(rawPlan, startDate, deadline, targetSprints);
  return {
    provider: usedProvider,
    note: llmNote,
    ...normalized,
  };
}

function getAiStatus() {
  const detectedProvider = resolveAutoProvider();
  const llmActive =
    (detectedProvider === 'gemini' || detectedProvider === 'openai' || detectedProvider === 'groq') &&
    Boolean(config.llm.apiKey)
      ? true
      : detectedProvider === 'ollama' && Boolean(config.llm.baseUrl && !/localhost|127\.0\.0\.1/i.test(config.llm.baseUrl));

  return {
    configuredProvider: config.llm.provider,
    detectedProvider,
    activeMode: llmActive ? 'llm' : 'local-nlp-engine',
    model: config.llm.model,
    baseUrl: config.llm.baseUrl,
    hasApiKey: Boolean(config.llm.apiKey),
    fallbackAvailable: true,
    fallbackEngine: 'local-nlp-engine',
  };
}

module.exports = { generateSprintPlan, getAiStatus, runLocalAbstractAnalyzer };
