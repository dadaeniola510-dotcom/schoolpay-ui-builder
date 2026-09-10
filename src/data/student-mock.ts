export const student = {
  firstName: "Amara",
  lastName: "Okonkwo",
  studentId: "SPL-2026-04187",
  className: "JSS 3 Gold",
  school: "Grace Heritage Academy",
  houseSystemEnabled: true,
  house: "Emerald House",
};

export const houseLeaderboard = [
  { house: "Emerald House", points: 1840, colorVar: "var(--deep-emerald)" },
  { house: "Brass House", points: 1712, colorVar: "var(--brass-gold)" },
  { house: "Navy House", points: 1596, colorVar: "var(--ink-navy)" },
  { house: "Slate House", points: 1408, colorVar: "var(--slate)" },
];

export const subjects = [
  "Mathematics",
  "English Language",
  "Basic Science",
  "Civic Education",
  "Business Studies",
  "Agricultural Science",
];

export type Assignment = {
  id: string;
  title: string;
  subject: string;
  teacher: string;
  description: string;
  due: string;
  status: "Not started" | "In progress" | "Submitted";
};

export const assignments: Assignment[] = [
  {
    id: "ASG-1042",
    title: "Simultaneous equations worksheet",
    subject: "Mathematics",
    teacher: "Mr. Adeyemi",
    description:
      "Complete questions 1-14 on page 88. Show every working step; answers alone will not earn marks.",
    due: "2026-08-31",
    status: "In progress",
  },
  {
    id: "ASG-1043",
    title: "Formal letter to the principal",
    subject: "English Language",
    teacher: "Mrs. Balogun",
    description:
      "Write a 350-word formal letter requesting an extra library period. Mind your salutation and subscription.",
    due: "2026-09-01",
    status: "Not started",
  },
  {
    id: "ASG-1039",
    title: "Draw and label the human digestive system",
    subject: "Basic Science",
    teacher: "Mr. Nwachukwu",
    description: "Neat pencil diagram in your practical notebook, with a short note on each organ.",
    due: "2026-09-03",
    status: "Not started",
  },
  {
    id: "ASG-1031",
    title: "Ledger entries practice set",
    subject: "Business Studies",
    teacher: "Mrs. Eze",
    description: "Post the ten transactions on the handout into T-accounts and balance them off.",
    due: "2026-09-07",
    status: "Submitted",
  },
  {
    id: "ASG-1051",
    title: "Nursery bed observation log",
    subject: "Agricultural Science",
    teacher: "Mr. Danjuma",
    description: "Record germination counts for the school nursery bed every two days for one week.",
    due: "2026-09-12",
    status: "In progress",
  },
];

export type Note = {
  id: string;
  title: string;
  subject: string;
  author: string;
  pages: number;
  updated: string;
};

export const schoolNotes: Note[] = [
  {
    id: "NTE-2201",
    title: "Simultaneous Equations — full class notes",
    subject: "Mathematics",
    author: "Mr. Adeyemi",
    pages: 12,
    updated: "26 Aug 2026",
  },
  {
    id: "NTE-2198",
    title: "Summary Writing Techniques",
    subject: "English Language",
    author: "Mrs. Balogun",
    pages: 8,
    updated: "24 Aug 2026",
  },
  {
    id: "NTE-2190",
    title: "Digestion & Absorption",
    subject: "Basic Science",
    author: "Mr. Nwachukwu",
    pages: 15,
    updated: "21 Aug 2026",
  },
  {
    id: "NTE-2181",
    title: "Duties of a Responsible Citizen",
    subject: "Civic Education",
    author: "Mrs. Okoro",
    pages: 6,
    updated: "18 Aug 2026",
  },
];

export const sharedNotes: Note[] = [
  {
    id: "SHR-8801",
    title: "Algebra Foundations — curated revision pack",
    subject: "Mathematics",
    author: "SchoolPay Curated Library",
    pages: 22,
    updated: "12 Aug 2026",
  },
  {
    id: "SHR-8794",
    title: "Comprehension Passages with Answers",
    subject: "English Language",
    author: "SchoolPay Curated Library",
    pages: 30,
    updated: "09 Aug 2026",
  },
  {
    id: "SHR-8760",
    title: "Living Things & Their Habitats",
    subject: "Basic Science",
    author: "SchoolPay Curated Library",
    pages: 18,
    updated: "02 Aug 2026",
  },
  {
    id: "SHR-8712",
    title: "Introduction to Book-keeping",
    subject: "Business Studies",
    author: "SchoolPay Curated Library",
    pages: 14,
    updated: "28 Jul 2026",
  },
];

export type PastQuestionSet = {
  id: string;
  title: string;
  subject: string;
  examType: "First Term" | "Second Term" | "Third Term" | "BECE" | "Mock";
  year: number;
  questionCount: number;
  hasQuiz?: boolean;
};

export const schoolPastQuestions: PastQuestionSet[] = [
  {
    id: "PQ-5501",
    title: "Mathematics Third Term Examination",
    subject: "Mathematics",
    examType: "Third Term",
    year: 2025,
    questionCount: 40,
    hasQuiz: true,
  },
  {
    id: "PQ-5498",
    title: "English Language Mock Examination",
    subject: "English Language",
    examType: "Mock",
    year: 2025,
    questionCount: 50,
  },
  {
    id: "PQ-5471",
    title: "Basic Science First Term Examination",
    subject: "Basic Science",
    examType: "First Term",
    year: 2024,
    questionCount: 35,
  },
];

export const sharedPastQuestions: PastQuestionSet[] = [
  {
    id: "PQS-9201",
    title: "BECE Mathematics — Objective Section",
    subject: "Mathematics",
    examType: "BECE",
    year: 2024,
    questionCount: 60,
  },
  {
    id: "PQS-9188",
    title: "BECE Basic Science — Objective Section",
    subject: "Basic Science",
    examType: "BECE",
    year: 2023,
    questionCount: 60,
  },
  {
    id: "PQS-9150",
    title: "Civic Education Second Term Examination",
    subject: "Civic Education",
    examType: "Second Term",
    year: 2024,
    questionCount: 30,
  },
];

export type QuizQuestion = {
  id: number;
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation: string;
};

/** Sample interactive set attached to PQ-5501. */
export const sampleQuiz: QuizQuestion[] = [
  {
    id: 1,
    prompt: "Solve for x: 3x + 7 = 22",
    options: ["3", "5", "7", "15"],
    answerIndex: 1,
    explanation: "3x = 22 − 7 = 15, so x = 15 ÷ 3 = 5.",
  },
  {
    id: 2,
    prompt: "What is 15% of ₦4,800?",
    options: ["₦620", "₦700", "₦720", "₦760"],
    answerIndex: 2,
    explanation: "0.15 × 4,800 = 720.",
  },
  {
    id: 3,
    prompt: "The value of 2³ × 2² is:",
    options: ["2⁵", "2⁶", "4⁵", "2¹"],
    answerIndex: 0,
    explanation: "When multiplying powers of the same base, add the indices: 3 + 2 = 5.",
  },
  {
    id: 4,
    prompt: "Simplify: √144 + √25",
    options: ["13", "17", "19", "23"],
    answerIndex: 1,
    explanation: "√144 = 12 and √25 = 5, so the sum is 17.",
  },
  {
    id: 5,
    prompt: "If y = 2x − 4, what is y when x = 6?",
    options: ["6", "8", "10", "12"],
    answerIndex: 1,
    explanation: "y = 2(6) − 4 = 12 − 4 = 8.",
  },
];

export const calendarEvents = [
  { id: "EV-01", date: "31 Aug 2026", title: "Mathematics continuous assessment", tag: "Assessment" },
  { id: "EV-02", date: "04 Sep 2026", title: "Inter-house sports heats", tag: "House" },
  { id: "EV-03", date: "09 Sep 2026", title: "Science fair project submission", tag: "Deadline" },
  { id: "EV-04", date: "18 Sep 2026", title: "Mid-term break begins", tag: "Holiday" },
];

export type ChatSession = {
  id: string;
  title: string;
  when: string;
  messages: { role: "student" | "assistant"; text: string }[];
};

export const chatSessions: ChatSession[] = [
  {
    id: "SES-3301",
    title: "Simultaneous equations help",
    when: "Today",
    messages: [
      { role: "student", text: "Can you explain the elimination method simply?" },
      {
        role: "assistant",
        text: "Of course. Elimination means removing one unknown so you are left with a single equation in one unknown. Line the two equations up, then add or subtract them so one variable cancels out.",
      },
      { role: "student", text: "Show me with 2x + y = 11 and x − y = 1." },
      {
        role: "assistant",
        text: "Add the two equations: (2x + y) + (x − y) = 11 + 1, so 3x = 12 and x = 4. Put x = 4 back into x − y = 1 to get y = 3. Answer: x = 4, y = 3.",
      },
      { role: "student", text: "That makes sense. Give me one to try myself." },
      {
        role: "assistant",
        text: "Try these: 3a + b = 14 and a − b = 2. Work it out and tell me the values you get for a and b.",
      },
    ],
  },
  {
    id: "SES-3288",
    title: "Summary writing practice",
    when: "Yesterday",
    messages: [
      { role: "student", text: "How do I pick the main points in a passage?" },
      {
        role: "assistant",
        text: "Read the passage twice. On the second pass, underline the sentence that carries each paragraph's central claim — usually the first or last sentence — then rewrite those in your own words.",
      },
    ],
  },
  {
    id: "SES-3260",
    title: "Photosynthesis in plain terms",
    when: "Mon, 24 Aug",
    messages: [
      { role: "student", text: "What exactly does a leaf do with sunlight?" },
      {
        role: "assistant",
        text: "The leaf uses sunlight to join water from the roots with carbon dioxide from the air, making glucose for food and releasing oxygen as a by-product.",
      },
    ],
  },
];
