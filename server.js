const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const net = require("node:net");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
const SEED_PATH = path.join(__dirname, "seed.json");
const MAX_BODY_BYTES = 16 * 1024;

const examples = [
  {
    category: "Email",
    label: "The urgent account alert",
    subject: "Action required: your account will be suspended",
    sender: "security@account-check.example",
    body: "We detected unusual activity. Verify your password immediately using the link below to prevent your account from being closed.",
    cues: ["Unexpected urgency", "Requests your password", "Sender domain does not match the service"]
  },
  {
    category: "Email",
    label: "The delivery fee request",
    subject: "Delivery attempt failed — small fee due",
    sender: "updates@parcel-notice.example",
    body: "Your package is on hold. Pay a small redelivery fee today to receive your parcel.",
    cues: ["Unexpected payment request", "Deadline pressure", "Unfamiliar sender"]
  },
  {
    category: "Email",
    label: "The too-good-to-be-true offer",
    subject: "You have been selected for a reward",
    sender: "rewards@winner-claim.example",
    body: "Congratulations! You have won a reward. Confirm your details now to claim it.",
    cues: ["Unsolicited prize", "Asks for personal details", "Generic greeting"]
  }
];

const quizQuestions = [
  {
    question: "An email says your mailbox will close in 10 minutes unless you sign in through its link. What is the safest next step?",
    options: [
      "Use the link quickly so you do not lose access",
      "Open the service using its known app or typed-in website and check for an alert",
      "Reply and ask the sender to confirm your password"
    ],
    answer: 1,
    explanation: "Urgency is a common pressure tactic. Check your account through a trusted route instead of the message link."
  },
  {
    question: "Which is the strongest clue that a link may not belong to the brand it mentions?",
    options: [
      "The URL uses a familiar logo in the email",
      "The brand name appears only in a subdomain, before an unrelated registered domain",
      "The message was sent during business hours"
    ],
    answer: 1,
    explanation: "Read the actual registered domain from right to left. Extra words or a brand name in a subdomain do not prove the site belongs to that brand."
  },
  {
    question: "A colleague unexpectedly asks you to buy gift cards and send the codes. What should you do?",
    options: [
      "Verify the request with them through a separate, trusted channel",
      "Buy one card first to check whether the request is real",
      "Forward the codes but remove your name"
    ],
    answer: 0,
    explanation: "A separate known channel helps confirm identity without relying on a possibly compromised email or account."
  },
  {
    question: "A website shows a padlock. What does that tell you?",
    options: [
      "The site is trustworthy and safe to use",
      "The connection is encrypted; the site itself could still be fraudulent",
      "The link was checked by your email provider"
    ],
    answer: 1,
    explanation: "HTTPS protects the connection, not the site's intentions. Check the domain and context as well."
  },
  {
    question: "You receive an unexpected attachment asking you to enable macros. What is the safest response?",
    options: [
      "Enable macros if the filename looks familiar",
      "Verify the attachment with the sender through another channel; do not enable macros unexpectedly",
      "Rename the file before opening it"
    ],
    answer: 1,
    explanation: "Unexpected files and requests to enable active content are warning signs. Verify them before opening."
  }
];

const lessonCatalog = [
  {
    id: "spot-the-sender",
    title: "Spot the sender",
    summary: "Learn to check who a message really came from before trusting its request.",
    duration: "3 min",
    sections: [
      {
        heading: "Read beyond the display name",
        body: "A familiar name or logo is easy to copy. Expand the sender details and inspect the full email address, especially the domain after the @ sign."
      },
      {
        heading: "Check the domain carefully",
        body: "Look for subtle misspellings, added words, or an unrelated domain. A brand name in a display name or subdomain does not prove the message came from that organization."
      },
      {
        heading: "Verify surprising requests",
        body: "If the message is unexpected, use a known phone number, saved bookmark, or official app to contact the organization. Do not reply to the suspicious message to verify it."
      }
    ],
    questions: [
      {
        question: "An email displays your bank's name, but the sender address ends in @bank-alerts.example. What should you do?",
        options: [
          "Trust it because the display name matches",
          "Treat the sender as unverified and contact the bank through its official app or known number",
          "Reply and ask whether the email is genuine"
        ],
        answer: 1,
        explanation: "Display names can be copied. Verify an unexpected bank message through a separate, trusted channel."
      },
      {
        question: "Where should you look first to check who sent an email?",
        options: [
          "The full sender address and its domain",
          "The logo in the message",
          "The email's color and formatting"
        ],
        answer: 0,
        explanation: "The full sender address gives you more useful evidence than a logo or visual styling."
      },
      {
        question: "A coworker sends an unusual request from their familiar email account. What is safest?",
        options: [
          "Assume it is genuine because the account is familiar",
          "Forward the request to the whole team",
          "Confirm with the coworker through a separate, known channel"
        ],
        answer: 2,
        explanation: "Familiar accounts can be compromised. Verify unusual requests separately before acting."
      }
    ]
  },
  {
    id: "resist-the-rush",
    title: "Resist the rush",
    summary: "Recognize urgency, fear, and reward tactics designed to make you act without checking.",
    duration: "3 min",
    sections: [
      {
        heading: "Notice pressure tactics",
        body: "Threats of account closure, tiny deadlines, and unexpected prizes can trigger fast decisions. The pressure itself is a reason to pause."
      },
      {
        heading: "Take a separate route",
        body: "Do not use links or phone numbers supplied in a surprising message. Open the service through its official app or a saved address, then check for the claimed issue."
      },
      {
        heading: "Slow down unusual payments",
        body: "Requests for gift cards, cryptocurrency, wire transfers, or secrecy are warning signs—even when a message appears to come from someone you know."
      }
    ],
    questions: [
      {
        question: "A message says your account will close in five minutes unless you sign in. What is the safest response?",
        options: [
          "Use the link quickly to avoid losing access",
          "Open the official app or type the known website address yourself",
          "Send your password by reply"
        ],
        answer: 1,
        explanation: "A trusted route lets you check your account without relying on a pressured message link."
      },
      {
        question: "Your manager unexpectedly asks you to buy gift cards and send the codes. What should you do?",
        options: [
          "Verify the request using a separate, known contact method",
          "Buy one card first to test the request",
          "Send the codes but keep the receipts"
        ],
        answer: 0,
        explanation: "Gift cards and urgent requests are common impersonation tactics. Verify independently before spending or sharing codes."
      },
      {
        question: "Which is a useful response to a message offering an unexpected prize?",
        options: [
          "Share your details so you can claim it",
          "Pay a small fee to unlock the reward",
          "Treat it as unverified and avoid its links or payment requests"
        ],
        answer: 2,
        explanation: "Unsolicited prizes can be used to collect information or money. Do not follow the message's instructions."
      }
    ]
  },
  {
    id: "check-before-you-click",
    title: "Check before you click",
    summary: "Read URLs carefully and understand what HTTPS can—and cannot—tell you.",
    duration: "4 min",
    sections: [
      {
        heading: "Find the real domain",
        body: "Read the hostname from right to left and identify the registered domain. In accounts.example.attacker.test, the site belongs to attacker.test—not example."
      },
      {
        heading: "Treat HTTPS as one signal",
        body: "HTTPS encrypts the connection between your browser and a site. It does not prove the site is honest or belongs to the brand it mentions."
      },
      {
        heading: "Avoid unexpected downloads",
        body: "Do not open surprising attachments or enable macros because a message asks you to. Confirm the file with its sender through a separate channel."
      }
    ],
    questions: [
      {
        question: "A URL begins https://brand.example.attacker.test. Which domain controls the site?",
        options: [
          "brand.example",
          "attacker.test",
          "HTTPS means no one controls it"
        ],
        answer: 1,
        explanation: "The final hostname labels identify attacker.test as the domain; earlier text can be an untrusted subdomain."
      },
      {
        question: "What does the padlock or HTTPS indicator establish?",
        options: [
          "The connection is encrypted, but the site could still be fraudulent",
          "The organization has been verified as trustworthy",
          "The link was checked for malware"
        ],
        answer: 0,
        explanation: "HTTPS protects the connection, not the site's intentions or legitimacy."
      },
      {
        question: "An unexpected attachment says to enable macros to view an invoice. What is safest?",
        options: [
          "Enable them if the sender's name looks familiar",
          "Rename the file and open it",
          "Do not enable macros; verify the attachment through a separate channel"
        ],
        answer: 2,
        explanation: "Unexpected active content can be dangerous. Verify the file independently and do not enable macros unexpectedly."
      }
    ]
  }
];

function publicLesson(lesson) {
  return {
    id: lesson.id,
    title: lesson.title,
    summary: lesson.summary,
    duration: lesson.duration,
    sections: lesson.sections,
    questions: lesson.questions.map(({ question, options }) => ({ question, options }))
  };
}

function ensureDatabase() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    writeDatabase(readSeedDatabase());
  }
}

function readSeedDatabase() {
  let seed;
  try {
    seed = JSON.parse(fs.readFileSync(SEED_PATH, "utf8"));
  } catch (error) {
    throw new Error(`Could not load seed data: ${error.message}`);
  }

  if (!seed || !Array.isArray(seed.analyses) || !Array.isArray(seed.quizzes)) {
    throw new Error("Seed data must contain analyses and quizzes arrays.");
  }
  if (seed.analyses.length > 200 || seed.quizzes.length > 200) {
    throw new Error("Seed data cannot contain more than 200 analyses or quizzes.");
  }

  const text = (value, field, limit) => {
    if (typeof value !== "string" || !value.trim() || value.length > limit) {
      throw new Error(`Seed data contains an invalid ${field}.`);
    }
    return value.trim();
  };
  const timestamp = (value) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error("Seed data contains an invalid timestamp.");
    return date.toISOString();
  };

  const analyses = seed.analyses.map((record, index) => {
    const field = `analysis at index ${index}`;
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      throw new Error(`Seed data contains an invalid ${field}.`);
    }
    const kind = record.kind;
    if (!["url", "email"].includes(kind)) throw new Error(`Seed data contains an invalid ${field} kind.`);
    let input = text(record.input, `${field} input`, kind === "url" ? 2048 : 200);
    if (kind === "url") {
      let parsed;
      try {
        parsed = new URL(input);
      } catch {
        throw new Error(`Seed data contains an invalid ${field} URL.`);
      }
      if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
        throw new Error(`Seed data contains an unsupported ${field} URL.`);
      }
      input = parsed.origin;
    }
    if (!Number.isInteger(record.score) || record.score < 0 || record.score > 100) {
      throw new Error(`Seed data contains an invalid ${field} score.`);
    }
    if (!["lower-risk", "caution", "suspicious"].includes(record.verdict)) {
      throw new Error(`Seed data contains an invalid ${field} verdict.`);
    }
    if (!Array.isArray(record.indicators) || record.indicators.length > 20) {
      throw new Error(`Seed data contains invalid ${field} indicators.`);
    }
    return {
      id: text(record.id, `${field} ID`, 128),
      kind,
      input,
      ...(kind === "email" ? { sender: text(record.sender, `${field} sender`, 254) } : {}),
      score: record.score,
      verdict: record.verdict,
      indicators: record.indicators.map((indicator) => text(indicator, `${field} indicator`, 500)),
      recommendation: text(record.recommendation, `${field} recommendation`, 2000),
      createdAt: timestamp(record.createdAt)
    };
  });

  const quizzes = seed.quizzes.map((quiz, index) => {
    const field = `quiz at index ${index}`;
    if (!quiz || typeof quiz !== "object" || Array.isArray(quiz)) {
      throw new Error(`Seed data contains an invalid ${field}.`);
    }
    if (!Number.isInteger(quiz.total) || quiz.total < 1 || quiz.total > 50
      || !Number.isInteger(quiz.correct) || quiz.correct < 0 || quiz.correct > quiz.total
      || !Number.isInteger(quiz.score) || quiz.score !== Math.round((quiz.correct / quiz.total) * 100)
      || !Array.isArray(quiz.answers) || quiz.answers.length !== quiz.total) {
      throw new Error(`Seed data contains an invalid ${field} score or answers.`);
    }
    const answers = quiz.answers.map((answer) => {
      if (!answer || typeof answer !== "object" || Array.isArray(answer)
        || !Number.isInteger(answer.selected) || answer.selected < 0 || answer.selected > 2
        || !Number.isInteger(answer.correct) || answer.correct < 0 || answer.correct > 2
        || typeof answer.isCorrect !== "boolean"
        || answer.isCorrect !== (answer.selected === answer.correct)) {
        throw new Error(`Seed data contains an invalid answer in ${field}.`);
      }
      return {
        selected: answer.selected,
        correct: answer.correct,
        isCorrect: answer.isCorrect,
        explanation: text(answer.explanation, `${field} explanation`, 1000)
      };
    });
    if (answers.filter((answer) => answer.isCorrect).length !== quiz.correct) {
      throw new Error(`Seed data contains an inconsistent ${field} score.`);
    }
    return {
      id: text(quiz.id, `${field} ID`, 128),
      score: quiz.score,
      correct: quiz.correct,
      total: quiz.total,
      answers,
      createdAt: timestamp(quiz.createdAt)
    };
  });

  return { analyses, quizzes, lessonCompletions: [] };
}

function readDatabase() {
  ensureDatabase();
  try {
    const database = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
    return {
      analyses: Array.isArray(database.analyses) ? database.analyses : [],
      quizzes: Array.isArray(database.quizzes) ? database.quizzes : [],
      lessonCompletions: Array.isArray(database.lessonCompletions) ? database.lessonCompletions : []
    };
  } catch (error) {
    throw new Error(`Could not read the activity database: ${error.message}`);
  }
}

function writeDatabase(database) {
  const temporaryPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(temporaryPath, JSON.stringify(database, null, 2));
  fs.renameSync(temporaryPath, DB_PATH);
}

function saveAnalysis(result) {
  const database = readDatabase();
  const storedResult = { ...result };
  if (storedResult.kind === "url") {
    storedResult.input = new URL(storedResult.input).origin;
  }
  database.analyses.unshift(storedResult);
  database.analyses = database.analyses.slice(0, 200);
  writeDatabase(database);
}

function normalizeText(value, fieldName, limit) {
  if (typeof value !== "string" || !value.trim()) {
    throw new InputError(`${fieldName} is required.`);
  }
  const normalized = value.trim();
  if (normalized.length > limit) {
    throw new InputError(`${fieldName} must be ${limit} characters or fewer.`);
  }
  return normalized;
}

class InputError extends Error {}

function requireObject(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new InputError("Request body must be a JSON object.");
  }
  return input;
}

function analyzeUrl(input) {
  const original = normalizeText(input, "URL", 2048);
  let parsed;
  try {
    parsed = new URL(original);
  } catch {
    throw new InputError("Enter a complete URL, including https:// or http://.");
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new InputError("Only http:// and https:// links can be checked.");
  }
  if (parsed.username || parsed.password) {
    throw new InputError("Links containing a username or password are not accepted.");
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (!hostname) throw new InputError("The URL must include a hostname.");

  const indicators = [];
  let score = 0;
  const add = (points, message) => {
    score += points;
    indicators.push(message);
  };

  if (parsed.protocol !== "https:") add(15, "The link does not use HTTPS.");
  if (net.isIP(hostname.replace(/^\[|\]$/g, ""))) {
    add(30, "The link uses an IP address instead of a domain name.");
  }
  if (hostname.startsWith("xn--") || hostname.split(".").some((part) => part.startsWith("xn--"))) {
    add(25, "The domain contains an internationalized (punycode) label.");
  }
  if (hostname.split(".").length > 4) add(12, "The hostname has an unusually large number of subdomains.");
  if (hostname.length > 55) add(10, "The hostname is unusually long.");
  if (parsed.href.length > 120) add(10, "The full link is unusually long.");
  if (parsed.port && !["80", "443"].includes(parsed.port)) add(10, "The link uses a non-standard port.");
  if (/%(?:[0-9a-f]{2})/i.test(parsed.pathname + parsed.search)) {
    add(8, "The path or query includes encoded characters that deserve a closer look.");
  }
  if (/(login|verify|secure|account|password|billing|wallet|support|update)/i.test(parsed.hostname)) {
    add(12, "The hostname uses words often seen in account or verification lures.");
  }
  if (/(login|verify|password|urgent|gift|free|invoice|payment|suspend|confirm)/i.test(parsed.pathname + parsed.search)) {
    add(8, "The path or query uses words commonly used to create urgency or request account action.");
  }
  if (/\.(zip|mov|top|click|work|country|gq|tk)$/i.test(hostname)) {
    add(12, "The domain uses a top-level domain often associated with abusive links.");
  }
  if (hostname.split(".").some((part) => part.length >= 18 && /[0-9]/.test(part))) {
    add(10, "A long domain label containing numbers may be impersonating a trusted site.");
  }

  const boundedScore = Math.min(score, 100);
  const verdict = boundedScore >= 35 ? "suspicious" : boundedScore >= 15 ? "caution" : "lower-risk";
  if (indicators.length === 0) indicators.push("No common warning signs were detected by these basic checks.");

  return {
    id: cryptoId(),
    kind: "url",
    input: original,
    score: boundedScore,
    verdict,
    indicators,
    recommendation: verdict === "suspicious"
      ? "Avoid opening this link. If it claims to be from a service you use, visit that service through its official app or a saved address."
      : verdict === "caution"
        ? "Pause before opening it. Verify the sender and domain through a separate, trusted channel."
        : "No common warning signs were detected, but this is not a guarantee of safety. Check the sender and destination before proceeding.",
    createdAt: new Date().toISOString()
  };
}

function analyzeEmail(input) {
  const subject = normalizeText(input && input.subject, "Subject", 200);
  const sender = normalizeText(input && input.sender, "Sender", 254);
  const body = normalizeText(input && input.body, "Message body", 8000);
  const combined = `${subject} ${body}`;
  const indicators = [];
  let score = 0;
  const add = (points, message) => {
    score += points;
    indicators.push(message);
  };

  if (/(urgent|immediately|within \d+ (minute|hour)|act now|final notice|suspend|close your account|expires today)/i.test(combined)) {
    add(20, "The message uses urgency or threatens account consequences.");
  }
  if (/(password|passcode|one[- ]time code|verification code|social security|bank details|credit card)/i.test(combined)) {
    add(22, "The message mentions sensitive credentials or financial information.");
  }
  if (/(gift card|wire transfer|crypto|bitcoin|payment|pay now|fee due|invoice)/i.test(combined)) {
    add(18, "The message requests payment or an unusual transfer.");
  }
  if (/(click here|verify your account|confirm your details|sign in|log in|claim your|open the attachment)/i.test(combined)) {
    add(15, "The message encourages you to click, sign in, or provide details.");
  }
  if (/^(dear (customer|user|member)|hello (there|user)|dear sir or madam)/i.test(body.trim())) {
    add(8, "The greeting is generic rather than personalized.");
  }
  if (/(won|winner|congratulations|reward|prize|selected)/i.test(subject)) {
    add(12, "The subject uses an unsolicited reward or prize lure.");
  }
  if ((body.match(/https?:\/\//gi) || []).length > 1) {
    add(8, "The message contains multiple links; check each destination independently.");
  }
  if (!sender.includes("@") || /@(gmail|yahoo|outlook|hotmail)\./i.test(sender)) {
    add(8, "The sender uses a generic mailbox or does not look like an organizational address.");
  }
  if (indicators.length === 0) indicators.push("No common phishing patterns were detected in the supplied text.");

  const boundedScore = Math.min(score, 100);
  const verdict = boundedScore >= 40 ? "suspicious" : boundedScore >= 18 ? "caution" : "lower-risk";
  return {
    id: cryptoId(),
    kind: "email",
    input: subject,
    sender,
    score: boundedScore,
    verdict,
    indicators,
    recommendation: verdict === "suspicious"
      ? "Do not click links, open unexpected attachments, or share information. Verify the request using a separate, known contact method."
      : verdict === "caution"
        ? "Treat this message carefully. Verify unexpected requests independently before taking action."
        : "No common patterns were detected, but automated checks cannot establish that a message is genuine.",
    createdAt: new Date().toISOString()
  };
}

function cryptoId() {
  return require("node:crypto").randomUUID();
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(value));
}

function csvCell(value) {
  let text = String(value == null ? "" : value);
  if (/^[\u0000-\u0020\uFEFF]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function historyCsv(items) {
  const rows = [
    ["Date", "Type", "Activity", "Sender", "Result", "Score", "Details"],
    ...items.map((item) => [
      item.createdAt,
      item.kind,
      item.label,
      item.sender,
      item.result,
      `${item.score}/100`,
      item.details.join(" | ")
    ])
  ];
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    let bytes = 0;
    let tooLarge = false;
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      if (tooLarge) return;
      bytes += Buffer.byteLength(chunk);
      if (bytes > MAX_BODY_BYTES) {
        tooLarge = true;
        body = "";
        return;
      }
      body += chunk;
    });
    request.on("end", () => {
      if (tooLarge) {
        reject(new InputError("Request body is too large."));
        return;
      }
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new InputError("Request body must be valid JSON."));
      }
    });
    request.on("error", reject);
  });
}

function dashboardData() {
  const database = readDatabase();
  const latestQuiz = database.quizzes[0] || null;
  const quizzesCompleted = database.quizzes.length;
  const bestScore = database.quizzes.reduce((best, quiz) => Math.max(best, quiz.score), 0);
  return {
    stats: {
      linksChecked: database.analyses.filter((item) => item.kind === "url").length,
      emailsReviewed: database.analyses.filter((item) => item.kind === "email").length,
      quizzesCompleted,
      lessonsCompleted: new Set(database.lessonCompletions.map((item) => item.lessonId)).size,
      bestScore
    },
    latestQuiz,
    recentActivity: database.analyses.slice(0, 5).map((item) => ({
      kind: item.kind,
      label: item.kind === "url" ? item.input : item.input,
      verdict: item.verdict,
      createdAt: item.createdAt
    }))
  };
}

function historyData(type, query) {
  if (!["all", "url", "email", "quiz", "lesson"].includes(type)) {
    throw new InputError("Choose a valid activity type.");
  }
  if (query.length > 100) {
    throw new InputError("Search text must be 100 characters or fewer.");
  }

  const database = readDatabase();
  const entries = [
    ...database.analyses.map((item) => ({
      id: item.id,
      kind: item.kind,
      label: item.input,
      sender: item.sender || "",
      result: item.verdict,
      score: item.score,
      details: item.indicators,
      createdAt: item.createdAt
    })),
    ...database.quizzes.map((item) => ({
      id: item.id,
      kind: "quiz",
      label: "Awareness quiz",
      sender: "",
      result: `${item.correct} of ${item.total} correct`,
      score: item.score,
      details: item.answers.map((answer) => answer.explanation),
      createdAt: item.createdAt
    })),
    ...database.lessonCompletions.map((item) => ({
      id: item.id,
      kind: "lesson",
      label: item.lessonTitle,
      sender: "",
      result: `${item.correct} of ${item.total} correct`,
      score: item.score,
      details: item.answers.map((answer) => answer.explanation),
      createdAt: item.createdAt
    }))
  ].sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt));

  const normalizedQuery = query.trim().toLowerCase();
  const filteredEntries = entries.filter((item) => {
    if (type !== "all" && item.kind !== type) return false;
    if (!normalizedQuery) return true;
    const searchable = [
      item.kind,
      item.label,
      item.sender,
      item.result,
      `${item.score}/100`,
      ...item.details
    ].join(" ").toLowerCase();
    return searchable.includes(normalizedQuery);
  });

  return { total: filteredEntries.length, items: filteredEntries };
}

async function handleApi(request, response, url) {
  if (request.method === "GET" && url.pathname === "/api/history.csv") {
    const { items } = historyData(
      url.searchParams.get("type") || "all",
      url.searchParams.get("q") || ""
    );
    const filename = `signal-activity-${new Date().toISOString().slice(0, 10)}.csv`;
    response.writeHead(200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    return response.end(historyCsv(items));
  }
  if (request.method === "GET" && url.pathname === "/api/dashboard") {
    return sendJson(response, 200, dashboardData());
  }
  if (request.method === "GET" && url.pathname === "/api/history") {
    return sendJson(response, 200, historyData(
      url.searchParams.get("type") || "all",
      url.searchParams.get("q") || ""
    ));
  }
  if (request.method === "GET" && url.pathname === "/api/examples") {
    return sendJson(response, 200, examples);
  }
  if (request.method === "GET" && url.pathname === "/api/quiz") {
    return sendJson(response, 200, quizQuestions.map(({ question, options }) => ({ question, options })));
  }
  if (request.method === "GET" && url.pathname === "/api/lessons") {
    const database = readDatabase();
    const progress = {};
    database.lessonCompletions.forEach((completion) => {
      const current = progress[completion.lessonId] || { attempts: 0, bestScore: 0, lastCompletedAt: "" };
      progress[completion.lessonId] = {
        attempts: current.attempts + 1,
        bestScore: Math.max(current.bestScore, completion.score),
        lastCompletedAt: completion.createdAt > current.lastCompletedAt ? completion.createdAt : current.lastCompletedAt
      };
    });
    return sendJson(response, 200, {
      lessons: lessonCatalog.map(publicLesson),
      progress
    });
  }
  if (request.method === "POST" && url.pathname === "/api/lessons/complete") {
    const input = requireObject(await readJson(request));
    const lesson = lessonCatalog.find((item) => item.id === input.lessonId);
    if (!lesson) throw new InputError("Choose a valid lesson.");
    if (!Array.isArray(input.answers) || input.answers.length !== lesson.questions.length) {
      throw new InputError("Submit one answer for each lesson question.");
    }
    if (!input.answers.every((answer) => Number.isInteger(answer) && answer >= 0 && answer < 3)) {
      throw new InputError("Each lesson answer must be a valid option.");
    }
    const answers = lesson.questions.map((question, index) => ({
      selected: input.answers[index],
      correct: question.answer,
      isCorrect: input.answers[index] === question.answer,
      explanation: question.explanation
    }));
    const correct = answers.filter((answer) => answer.isCorrect).length;
    const result = {
      id: cryptoId(),
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      score: Math.round((correct / lesson.questions.length) * 100),
      correct,
      total: lesson.questions.length,
      answers,
      createdAt: new Date().toISOString()
    };
    const database = readDatabase();
    database.lessonCompletions.unshift(result);
    database.lessonCompletions = database.lessonCompletions.slice(0, 200);
    writeDatabase(database);
    return sendJson(response, 200, result);
  }
  if (request.method === "POST" && url.pathname === "/api/analyze/url") {
    const input = requireObject(await readJson(request));
    const result = analyzeUrl(input.url);
    saveAnalysis(result);
    return sendJson(response, 200, result);
  }
  if (request.method === "POST" && url.pathname === "/api/analyze/email") {
    const input = requireObject(await readJson(request));
    const result = analyzeEmail(input);
    saveAnalysis(result);
    return sendJson(response, 200, result);
  }
  if (request.method === "POST" && url.pathname === "/api/quiz/submit") {
    const input = requireObject(await readJson(request));
    if (!Array.isArray(input.answers) || input.answers.length !== quizQuestions.length) {
      throw new InputError("Submit one answer for each quiz question.");
    }
    if (!input.answers.every((answer) => Number.isInteger(answer) && answer >= 0 && answer <= 2)) {
      throw new InputError("Each quiz answer must be a valid option.");
    }
    const correct = input.answers.reduce((total, answer, index) => total + (answer === quizQuestions[index].answer ? 1 : 0), 0);
    const result = {
      id: cryptoId(),
      score: Math.round((correct / quizQuestions.length) * 100),
      correct,
      total: quizQuestions.length,
      answers: quizQuestions.map((question, index) => ({
        selected: input.answers[index],
        correct: question.answer,
        isCorrect: input.answers[index] === question.answer,
        explanation: question.explanation
      })),
      createdAt: new Date().toISOString()
    };
    const database = readDatabase();
    database.quizzes.unshift(result);
    database.quizzes = database.quizzes.slice(0, 200);
    writeDatabase(database);
    return sendJson(response, 200, result);
  }
  sendJson(response, 404, { error: "That API route was not found." });
}

function serveStatic(response, url) {
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return sendJson(response, 400, { error: "Invalid URL path." });
  }
  if (pathname === "/") pathname = "/index.html";

  const filePath = path.resolve(PUBLIC_DIR, `.${pathname}`);
  if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`)) {
    return sendJson(response, 403, { error: "Forbidden." });
  }
  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return response.end("Not found");
    }
    const extension = path.extname(filePath).toLowerCase();
    const contentTypes = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".svg": "image/svg+xml"
    };
    response.writeHead(200, {
      "Content-Type": contentTypes[extension] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"
    });
    response.end(content);
  });
}

const server = http.createServer(async (request, response) => {
  try {
    const requestUrl = new URL(request.url, "http://localhost");
    if (requestUrl.pathname.startsWith("/api/")) {
      await handleApi(request, response, requestUrl);
    } else if (request.method === "GET" || request.method === "HEAD") {
      serveStatic(response, requestUrl);
    } else {
      sendJson(response, 405, { error: "Method not allowed." });
    }
  } catch (error) {
    if (response.destroyed || response.headersSent) return;
    if (error instanceof InputError) {
      sendJson(response, 400, { error: error.message });
    } else {
      console.error(error);
      sendJson(response, 500, { error: "The request could not be completed." });
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Phishing Awareness Platform running at http://${HOST}:${PORT}`);
});
