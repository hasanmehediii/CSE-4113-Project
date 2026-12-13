export const repository = "https://github.com/hasanmehediii/CSE-4113-Project";

export const sections = {
  architecture: ["Architecture", "সিস্টেমের স্থাপত্য"],
  features: ["Features", "সুবিধাসমূহ"],
  workflow: ["Incident workflow", "সমস্যা সমাধানের ধাপ"],
  predictions: ["Maps and predictions", "মানচিত্র ও পূর্বাভাস"],
  roadmap: ["What’s next", "পরবর্তী পরিকল্পনা"],
  team: ["Team", "দল"],
  development: ["Development", "ডেভেলপমেন্ট"],
} as const;

export const architecture = {
  frontend: {
    title: ["Next.js frontend", "Next.js ফ্রন্টএন্ড"],
    description: [
      "Residents, workers and the mayor use React workspaces. Leaflet loads OpenStreetMap tiles in the browser.",
      "বাসিন্দা, কর্মী ও মেয়র React-এর কর্মক্ষেত্র ব্যবহার করেন। Leaflet ব্রাউজারে OpenStreetMap-এর টাইল লোড করে।",
    ],
  },
  api: {
    title: ["FastAPI civic API", "FastAPI সিভিক API"],
    responsibilities: [
      ["Account sessions, role checks and CSRF protection", "অ্যাকাউন্ট সেশন, ভূমিকা যাচাই ও CSRF সুরক্ষা"],
      ["Incident grouping, verification and work assignments", "একই ঘটনার অভিযোগ একত্র করা, যাচাই ও কাজ বরাদ্দ"],
      ["Map data, notifications and evidence uploads", "মানচিত্রের তথ্য, বিজ্ঞপ্তি ও প্রমাণ আপলোড"],
    ],
  },
  dependencies: [
    [["PostgreSQL", "PostgreSQL"], ["Accounts, sessions, incidents and assignments. Spherical distance queries power nearby searches.", "অ্যাকাউন্ট, সেশন, ঘটনা ও কাজের বরাদ্দ রাখে। গোলীয় দূরত্ব হিসাব করে কাছের অভিযোগ খোঁজে।"]],
    [["Redis", "Redis"], ["Request rate limits and short-lived Google sign-in nonces.", "অনুরোধের হার সীমিত করে ও Google লগইনের স্বল্পমেয়াদি নন্স রাখে।"]],
    [["Media storage", "মিডিয়া স্টোরেজ"], ["Stores uploaded evidence photos and voice recordings on a persistent volume.", "স্থায়ী ভলিউমে প্রমাণের ছবি ও ভয়েস রেকর্ডিং রাখে।"]],
    [["ML service", "মেশিন লার্নিং সেবা"], ["Serves road-risk predictions and uses Whisper to transcribe voice complaints.", "রাস্তার ঝুঁকির পূর্বাভাস দেয় এবং Whisper দিয়ে ভয়েস অভিযোগ লেখায় রূপান্তর করে।"]],
    [["Open-Meteo", "Open-Meteo"], ["Supplies rainfall data for current road-risk estimates.", "রাস্তার বর্তমান ঝুঁকি অনুমানের জন্য বৃষ্টিপাতের তথ্য দেয়।"]],
    [["Account providers", "অ্যাকাউন্ট সেবা"], ["SMTP sends verification and recovery emails. Google sign-in is optional.", "SMTP যাচাই ও অ্যাকাউন্ট পুনরুদ্ধারের ইমেইল পাঠায়। Google লগইন ঐচ্ছিক।"]],
  ],
  pipelines: [
    {
      title: ["Complaint classification", "অভিযোগের শ্রেণিবিন্যাস"],
      stages: [
        [["PostgreSQL jobs", "PostgreSQL জব"], ["The API queues new complaints for classification.", "API নতুন অভিযোগ শ্রেণিবিন্যাসের জন্য সারিতে যোগ করে।"]],
        [["Classification worker", "শ্রেণিবিন্যাস কর্মী"], ["Picks up jobs, retries transient failures and saves results to PostgreSQL.", "জব নেয়, সাময়িক ত্রুটিতে আবার চেষ্টা করে এবং ফল PostgreSQL-এ রাখে।"]],
        [["ML classifier", "ML শ্রেণিবিন্যাস মডেল"], ["Returns a suggested category and confidence score.", "প্রস্তাবিত শ্রেণি ও আস্থার স্কোর ফেরত দেয়।"]],
      ],
    },
    {
      title: ["Event projection", "ইভেন্টের প্রতিলিপি"],
      stages: [
        [["PostgreSQL outbox", "PostgreSQL আউটবক্স"], ["The API records events alongside the changes that created them.", "API মূল পরিবর্তনের সঙ্গে সংশ্লিষ্ট ইভেন্ট সংরক্ষণ করে।"]],
        [["Projection worker", "ইভেন্ট প্রতিলিপির কর্মী"], ["Copies pending events and marks successful deliveries.", "অপেক্ষমাণ ইভেন্ট কপি করে এবং সফলভাবে পাঠানো ইভেন্ট চিহ্নিত করে।"]],
        [["MongoDB", "MongoDB"], ["Stores civic events and road observations for event history.", "ইভেন্টের ইতিহাসের জন্য নাগরিক কার্যক্রম ও রাস্তার পর্যবেক্ষণ সংরক্ষণ করে।"]],
      ],
    },
  ],
} as const;

export const features = [
  {
    title: ["Public map and report search", "সবার জন্য মানচিত্র ও প্রতিবেদন অনুসন্ধান"],
    description: [
      "Browse reports, road observations and selected Dhaka corridors. Filter by road condition or search by street, area, category and report status.",
      "প্রতিবেদন, রাস্তার পর্যবেক্ষণ ও ঢাকার নির্বাচিত প্রধান সড়ক দেখুন। রাস্তার অবস্থা অনুযায়ী ফিল্টার করুন বা রাস্তা, এলাকা, শ্রেণি ও প্রতিবেদনের অবস্থা ধরে খুঁজুন।",
    ],
  },
  {
    title: ["Reporting and contributions", "প্রতিবেদন ও অবদান"],
    description: [
      "Verified residents can report drainage issues or update a road’s condition. Reports can include a map pin, GPS or manual coordinates, an address and photos. The contributions page tracks submissions and points.",
      "যাচাইকৃত বাসিন্দারা ড্রেনেজ সমস্যা জানাতে ও রাস্তার অবস্থা হালনাগাদ করতে পারেন। মানচিত্রে পিন, জিপিএস বা নিজে দেওয়া স্থানাঙ্ক, ঠিকানা এবং ছবি যোগ করা যায়। অবদানের পাতায় জমা দেওয়া প্রতিবেদন ও পয়েন্ট দেখা যায়।",
    ],
  },
  {
    title: ["Worker workspace", "সেবাকর্মীর কর্মক্ষেত্র"],
    description: [
      "Apply for a worker account and receive approval from the mayor. Approved workers can share availability and location, view assignments, and submit work summaries and evidence.",
      "সেবাকর্মী হতে আবেদন করুন এবং মেয়রের অনুমোদন নিন। অনুমোদিত কর্মীরা কাজের জন্য প্রস্তুত থাকার সময় ও অবস্থান জানাতে, বরাদ্দ করা কাজ দেখতে এবং কাজের বিবরণ ও প্রমাণ জমা দিতে পারেন।",
    ],
  },
  {
    title: ["Mayor workspace", "মেয়রের কর্মক্ষেত্র"],
    description: [
      "Review worker applications, coordinate assignments and reassignments, handle disputed reports and completions, manage users and road records, and review summaries by status, area and category.",
      "সেবাকর্মীর আবেদন যাচাই, কাজ বরাদ্দ ও পুনর্বণ্টন, বিতর্কিত প্রতিবেদন ও সমাপ্ত কাজ পর্যালোচনা, ব্যবহারকারী ও রাস্তার তথ্য পরিচালনা এবং অবস্থা, এলাকা ও শ্রেণি অনুযায়ী সারসংক্ষেপ দেখা যায়।",
    ],
  },
  {
    title: ["Accounts and accessibility", "অ্যাকাউন্ট ও ব্যবহারসুবিধা"],
    description: [
      "Register and verify your email, sign in with a password or configured Google sign-in, recover your account, and manage active sessions. The interface supports Bangla, English, and light and dark themes.",
      "অ্যাকাউন্ট খুলে ইমেইল যাচাই করুন, পাসওয়ার্ড বা চালু থাকলে Google দিয়ে লগইন করুন, অ্যাকাউন্ট পুনরুদ্ধার করুন এবং সক্রিয় সেশন পরিচালনা করুন। বাংলা ও ইংরেজির পাশাপাশি লাইট ও ডার্ক থিম রয়েছে।",
    ],
  },
] as const;

export const workflow = [
  {
    title: ["Report and group", "প্রতিবেদন ও একই সমস্যা শনাক্তকরণ"],
    description: [
      "Complaints of the same category can join an active incident within 80 metres when it has recent activity within 24 hours. Different known road IDs stay separate. Reporters can choose between possible matches or start a separate incident. Each submission keeps its original evidence.",
      "একই শ্রেণির অভিযোগ সক্রিয় ঘটনার ৮০ মিটারের মধ্যে হলে এবং গত ২৪ ঘণ্টায় সেই ঘটনায় কার্যক্রম থাকলে একসঙ্গে যুক্ত হতে পারে। ভিন্ন পরিচিত রাস্তার অভিযোগ আলাদা থাকে। একাধিক মিল পেলে অভিযোগকারী বেছে নিতে বা আলাদা ঘটনা তৈরি করতে পারেন। প্রতিটি অভিযোগের মূল প্রমাণ সংরক্ষিত থাকে।",
    ],
  },
  {
    title: ["Verify and assign", "যাচাই ও কাজ বরাদ্দ"],
    description: [
      "Five verified residents or three approved workers can verify an incident. Each reporter earns one point per verified incident. One shared assignment follows the incident, with an assignment history if the work is reassigned.",
      "পাঁচজন যাচাইকৃত বাসিন্দা বা তিনজন অনুমোদিত সেবাকর্মীর সমর্থনে একটি ঘটনা যাচাই হয়। যাচাইকৃত প্রতিটি ঘটনায় প্রত্যেক অভিযোগকারী এক পয়েন্ট পান। একই ঘটনার জন্য একটি কাজ বরাদ্দ হয়, এবং কাজটি পুনর্বণ্টন করা হলে তার ইতিহাস থাকে।",
    ],
  },
  {
    title: ["Complete and confirm", "কাজ শেষ ও নিশ্চিতকরণ"],
    description: [
      "The assigned worker submits completion evidence. Five distinct verified residents can confirm the completed work. Five resident dislikes send an incident to the mayor for moderation.",
      "দায়িত্বপ্রাপ্ত কর্মী কাজ সম্পন্ন করার প্রমাণ জমা দেন। পাঁচজন স্বতন্ত্র যাচাইকৃত বাসিন্দা কাজটি শেষ হয়েছে বলে নিশ্চিত করতে পারেন। পাঁচজন বাসিন্দার অসম্মতি পেলে ঘটনাটি মেয়রের পর্যালোচনায় যায়।",
    ],
  },
] as const;

export const mapSources = [
  {
    title: ["Community reports", "এলাকাবাসীর প্রতিবেদন"],
    description: [
      "The live map shows public complaints and road updates. Traffic & Water uses eligible reports from the last four hours to show current community observations.",
      "লাইভ মানচিত্রে প্রকাশ্য অভিযোগ ও রাস্তার খবর দেখা যায়। ট্রাফিক ও জলাবদ্ধতার পাতায় গত চার ঘণ্টার প্রযোজ্য প্রতিবেদন থেকে এলাকাবাসীর সাম্প্রতিক পর্যবেক্ষণ দেখানো হয়।",
    ],
  },
  {
    title: ["Historical and weather-based estimates", "ঐতিহাসিক ও আবহাওয়াভিত্তিক অনুমান"],
    description: [
      "Traffic & Water uses simulated history for typical conditions and combines it with Open-Meteo rainfall for current estimates. The landing-page weather card shows modelled conditions at Dhaka’s city centre.",
      "ট্রাফিক ও জলাবদ্ধতার পাতায় স্বাভাবিক অবস্থা অনুমানের জন্য সিমুলেটেড ইতিহাস ব্যবহৃত হয়। বর্তমান অনুমানের জন্য তার সঙ্গে Open-Meteo-এর বৃষ্টিপাত যুক্ত করা হয়। হোমপেজের আবহাওয়া কার্ডে ঢাকা শহরের কেন্দ্রের মডেলভিত্তিক আবহাওয়া দেখা যায়।",
    ],
  },
  {
    title: ["Rainfall scenario model", "বৃষ্টিপাতের পরিস্থিতিভিত্তিক মডেল"],
    description: [
      "Choose a road and a Dhaka date and time, then enter the rainfall amount. The model estimates traffic and waterlogging risk for that scenario. The current training dataset is simulated. Its estimates need validation against real observations.",
      "রাস্তা, ঢাকার তারিখ ও সময় বেছে নিয়ে বৃষ্টিপাতের পরিমাণ দিন। মডেলটি সেই পরিস্থিতিতে যানজট ও জলাবদ্ধতার ঝুঁকি হিসাব করে। বর্তমান প্রশিক্ষণ ডেটা সিমুলেশনে তৈরি। বাস্তব পর্যবেক্ষণের সঙ্গে ফলাফল যাচাই করা বাকি।",
    ],
  },
] as const;

export const roadmap = [
  {
    title: ["Validate models and expand road coverage", "মডেল যাচাই ও আরও রাস্তা অন্তর্ভুক্ত করা"],
    description: [
      "Collect real Dhaka traffic, rainfall and waterlogging observations. Calibrate predictions and validate more road geometry and dataset mappings.",
      "ঢাকার বাস্তব যানজট, বৃষ্টিপাত ও জলাবদ্ধতার তথ্য সংগ্রহ করা। পূর্বাভাসের নির্ভুলতা যাচাই করে আরও রাস্তার জ্যামিতি ও ডেটাসেটের সঙ্গে তার মিল পরীক্ষা করা।",
    ],
  },
  {
    title: ["Connect monitoring and improve matching", "পর্যবেক্ষণ যুক্ত করা ও অভিযোগের মিল উন্নত করা"],
    description: [
      "Bring water-level sensor readings into the map, explore geographic hotspot detection and text-based matching, and give coordinators tools to merge or split incidents.",
      "পানির উচ্চতা মাপার সেন্সরের তথ্য মানচিত্রে যুক্ত করা, এলাকাভিত্তিক ঝুঁকির স্থান ও অভিযোগের লেখাভিত্তিক মিল শনাক্ত করা এবং সমন্বয়কারীদের ঘটনা একত্র বা আলাদা করার সুবিধা দেওয়া।",
    ],
  },
  {
    title: ["Improve delivery and production operations", "নোটিফিকেশন ও প্রোডাকশন পরিচালনা উন্নত করা"],
    description: [
      "Add assignment and status notifications, durable email retries, private storage for identity documents, and a monitored HTTPS deployment with tested backups.",
      "কাজের বরাদ্দ ও অবস্থার নোটিফিকেশন, ব্যর্থ ইমেইল পুনরায় পাঠানোর ব্যবস্থা, পরিচয়পত্রের ব্যক্তিগত স্টোরেজ এবং পরীক্ষিত ব্যাকআপসহ পর্যবেক্ষণযোগ্য HTTPS ডেপ্লয়মেন্ট যোগ করা।",
    ],
  },
] as const;

export const team = [
  {
    name: "Mehedi Hasan",
    role: ["System design, workflow & backend architecture", "সিস্টেম ডিজাইন, কর্মপ্রবাহ ও ব্যাকএন্ড আর্কিটেকচার"],
    description: [
      "System design, end-to-end civic workflow design, and backend service architecture.",
      "সিস্টেম ডিজাইন, নাগরিক সেবার সম্পূর্ণ কর্মপ্রবাহ পরিকল্পনা এবং ব্যাকএন্ড সেবার আর্কিটেকচার।",
    ],
  },
  {
    name: "Nafisha Akhter",
    role: ["Machine learning, maps and integration", "মেশিন লার্নিং, মানচিত্র ও ইন্টিগ্রেশন"],
    description: [
      "Complaint classification and road-risk integration, map coverage checks and browser workflow testing.",
      "অভিযোগের শ্রেণিবিন্যাস ও রাস্তার ঝুঁকির মডেল যুক্ত করা, মানচিত্রের আওতা যাচাই এবং ব্রাউজারে কার্যপ্রবাহ পরীক্ষা।",
    ],
  },
  {
    name: "Mahmudur Rahman Moin",
    role: ["Frontend and user experience", "ফ্রন্টএন্ড ও ব্যবহারকারীর অভিজ্ঞতা"],
    description: [
      "Citizen, worker and mayor interfaces, responsive layouts, translations and theme support.",
      "বাসিন্দা, সেবাকর্মী ও মেয়রের ইন্টারফেস, মোবাইল ও ডেস্কটপের লেআউট, অনুবাদ এবং থিম।",
    ],
  },
  {
    name: "Biplob Pal",
    role: ["Backend, database and local services", "ব্যাকএন্ড, ডেটাবেস ও লোকাল সেবা"],
    description: [
      "API and authentication rules, incident lifecycle, database migrations and service setup.",
      "API ও লগইনের নিয়ম, অভিযোগ থেকে সমাধান পর্যন্ত কার্যপ্রবাহ, ডেটাবেস মাইগ্রেশন এবং সেবা সেটআপ।",
    ],
  },
] as const;
