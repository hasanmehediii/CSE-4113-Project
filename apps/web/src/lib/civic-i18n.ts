export type CivicLanguage = "en" | "bn";

// API values remain stable; only their presentation changes with the navbar toggle.
const labels: Record<string, [string, string]> = {
  all: ["All roads", "সব রাস্তা"],
  bad: ["Bad", "খারাপ"],
  good: ["Good", "ভালো"],
  unknown: ["Unknown", "অজানা"],
  open: ["Open", "নতুন"],
  assigned: ["Assigned", "দায়িত্ব দেওয়া হয়েছে"],
  unsolved: ["Unsolved", "অমীমাংসিত"],
  awaiting_confirmation: ["Awaiting confirmation", "যাচাইয়ের অপেক্ষায়"],
  resolved: ["Resolved", "সমাধান হয়েছে"],
  disputed: ["Disputed", "আপত্তি রয়েছে"],
  false: ["False", "মিথ্যা তথ্য"],
  pending: ["Pending", "অপেক্ষমাণ"],
  approved: ["Approved", "অনুমোদিত"],
  rejected: ["Rejected", "প্রত্যাখ্যাত"],
  confirmed: ["Confirmed", "যাচাইকৃত"],
  completed: ["Completed", "সম্পন্ন"],
  cancelled: ["Cancelled", "বাতিল"],
  citizen: ["Citizen", "নাগরিক"],
  worker: ["Worker", "সেবাকর্মী"],
  admin: ["Mayor", "মেয়র"],
  blocked_drain: ["Blocked drain", "নর্দমায় বাধা"],
  open_manhole: ["Open manhole", "খোলা ম্যানহোল"],
  road_flooding: ["Road flooding", "রাস্তায় পানি জমা"],
  waterlogging_recurring: ["Recurring waterlogging", "বারবার জলাবদ্ধতা"],
  sewage_overflow: ["Sewage overflow", "পয়োনিষ্কাশনের পানি উপচে পড়া"],
  waste_cleaning: ["Waste cleaning", "বর্জ্য পরিষ্কার"],
  road_damage: ["Road damage", "রাস্তার ক্ষতি"],
  traffic_jam: ["Traffic jam", "যানজট"],
  other: ["Other civic issue", "অন্যান্য নাগরিক সমস্যা"],
  complaint: ["Complaint", "অভিযোগ"],
  road_update: ["Road update", "রাস্তার হালনাগাদ তথ্য"],
  resolution_confirmed: ["Resolution confirmed", "সমাধান যাচাইয়ের পয়েন্ট"],
  report_verified: ["Verified report", "যাচাইকৃত প্রতিবেদনের পয়েন্ট"],
  resolution_disputed: ["Resolution disputed", "সমাধানে আপত্তির জন্য কর্তন"],
  false_report_forfeiture: [
    "False report forfeiture",
    "মিথ্যা তথ্যের জন্য পয়েন্ট কর্তন",
  ],
  moderation_restoration: [
    "Moderation restoration",
    "পর্যালোচনার পর পয়েন্ট ফেরত",
  ],
  ml_category_rules: ["ML category rules", "এমএল শ্রেণি ও অগ্রাধিকারের নিয়ম"],
  category_rules: ["Category rules", "শ্রেণিভিত্তিক অগ্রাধিকার"],
  overview: ["Overview", "সারসংক্ষেপ"],
  reports: ["Reports", "অভিযোগ ও তথ্য"],
  users: ["Users", "ব্যবহারকারী"],
  workers: ["Workers", "সেবাকর্মী"],
  applications: ["Applications", "আবেদন"],
  moderation: ["Moderation", "অভিযোগ পর্যালোচনা"],
  roads: ["Roads", "রাস্তা"],
  false_complaint: ["False complaint", "মিথ্যা অভিযোগ"],
  disliked_report: ["Disliked report", "দ্বিমত পাওয়া প্রতিবেদন"],
  worker_dispute: ["Worker dispute", "সেবাকর্মীর কাজে আপত্তি"],
  actioned: ["Reviewed", "পর্যালোচিত"],
  dismissed: ["Dismissed", "খারিজ"],
};

export const civicTranslations: Record<string, string> = {
  // Voice notes, in-app camera and GPS-only reports.
  "Voice recording is not supported in this browser. Type your description instead.":
    "এই ব্রাউজারে ভয়েস রেকর্ড করা যায় না। বিবরণ লিখে দিন।",
  "Microphone access was blocked. Allow it in your browser settings, or type your description.":
    "মাইক্রোফোন ব্যবহারের অনুমতি দেওয়া হয়নি। ব্রাউজারের সেটিংসে অনুমতি দিন, অথবা বিবরণ লিখে দিন।",
  "Requesting microphone…": "মাইক্রোফোনের অনুমতি চাওয়া হচ্ছে…",
  "Waiting for microphone permission…":
    "মাইক্রোফোন অনুমতির জন্য অপেক্ষা করা হচ্ছে…",
  "Could not start voice recording. Try again, or type your description.":
    "ভয়েস রেকর্ডিং শুরু করা যায়নি। আবার চেষ্টা করুন, অথবা বিবরণ লিখে দিন।",
  "Nothing was recorded. Try again.": "কিছু রেকর্ড হয়নি। আবার চেষ্টা করুন।",
  "Your words were added to the description. Check and correct them if needed.":
    "আপনার কথাগুলো বিবরণে যোগ হয়েছে। প্রয়োজনে দেখে ঠিক করে নিন।",
  "No speech was recognised. Your recording is attached; add a short description.":
    "কোনো কথা শনাক্ত করা যায়নি। রেকর্ডিং যুক্ত আছে; একটি ছোট বিবরণ লিখুন।",
  "Stop recording": "রেকর্ডিং থামান",
  "Record again": "আবার রেকর্ড করুন",
  "Record a voice note": "ভয়েস নোট রেকর্ড করুন",
  "Remove voice note": "ভয়েস নোট সরান",
  "Recording… speak clearly in Bangla or English.":
    "রেকর্ড হচ্ছে… বাংলা বা ইংরেজিতে স্পষ্ট করে বলুন।",
  "Stops automatically after 2 minutes.": "২ মিনিট পর নিজে থেকে থেমে যাবে।",
  "Converting your voice to text…": "আপনার কথা লেখায় রূপান্তর করা হচ্ছে…",
  "Your voice note": "আপনার ভয়েস নোট",
  "Voice note upload failed": "ভয়েস নোট আপলোড করা যায়নি",
  "Retry upload": "আবার আপলোড করুন",
  "Discard recording": "রেকর্ডিং মুছে ফেলুন",
  "Not attached to your report yet. Retry upload, discard, or record again.":
    "ভয়েস নোটটি এখনো প্রতিবেদনে যুক্ত হয়নি। আবার আপলোড করুন, মুছে ফেলুন, অথবা নতুন করে রেকর্ড করুন।",
  "Voice-to-text is unavailable right now. Your recording is attached; type a short description instead.":
    "এই মুহূর্তে কথা থেকে লেখা তৈরি করা যাচ্ছে না। আপনার রেকর্ডিং যুক্ত আছে; একটি ছোট বিবরণ লিখে দিন।",
  "Voice notes can be at most 120 seconds long.":
    "ভয়েস নোট সর্বোচ্চ ১২০ সেকেন্ডের হতে পারে।",
  "The recording could not be read. Record it again.":
    "রেকর্ডিংটি পড়া যায়নি। আবার রেকর্ড করুন।",
  "Voice notes must be at most 10 MB": "ভয়েস নোট সর্বোচ্চ ১০ এমবি হতে পারে",
  "Record the voice note in the app (WebM, Ogg, MP4 or WAV audio)":
    "ভয়েস নোট অ্যাপেই রেকর্ড করুন (WebM, Ogg, MP4 বা WAV অডিও)",
  "Record the voice note in the app": "ভয়েস নোট অ্যাপেই রেকর্ড করুন",
  "This browser cannot open the camera. Open DubsiBhai in Chrome, Edge, Firefox or Safari on your phone.":
    "এই ব্রাউজারে ক্যামেরা চালু করা যায় না। ফোনে Chrome, Edge, Firefox বা Safari-তে DubsiBhai খুলুন।",
  "Camera access was blocked. Allow the camera in your browser settings to add a photo.":
    "ক্যামেরা ব্যবহারের অনুমতি দেওয়া হয়নি। ছবি যোগ করতে ব্রাউজারের সেটিংসে ক্যামেরার অনুমতি দিন।",
  "The camera is still starting. Try again in a moment.":
    "ক্যামেরা এখনো চালু হচ্ছে। একটু পরে আবার চেষ্টা করুন।",
  "The photo could not be saved. Try again.":
    "ছবিটি সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।",
  "Ready to upload": "আপলোডের জন্য প্রস্তুত",
  "Uploading…": "আপলোড হচ্ছে…",
  "Uploading photos…": "ছবি আপলোড হচ্ছে…",
  Uploaded: "আপলোড হয়েছে",
  "Upload failed — will retry": "আপলোড হয়নি — আবার চেষ্টা করা হবে",
  "Opening camera…": "ক্যামেরা চালু হচ্ছে…",
  "Photo limit reached": "সর্বোচ্চ সংখ্যক ছবি যোগ হয়েছে",
  "Take a photo now": "এখনই ছবি তুলুন",
  "Live camera preview": "ক্যামেরার সরাসরি দৃশ্য",
  "Saving photo and location…": "ছবি ও অবস্থান সংরক্ষণ করা হচ্ছে…",
  Capture: "ছবি তুলুন",
  Cancel: "বাতিল",
  "Allow location access and tap “Use my current location”. Reports are filed from where you are standing.":
    "অবস্থান ব্যবহারের অনুমতি দিন এবং “আমার বর্তমান অবস্থান ব্যবহার করুন” চাপুন। আপনি যেখানে দাঁড়িয়ে আছেন সেখান থেকেই প্রতিবেদন জমা হয়।",
  "Location access failed. Allow location access in your browser settings, then try again.":
    "অবস্থান পাওয়া যায়নি। ব্রাউজারের সেটিংসে অবস্থানের অনুমতি দিয়ে আবার চেষ্টা করুন।",
  "Wait for your voice note to finish converting to text.":
    "ভয়েস নোট লেখায় রূপান্তর শেষ হওয়া পর্যন্ত অপেক্ষা করুন।",
  "Rather speak than type?": "লিখতে না চাইলে বলুন",
  "Record a voice note. It is converted to text with open-source speech recognition, and the recording is attached to your report.":
    "একটি ভয়েস নোট রেকর্ড করুন। ওপেন-সোর্স স্পিচ রিকগনিশন দিয়ে এটি লেখায় রূপান্তর হবে, আর রেকর্ডিংটি আপনার প্রতিবেদনের সঙ্গে যুক্ত থাকবে।",
  "Optional with a voice note": "ভয়েস নোট থাকলে ঐচ্ছিক",
  "Your current location": "আপনার বর্তমান অবস্থান",
  "Reports use your phone's GPS, so they are filed from where the problem is.":
    "প্রতিবেদনে আপনার ফোনের জিপিএস ব্যবহার হয়, তাই সমস্যার জায়গা থেকেই এটি জমা হয়।",
  "Current location captured": "বর্তমান অবস্থান নেওয়া হয়েছে",
  "Location not captured yet": "এখনো অবস্থান নেওয়া হয়নি",
  "Update my current location": "আমার বর্তমান অবস্থান হালনাগাদ করুন",
  "Which road is this on? (optional)": "এটি কোন রাস্তায়? (ঐচ্ছিক)",
  "Not on a listed road": "তালিকার কোনো রাস্তায় নয়",
  "Add a photo from the spot": "ঘটনাস্থল থেকে ছবি যোগ করুন",
  "Take it now with your camera. Gallery photos are not accepted, so every photo shows the problem as it is today.":
    "এখনই ক্যামেরা দিয়ে তুলুন। গ্যালারির ছবি নেওয়া হয় না, তাই প্রতিটি ছবিতে সমস্যাটি আজ যেমন আছে তেমনই দেখা যায়।",
  "Captured photo": "তোলা ছবি",
  Remove: "সরান",
  "Up to 5 photos. Photos are public; avoid faces, IDs, and private information.":
    "সর্বোচ্চ ৫টি ছবি। ছবিগুলো সবাই দেখতে পাবে; মুখ, পরিচয়পত্র ও ব্যক্তিগত তথ্য এড়িয়ে চলুন।",
  "Take report photos with the in-app camera; image links are not accepted":
    "অ্যাপের ক্যামেরা দিয়ে প্রতিবেদনের ছবি তুলুন; ছবির লিংক গ্রহণ করা হয় না",
  "Describe the problem in at least 10 characters or attach a voice note":
    "অন্তত ১০ অক্ষরে সমস্যাটি লিখুন অথবা একটি ভয়েস নোট যুক্ত করুন",
  "Your current location on the map": "মানচিত্রে আপনার বর্তমান অবস্থান",
  "Map unavailable. Your current location is still used for the report.":
    "মানচিত্র পাওয়া যাচ্ছে না। তবুও প্রতিবেদনে আপনার বর্তমান অবস্থান ব্যবহার হবে।",
  "Reporter's voice note": "প্রতিবেদকের ভয়েস নোট",
  "Voice note attached.": "ভয়েস নোট যুক্ত আছে।",
  "Forecast horizon · minutes": "কত মিনিট আগে থেকে পূর্বাভাস · মিনিট",
  "Each road shows the highest probability among its mapped segments and directions.":
    "প্রতিটি রাস্তায় চিহ্নিত অংশ ও দিকগুলোর মধ্যে সর্বোচ্চ সম্ভাবনা দেখানো হয়।",
  "Highest segment probability · uncalibrated":
    "রাস্তার অংশের সর্বোচ্চ সম্ভাবনা · বাস্তব তথ্য দিয়ে যাচাই হয়নি",
  "Rainwater risk · scenario": "বৃষ্টির পানির ঝুঁকি · সম্ভাব্য পরিস্থিতি",
  "Traffic risk · scenario": "যানজটের ঝুঁকি · সম্ভাব্য পরিস্থিতি",
  "Road forecast": "রাস্তার পূর্বাভাস",
  "Scenario view": "সম্ভাব্য পরিস্থিতি",
  "Road risk estimates": "রাস্তার সম্ভাব্য ঝুঁকি",
  "Road updates": "রাস্তার তথ্য",
  "Predicted risk": "পূর্বাভাসের ঝুঁকি",
  "Map layers": "মানচিত্রের স্তর",
  "DHAKA · MAIN ROADS ONLY": "ঢাকা · শুধু প্রধান সড়ক",
  "Tap a highlighted road": "চিহ্নিত রাস্তায় চাপুন",
  "Choose a segment, then share what you see.":
    "রাস্তার অংশ বেছে নিয়ে আপনার দেখা অবস্থা জানান।",
  "Explore a time & rain scenario": "সময় ও বৃষ্টির পরিস্থিতি দেখুন",
  "Dashed lines show predicted risk, not live conditions.":
    "ড্যাশ রেখা পূর্বাভাসের ঝুঁকি দেখায়, বর্তমান অবস্থা নয়।",
  "Selected road": "বাছাই করা রাস্তা",
  "SELECTED ROAD": "বাছাই করা রাস্তা",
  "Close road selection": "রাস্তা নির্বাচন বন্ধ করুন",
  "Main road": "প্রধান সড়ক",
  "No recent observations": "সাম্প্রতিক তথ্য নেই",
  "Quick update": "অবস্থার তথ্য",
  "File a complaint": "অভিযোগ করুন",
  "What is the road like?": "রাস্তার অবস্থা কেমন?",
  "Blocked / difficult": "বন্ধ / চলাচলে সমস্যা",
  "Clear / passable": "পরিষ্কার / চলাচলযোগ্য",
  "Rainwater / waterlogging": "বৃষ্টির পানি / জলাবদ্ধতা",
  "Traffic jam / obstruction": "যানজট / বাধা",
  "A few details": "কিছু বিবরণ",
  "Mention the direction, nearby landmark and what you saw.":
    "দিক, কাছের পরিচিত স্থান ও আপনার দেখা অবস্থা লিখুন।",
  "Updates describe this road segment. A clear update does not close an unresolved complaint.":
    "তথ্য এই রাস্তার অংশের জন্য। চলাচলযোগ্য জানালেও অমীমাংসিত অভিযোগ বন্ধ হবে না।",
  "Your update is on the map.": "আপনার তথ্য মানচিত্রে যুক্ত হয়েছে।",
  "Add another update": "আরেকটি তথ্য দিন",
  "Share road update": "রাস্তার তথ্য দিন",
  "Sign in to share an update": "তথ্য দিতে লগইন করুন",
  "SYNTHETIC MODEL · DEMO": "কৃত্রিম তথ্যের মডেল · ডেমো",
  "Look ahead, plan your route": "আগাম ঝুঁকি দেখে পথ ঠিক করুন",
  "Explore rainwater and traffic risk. These are simulated scenarios, not a verified forecast.":
    "বৃষ্টির পানি ও যানজটের ঝুঁকি দেখুন। এগুলো কৃত্রিম পরিস্থিতি, যাচাইকৃত পূর্বাভাস নয়।",
  "Date & time · Asia/Dhaka (UTC+6)": "তারিখ ও সময় · ঢাকা (ইউটিসি+৬)",
  "Scenario rainfall · mm in one hour":
    "সম্ভাব্য বৃষ্টি · এক ঘণ্টায় মিলিমিটার",
  "Predicting…": "পূর্বাভাস তৈরি হচ্ছে…",
  "Predict road risk": "রাস্তার ঝুঁকি দেখুন",
  "Risk type": "ঝুঁকির ধরন",
  Rainwater: "বৃষ্টির পানি",
  "Traffic jam": "যানজট",
  "Scenario result": "পরিস্থিতির ফলাফল",
  "Inputs changed. Run the prediction again to update the map.":
    "তথ্য বদলেছে। মানচিত্র হালনাগাদ করতে আবার পূর্বাভাস চালান।",
  "Choose your inputs and run a prediction. Gray roads have no prediction yet.":
    "তথ্য দিয়ে পূর্বাভাস চালান। ধূসর রাস্তায় এখনো পূর্বাভাস নেই।",
  "Model probability · uncalibrated":
    "মডেলের সম্ভাবনা · বাস্তব তথ্য দিয়ে যাচাই হয়নি",
  "Predictions use a separate model trained on synthetic hourly scenarios. Rainfall is entered by you, not a live weather reading.":
    "পূর্বাভাসের আলাদা মডেল কৃত্রিম ঘণ্টাভিত্তিক তথ্য দিয়ে প্রশিক্ষিত। বৃষ্টির পরিমাণ আপনার দেওয়া, সরাসরি আবহাওয়ার তথ্য নয়।",
  "Highlighted roads follow OpenStreetMap geometry. Conditions apply to the selected corridor.":
    "চিহ্নিত সড়ক OpenStreetMap-এর সড়কের আকৃতি অনুসরণ করে। অবস্থা নির্বাচিত সড়ক অংশের জন্য প্রযোজ্য।",
  "● High ≥65%": "● বেশি ≥৬৫%",
  "● Moderate ≥35%": "● মাঝারি ≥৩৫%",
  "● Low <35%": "● কম <৩৫%",
  "● No prediction": "● পূর্বাভাস নেই",
  "Road shapes: © OpenStreetMap": "সড়কের আকৃতি: © OpenStreetMap",
  "Street map unavailable. Select a road from the list to continue.":
    "মানচিত্র পাওয়া যাচ্ছে না। তালিকা থেকে রাস্তা বেছে নিন।",
  "(Dhaka)": "(ঢাকা)",
  "+ Add a report": "+ নতুন তথ্য জানান",
  "A civic complaint": "একটি নাগরিক অভিযোগ",
  "A road condition update": "রাস্তার অবস্থার হালনাগাদ তথ্য",
  "A small report. A useful change.": "ছোট একটি তথ্য। প্রয়োজনীয় পরিবর্তন।",
  "Account & security": "অ্যাকাউন্ট ও নিরাপত্তা",
  "All roads": "সব রাস্তা",
  "Application:": "আবেদনের অবস্থা:",
  "Assign complaint": "অভিযোগের দায়িত্ব দিন",
  "Assign work": "কাজের দায়িত্ব দিন",
  "Reassign work": "কাজের দায়িত্ব অন্য কর্মীকে দিন",
  "Reassign complaint": "দায়িত্ব পরিবর্তন করুন",
  "Ready to make a difference.": "এলাকার উন্নয়নে কাজ শুরু করুন।",
  "Browse your active assignments and community reports. Open a report to submit work or evidence.":
    "আপনার চলমান দায়িত্ব ও এলাকার অভিযোগ দেখুন। কাজ বা প্রমাণ জমা দিতে অভিযোগ খুলুন।",
  "Scan nearby & share availability":
    "কাছের অভিযোগ দেখুন ও কাজের প্রস্তুতি জানান",
  "Set unavailable": "এখন কাজ নিতে পারব না",
  "My assignments": "আমার দায়িত্ব",
  Unsolved: "অমীমাংসিত",
  Nearby: "কাছাকাছি",
  Completed: "সম্পন্ন",
  "By priority": "অগ্রাধিকার অনুযায়ী",
  "Available for assignment for 15 minutes. Refresh your location to stay available.":
    "পরবর্তী ১৫ মিনিট কাজ নিতে পারবেন। প্রস্তুতি চালু রাখতে অবস্থান আবার জানান।",
  "You are unavailable for automatic assignments.":
    "স্বয়ংক্রিয়ভাবে এখন আপনাকে নতুন কাজ দেওয়া হবে না।",
  Emergency: "জরুরি",
  "Under review": "পর্যালোচনাধীন",
  "Severe complaint category.": "অভিযোগটি গুরুতর শ্রেণির।",
  "{count} people reported problems on this road in the last {minutes} minutes.":
    "গত {minutes} মিনিটে এই রাস্তায় {count} জন সমস্যা জানিয়েছেন।",
  "{count} people reported this incident.":
    "এই ঘটনার বিষয়ে {count} জন প্রতিবেদন দিয়েছেন।",
  "Other open incidents counted toward urgency: {count}.":
    "জরুরিতা নির্ধারণে আরও {count}টি অমীমাংসিত ঘটনা গণনা করা হয়েছে।",
  "Verified by the community.": "কমিউনিটির মাধ্যমে যাচাই করা হয়েছে।",
  "Waiting for {count} hours.": "{count} ঘণ্টা ধরে অপেক্ষায় আছে।",
  "Priority based on the reported category.":
    "জমা দেওয়া অভিযোগের শ্রেণি অনুযায়ী অগ্রাধিকার।",
  "Share your location to scan complaints within 7 km.":
    "৭ কিলোমিটারের মধ্যে অভিযোগ দেখতে আপনার অবস্থান জানান।",
  "No matching open complaints within 7 km.":
    "৭ কিলোমিটারের মধ্যে মিলে যায় এমন কোনো অমীমাংসিত অভিযোগ পাওয়া যায়নি।",
  "Getting your location…": "আপনার অবস্থান জানা হচ্ছে…",
  "Location is unavailable in your browser.":
    "আপনার ব্রাউজারে অবস্থান জানার সুবিধা নেই।",
  "Location access failed. Allow location access and retry.":
    "অবস্থান পাওয়া যায়নি। অবস্থানের অনুমতি দিয়ে আবার চেষ্টা করুন।",
  "The previous assignment will be cancelled. Only the replacement worker can submit completion.":
    "আগের দায়িত্ব বাতিল হবে। শুধু নতুন কর্মী কাজ সম্পন্ন হওয়ার তথ্য জমা দিতে পারবেন।",
  "Only assigned complaints can be reassigned":
    "শুধু দায়িত্ব দেওয়া অভিযোগের কর্মী পরিবর্তন করা যায়।",
  "This complaint no longer has an active assignment":
    "এই অভিযোগে এখন আর কোনো চলমান দায়িত্ব নেই।",
  "This worker is already assigned to the complaint":
    "এই কর্মীকে ইতিমধ্যেই অভিযোগটির দায়িত্ব দেওয়া হয়েছে।",
  "Invalid server response. Please try again.":
    "সার্ভার থেকে সম্পূর্ণ উত্তর পাওয়া যায়নি। আবার চেষ্টা করুন।",
  "Related incidents": "সম্পর্কিত ঘটনা",
  "One blockage, many voices": "একটি বাধা, অনেকের প্রতিবেদন",
  "Nearby reports about the same problem share one incident and one work assignment. Your report and photos are kept.":
    "কাছাকাছি একই সমস্যার প্রতিবেদন একটি ঘটনা ও একটি কাজের দায়িত্বের অধীনে থাকবে। আপনার প্রতিবেদন ও ছবি সংরক্ষিত থাকবে।",
  "Is this the same incident?": "এটি কি একই ঘটনা?",
  "Choose an incident or mark it separate":
    "একটি ঘটনা বাছুন অথবা আলাদা হিসেবে চিহ্নিত করুন",
  "Refresh nearby incidents": "কাছাকাছি ঘটনাগুলো আবার দেখুন",
  "A report is verified when 5 verified citizens or 3 approved workers confirm it; each reporter of the incident then earns 1 point. Five citizen dislikes send the report to the mayor, who can rule it false and block the reporter.":
    "৫ জন যাচাইকৃত নাগরিক অথবা ৩ জন অনুমোদিত সেবাকর্মী নিশ্চিত করলে প্রতিবেদনটি যাচাইকৃত হয়; তখন ঘটনার প্রত্যেক প্রতিবেদনদাতা ১ পয়েন্ট পান। পাঁচজন নাগরিক দ্বিমত জানালে প্রতিবেদনটি মেয়রের কাছে যায়; তিনি এটিকে মিথ্যা ঘোষণা করে প্রতিবেদনদাতাকে ব্লক করতে পারেন।",
  "Automatically join the matching incident":
    "মিলে যাওয়া ঘটনার সঙ্গে স্বয়ংক্রিয়ভাবে যুক্ত করুন",
  reporters: "প্রতিবেদনদাতা",
  "reports from": "টি প্রতিবেদন দিয়েছেন",
  "people. Assignment and completion are shared.":
    "জন। দায়িত্ব ও কাজ সম্পন্ন হওয়ার অবস্থা সবার জন্য এক।",
  "This is a different blockage. Keep it as a separate incident.":
    "এটি ভিন্ন বাধা। আলাদা ঘটনা হিসেবে রাখুন।",
  "Grouping uses the category, location within 80 metres, and an active incident seen within 24 hours. It never discards your submission.":
    "একই শ্রেণি, ৮০ মিটারের মধ্যে অবস্থান এবং গত ২৪ ঘণ্টায় সক্রিয় ঘটনা অনুযায়ী যুক্ত করা হয়। আপনার জমা দেওয়া তথ্য বাদ দেওয়া হয় না।",
  "All reports for this incident": "এই ঘটনার সব প্রতিবেদন",
  "One incident · every report preserved":
    "একটি ঘটনা · প্রতিটি প্রতিবেদন সংরক্ষিত",
  "Open the shared incident": "সবার জন্য একই ঘটনাটি খুলুন",
  "Points come when others verify your report: 5 citizens or 3 workers, once per incident.":
    "অন্যরা আপনার প্রতিবেদন যাচাই করলে পয়েন্ট পাবেন: ৫ জন নাগরিক অথবা ৩ জন সেবাকর্মী, প্রতি ঘটনায় একবার।",
  "Publish report": "প্রতিবেদন প্রকাশ করুন",
  "Tell your community what is happening. Related complaints share one incident. You earn 1 point when 5 verified citizens or 3 approved workers confirm your report. False reports can forfeit your points and get your account blocked.":
    "এলাকার অবস্থা জানান। সম্পর্কিত অভিযোগ একটি ঘটনায় যুক্ত হবে। ৫ জন যাচাইকৃত নাগরিক অথবা ৩ জন অনুমোদিত সেবাকর্মী আপনার প্রতিবেদন নিশ্চিত করলে ১ পয়েন্ট পাবেন। মিথ্যা প্রতিবেদনে পয়েন্ট হারাতে পারেন এবং অ্যাকাউন্ট ব্লক হতে পারে।",
  "Charts count each incident and road update once. Total reports include every submission.":
    "চার্টে প্রতিটি ঘটনা ও সড়কের আপডেট একবার গণনা হয়। মোট প্রতিবেদনে প্রতিটি জমা দেওয়া তথ্য অন্তর্ভুক্ত থাকে।",
  "That incident is no longer an eligible match. Refresh the nearby incidents.":
    "এখন আর ওই ঘটনার সঙ্গে যুক্ত করা যাচ্ছে না। কাছাকাছি ঘটনাগুলো আবার দেখুন।",
  "Several nearby incidents match. Choose one or mark this as a separate incident.":
    "কাছাকাছি একাধিক ঘটনা মিলে যাচ্ছে। একটি বাছুন অথবা আলাদা ঘটনা হিসেবে চিহ্নিত করুন।",
  "At most 5 images total. Photos are public; avoid faces, IDs, and private information.":
    "সর্বোচ্চ ৫টি ছবি দেওয়া যাবে। ছবিগুলো সবাই দেখতে পাবেন; মুখ, পরিচয়পত্র ও ব্যক্তিগত তথ্য এড়িয়ে চলুন।",
  "Automatic assignment prefers lighter workloads, then nearby workers who shared their location within 15 minutes.":
    "স্বয়ংক্রিয়ভাবে দায়িত্ব দেওয়ার সময় কম কাজ থাকা সেবাকর্মীকে অগ্রাধিকার দেওয়া হয়, এরপর গত ১৫ মিনিটে অবস্থান জানানো কাছের সেবাকর্মীকে বেছে নেওয়া হয়।",
  "Automatically choose an available worker":
    "উপস্থিত সেবাকর্মী স্বয়ংক্রিয়ভাবে বেছে নিন",
  Bad: "খারাপ",
  "Become a worker": "সেবাকর্মী হওয়ার আবেদন",
  Category: "সমস্যার ধরন",
  "Category priority:": "শ্রেণিভিত্তিক অগ্রাধিকার:",
  "Checking your account.": "আপনার অ্যাকাউন্ট যাচাই করা হচ্ছে।",
  "City services": "নাগরিক সেবা",
  "Civic complaint": "নাগরিক অভিযোগ",
  "Community points": "অবদানের পয়েন্ট",
  "Community report": "এলাকাবাসীর তথ্য",
  "Community report evidence": "জমা দেওয়া তথ্যের প্রমাণ",
  "Community reports": "এলাকাবাসীর তথ্য",
  "Connection unavailable": "সংযোগ পাওয়া যাচ্ছে না",
  "DHAKA • COMMUNITY SERVICES": "ঢাকা • নাগরিক সেবা",
  Disagree: "দ্বিমত",
  "Disagree? Submit image evidence": "দ্বিমত আছে? ছবিসহ প্রমাণ দিন",
  "Every category": "সব ধরনের সমস্যা",
  "Every status": "সব অবস্থা",
  "Everyone can view the map. Sign in to report, vote, or work on an issue.":
    "সবাই মানচিত্র দেখতে পারেন। অভিযোগ জানাতে, মতামত দিতে বা কাজ করতে লগইন করুন।",
  "Evidence photo (optional upload)": "প্রমাণের ছবি (আপলোড ঐচ্ছিক)",
  "Explain your evidence": "আপনার প্রমাণের ব্যাখ্যা দিন",
  "Explore all reports →": "সব তথ্য দেখুন →",
  "Explore public complaints and road updates. Search by street, area, or report details.":
    "নাগরিক অভিযোগ ও রাস্তার খবর দেখুন। রাস্তা, এলাকা অথবা অভিযোগের বিবরণ দিয়ে খুঁজুন।",
  Good: "ভালো",
  "Road updates expire after 4 hours. Open complaints keep a road marked bad until work is confirmed; a confirmed repair shows as good for 24 hours.":
    "রাস্তার খবর ৪ ঘণ্টা পর মেয়াদোত্তীর্ণ হয়। কাজ যাচাই না হওয়া পর্যন্ত অমীমাংসিত অভিযোগ থাকলে রাস্তা খারাপ দেখায়; যাচাইকৃত মেরামতের পর ২৪ ঘণ্টা ভালো দেখায়।",
  "Historical sensitivity means at least 3 reports in 90 days. Predictive ML and IoT readings will be added later.":
    "গত ৯০ দিনে অন্তত ৩টি অভিযোগ থাকলে এলাকাটি অতীতে ঝুঁকিপূর্ণ হিসেবে চিহ্নিত হয়। এমএল পূর্বাভাস ও আইওটি তথ্য পরে যুক্ত হবে।",
  "Historically sensitive": "অতীতে ঝুঁকিপূর্ণ",
  "I confirm this work": "এই কাজ সম্পন্ন হয়েছে বলে নিশ্চিত করছি",
  "Image link (optional)": "ছবির লিংক (ঐচ্ছিক)",
  "JPEG, PNG or WebP up to 5 MB.":
    "সর্বোচ্চ ৫ মেগাবাইটের JPEG, PNG অথবা WebP ছবি।",
  "An image or link is required.": "একটি ছবি অথবা ছবির লিংক প্রয়োজন।",
  "Know your road. Help your city.": "আপনার পথের খবর রাখুন। শহরের পাশে থাকুন।",
  "Latest community reports": "এলাকাবাসীর সর্বশেষ তথ্য",
  Latitude: "অক্ষাংশ",
  "Live map": "সরাসরি মানচিত্র",
  "Loading…": "তথ্য আসছে…",
  Longitude: "দ্রাঘিমাংশ",
  "Match a catalogued road (optional)": "তালিকা থেকে রাস্তা বেছে নিন (ঐচ্ছিক)",
  "Mayor dashboard": "মেয়রের ড্যাশবোর্ড",
  "My contributions": "আমার অবদান",
  "NID number": "এনআইডি নম্বর",
  Next: "পরবর্তী",
  "No reports match this view yet.":
    "এই অনুসন্ধানে এখনো কোনো তথ্য পাওয়া যায়নি।",
  "No roads in this view. Reports still appear on the map; the mayor can add the road catalog.":
    "এই তালিকায় কোনো রাস্তা নেই। অভিযোগের অবস্থান মানচিত্রে দেখা যাবে; মেয়র রাস্তার তালিকা যোগ করতে পারবেন।",
  "No work completion has been submitted yet.":
    "এখনো কাজ সম্পন্ন হওয়ার তথ্য দেওয়া হয়নি।",
  "Observed condition": "দেখা অবস্থার বিবরণ",
  "Opening your workspace…": "আপনার কর্মক্ষেত্র খোলা হচ্ছে…",
  "Or a private HTTPS link to your NID image":
    "অথবা এনআইডি ছবির ব্যক্তিগত HTTPS লিংক",
  "Or add image links (optional, one HTTPS link per line)":
    "অথবা ছবির লিংক দিন (ঐচ্ছিক, প্রতি লাইনে একটি HTTPS লিংক)",
  "Or an evidence image link": "অথবা প্রমাণের ছবির লিংক",
  Page: "পৃষ্ঠা",
  "Points history": "পয়েন্টের ইতিহাস",
  Previous: "পূর্ববর্তী",
  "Public reports and confirmed work, refreshed every 20 seconds. No account needed to explore.":
    "নাগরিকদের তথ্য ও যাচাইকৃত কাজ দেখুন। প্রতি ২০ সেকেন্ডে হালনাগাদ হয়। দেখতে অ্যাকাউন্টের প্রয়োজন নেই।",
  "Recent reports (up to 30)": "সাম্প্রতিক তথ্য (সর্বোচ্চ ৩০টি)",
  "Report an issue": "সমস্যা জানান",
  "Report false information": "মিথ্যা তথ্যের অভিযোগ জানান",
  "Report locations must be within the Dhaka service area.":
    "অভিযোগের অবস্থান ঢাকার সেবার আওতার মধ্যে হতে হবে।",
  "Reported by": "তথ্য দিয়েছেন",
  Retry: "আবার চেষ্টা করুন",
  "Road update ·": "রাস্তার খবর ·",
  "Road watch": "রাস্তার অবস্থা",
  Search: "খুঁজুন",
  "Search Dhanmondi, drainage…": "ধানমন্ডি, নর্দমা ইত্যাদি খুঁজুন…",
  "Search reports": "অভিযোগ খুঁজুন",
  "Select a category": "সমস্যার ধরন বেছে নিন",
  "Send dispute to the mayor": "আপত্তি মেয়রের কাছে পাঠান",
  "Short title": "সংক্ষিপ্ত শিরোনাম",
  "Showing the latest 30 reports. Use the report search to find older issues.":
    "সর্বশেষ ৩০টি তথ্য দেখানো হচ্ছে। আগের অভিযোগ খুঁজতে অনুসন্ধান ব্যবহার করুন।",
  "Sign in": "লগইন",
  "Sign in to contribute": "অবদান রাখতে লগইন করুন",
  "Sign in to contribute or verify work":
    "অবদান রাখতে অথবা কাজ যাচাই করতে লগইন করুন",
  Status: "অবস্থা",
  "Street / landmark": "রাস্তা / পরিচিত স্থান",
  "Submit completed work": "সম্পন্ন কাজের তথ্য দিন",
  "Submit false-information evidence": "মিথ্যা তথ্যের প্রমাণ জমা দিন",
  "Submit for approval": "অনুমোদনের জন্য জমা দিন",
  "Submit for community confirmation": "এলাকাবাসীর যাচাইয়ের জন্য জমা দিন",
  "Submit your identity information for review by the mayor. Your account remains a citizen account until approved.":
    "মেয়রের পর্যালোচনার জন্য পরিচয়ের তথ্য জমা দিন। অনুমোদন না পাওয়া পর্যন্ত নাগরিক হিসেবে ব্যবহার করতে পারবেন।",
  "Submitting…": "জমা দেওয়া হচ্ছে…",
  Support: "সমর্থন",
  "This workspace needs a different account role":
    "এই কর্মক্ষেত্রে প্রবেশের জন্য উপযুক্ত অ্যাকাউন্ট প্রয়োজন",
  "Track your reports, community feedback, and points.":
    "আপনার দেওয়া তথ্য, এলাকাবাসীর মতামত ও পয়েন্ট দেখুন।",
  Unknown: "অজানা",
  "Upload a photo (optional, JPEG/PNG/WebP, up to 5 MB)":
    "ছবি আপলোড করুন (ঐচ্ছিক, JPEG/PNG/WebP, সর্বোচ্চ ৫ মেগাবাইট)",
  "Use my current location": "আমার বর্তমান অবস্থান ব্যবহার করুন",
  "Use my precise report location": "অভিযোগের সঠিক অবস্থান ব্যবহার করুন",
  "Verify email": "ইমেইল যাচাই করুন",
  "Verify your email first": "প্রথমে আপনার ইমেইল যাচাই করুন",
  "View exact location ↗": "সঠিক অবস্থান দেখুন ↗",
  "View worker evidence ↗": "সেবাকর্মীর প্রমাণ দেখুন ↗",
  "Water overflowing on Dhanmondi Road 12":
    "ধানমন্ডির ১২ নম্বর রাস্তায় পানি উপচে পড়ছে",
  "We have cleaned Mirpur-10 Lane 7…":
    "আমরা মিরপুর-১০ এর ৭ নম্বর গলি পরিষ্কার করেছি…",
  "What did you observe?": "আপনি কী দেখেছেন?",
  "What happens next?": "এরপর কী হবে?",
  "What remains unresolved?": "কোন সমস্যা এখনো রয়ে গেছে?",
  "What would you like to share?": "আপনি কী জানাতে চান?",
  "Work & community verification": "কাজের অগ্রগতি ও এলাকাবাসীর যাচাই",
  "Work for a better neighbourhood.": "সুন্দর এলাকার জন্য কাজ করুন।",
  "Work summary": "কাজের সংক্ষিপ্ত বিবরণ",
  Worker: "সেবাকর্মী",
  "Worker dashboard": "সেবাকর্মীর ড্যাশবোর্ড",
  "Workers handle assigned issues. Completion becomes confirmed after 5 distinct verified citizens approve it.":
    "সেবাকর্মীরা দায়িত্ব পাওয়া অভিযোগের সমাধান করেন। ৫ জন ভিন্ন যাচাইকৃত নাগরিক অনুমোদন করলে কাজ সম্পন্ন হয়েছে বলে নিশ্চিত হয়।",
  "Your NID number is stored as a one-way fingerprint. The image link is visible only to administrators. Use a private link and keep it available during review.":
    "আপনার এনআইডি নম্বর একমুখী ফিঙ্গারপ্রিন্ট হিসেবে সংরক্ষিত হয়। ছবির লিংক শুধু প্রশাসক দেখতে পারবেন। ব্যক্তিগত লিংক ব্যবহার করুন এবং পর্যালোচনার সময় সচল রাখুন।",
  "Your contribution to Dhaka.": "ঢাকার জন্য আপনার অবদান।",
  "Your contributions will appear here.": "আপনার অবদান এখানে দেখা যাবে।",
  "Your neighbourhood, heard.": "আপনার এলাকার কথা পৌঁছে যাক।",
  "The mayor will review your application.":
    "মেয়র আপনার আবেদন পর্যালোচনা করবেন।",
  disagree: "দ্বিমত",
  disputes: "আপত্তি",
  "in 90 days": "টি গত ৯০ দিনে",
  "open ·": "টি অমীমাংসিত ·",
  "support ·": "সমর্থন ·",
  "· up to 30 reports": "· সর্বোচ্চ ৩০টি তথ্য",
  "● Bad": "● খারাপ",
  "● Good": "● ভালো",
  "● Unknown": "● অজানা",
  "/100. Source:": "/১০০। ভিত্তি:",
  "/5 community approvals ·": "/৫ জনের অনুমোদন ·",
  ". Category suggestions can affect this value when model confidence is at least 60%.":
    "। মডেলের আস্থা অন্তত ৬০% হলে তার প্রস্তাবিত শ্রেণি এই মানে প্রভাব ফেলতে পারে।",
  "Road update:": "রাস্তার খবর:",
  "Interactive Dhaka road condition map":
    "ঢাকার রাস্তার অবস্থার ইন্টার‌্যাক্টিভ মানচিত্র",
  "Some street tiles could not load. Community reports are still available below the map.":
    "মানচিত্রের কিছু অংশ আসেনি। মানচিত্রের নিচে এলাকার তথ্য দেখা যাবে।",
  "Retry street map": "মানচিত্র আবার আনুন",
  "Open street map ↗": "রাস্তার মানচিত্র খুলুন ↗",
  "Your browser does not support location access.":
    "আপনার ব্রাউজারে অবস্থান জানার সুবিধা নেই।",
  "Location access failed. You can enter coordinates manually.":
    "আপনার অবস্থান পাওয়া যায়নি। অক্ষাংশ ও দ্রাঘিমাংশ নিজে লিখতে পারেন।",
  "Saved. Thank you for helping your community.":
    "সংরক্ষিত হয়েছে। এলাকার মানুষের পাশে থাকার জন্য ধন্যবাদ।",
  "Saved. The report has been updated.":
    "সংরক্ষিত হয়েছে। তথ্য হালনাগাদ করা হয়েছে।",
  "Please upload evidence or supply an image link.":
    "প্রমাণের ছবি আপলোড করুন অথবা ছবির লিংক দিন।",
  "Please try again.": "আবার চেষ্টা করুন।",
  "Failed to fetch": "সংযোগ করা যায়নি। আবার চেষ্টা করুন।",
  "fetch failed": "সংযোগ করা যায়নি। আবার চেষ্টা করুন।",
  "Invalid request": "তথ্য যাচাই করে আবার চেষ্টা করুন।",
  "The operation was aborted due to timeout":
    "সময়সীমা শেষ হয়েছে। আবার চেষ্টা করুন।",
  "Authentication required": "লগইন প্রয়োজন",
  "Insufficient permissions": "এই কাজের অনুমতি নেই",
  "Too many requests": "অনেকবার অনুরোধ করা হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।",
  "Invalid CSRF token": "নিরাপত্তা যাচাইয়ের মেয়াদ শেষ হয়েছে। আবার চেষ্টা করুন।",
  "Untrusted request origin": "অনুমোদিত ওয়েবসাইট থেকে আবার চেষ্টা করুন।",
  "Authentication temporarily unavailable":
    "লগইন সেবা সাময়িকভাবে বন্ধ আছে। পরে চেষ্টা করুন।",
  "Unknown category": "সমস্যার ধরন পাওয়া যায়নি",
  "Unknown road": "রাস্তা পাওয়া যায়নি",
  "Complaint not found": "অভিযোগ পাওয়া যায়নি",
  "You cannot vote on your own report": "নিজের দেওয়া তথ্যে মতামত দেওয়া যায় না",
  "This report has been marked false": "এই তথ্য মিথ্যা হিসেবে চিহ্নিত হয়েছে",
  "You cannot tag your own report": "নিজের দেওয়া তথ্য এভাবে চিহ্নিত করা যায় না",
  "This report has already been marked false":
    "এই তথ্য আগেই মিথ্যা হিসেবে চিহ্নিত হয়েছে",
  "You have already submitted evidence": "আপনি আগেই প্রমাণ দিয়েছেন",
  "Select an active approved worker": "একজন সক্রিয় অনুমোদিত সেবাকর্মী বেছে নিন",
  "Only open or disputed complaints can be assigned":
    "শুধু নতুন অথবা আপত্তি থাকা অভিযোগের দায়িত্ব দেওয়া যায়",
  "No available workers with a location updated in the last 15 minutes":
    "গত ১৫ মিনিটে অবস্থান জানানো কোনো উপস্থিত সেবাকর্মী পাওয়া যায়নি",
  "A worker cannot resolve their own report":
    "সেবাকর্মী নিজের দেওয়া অভিযোগের সমাধান যাচাই করতে পারবেন না",
  "Only the assigned worker can submit completion":
    "শুধু দায়িত্ব পাওয়া সেবাকর্মী কাজ শেষ হওয়ার তথ্য দিতে পারবেন",
  "Complaint is not ready for completion":
    "এই অভিযোগে এখন কাজ শেষ হওয়ার তথ্য দেওয়া যাবে না",
  "Resolution not found": "কাজ সম্পন্ন হওয়ার তথ্য পাওয়া যায়নি",
  "You cannot verify your own work": "নিজের কাজ নিজে যাচাই করা যায় না",
  "This completion is under review or its report is false":
    "এই কাজ পর্যালোচনাধীন অথবা মূল তথ্য মিথ্যা হিসেবে চিহ্নিত",
  "This completion has already been reviewed by an administrator":
    "প্রশাসক এই কাজের তথ্য আগেই পর্যালোচনা করেছেন",
  "Your application is already pending or approved":
    "আপনার আবেদন অপেক্ষমাণ অথবা অনুমোদিত অবস্থায় আছে",
  "This identity cannot be used for this application":
    "এই পরিচয়ের তথ্য দিয়ে আবেদন করা যাচ্ছে না",
  "Images must be at most 5 MB": "প্রতিটি ছবি সর্বোচ্চ ৫ মেগাবাইট হতে পারবে",
  "Use a JPEG, PNG or WebP image": "JPEG, PNG অথবা WebP ছবি দিন",
  "Image links must use HTTPS without embedded credentials":
    "ছবির জন্য ব্যবহারকারীর পরিচয়বিহীন HTTPS লিংক দিন",
  "Image URL is too long": "ছবির লিংকটি অতিরিক্ত দীর্ঘ",
  "A dislike requires image evidence": "দ্বিমতের সঙ্গে ছবির প্রমাণ প্রয়োজন",
  "Provide a NID number or a private NID image link":
    "এনআইডি নম্বর অথবা এনআইডি ছবির ব্যক্তিগত লিংক দিন",
  "NID links must use a private HTTPS location, not public report uploads":
    "এনআইডির জন্য ব্যক্তিগত HTTPS লিংক দিন",
  "Complaints describe bad conditions; use road_update for good/unknown":
    "অভিযোগে খারাপ অবস্থার তথ্য দিন। ভালো অথবা অজানা অবস্থার জন্য রাস্তার খবর বেছে নিন।",
  "Supply both latitude and longitude": "অক্ষাংশ ও দ্রাঘিমাংশ দুটিই দিন",
  "A clearer picture. Better decisions.": "পরিষ্কার চিত্র। সঠিক সিদ্ধান্ত।",
  "Review evidence, support workers, and see where Dhaka needs attention.":
    "প্রমাণ পর্যালোচনা করুন, সেবাকর্মীদের সহায়তা করুন এবং ঢাকার কোথায় ব্যবস্থা প্রয়োজন তা দেখুন।",
  "Total reports": "মোট অভিযোগ ও তথ্য",
  "Confirmed resolutions": "যাচাইকৃত সমাধান",
  "My reports": "আমার অভিযোগ ও তথ্য",
  "Earlier completion. Work has moved on; its votes are read-only.":
    "এটি আগের কাজের সমাপ্তির তথ্য। নতুন কাজ শুরু হয়েছে; আগের ভোটগুলো শুধু দেখা যাবে।",
  "You reported this incident. Incident voting is available to other citizens.":
    "আপনি এই ঘটনায় অভিযোগ দিয়েছেন। ঘটনার পক্ষে বা বিপক্ষে অন্য নাগরিকেরা ভোট দিতে পারবেন।",
  "You reported this incident. Ask the mayor to reassign this work.":
    "আপনি এই ঘটনায় অভিযোগ দিয়েছেন। কাজটি অন্য কর্মীকে দিতে মেয়রকে অনুরোধ করুন।",
  Accounts: "অ্যাকাউন্ট",
  "Approved workers": "অনুমোদিত সেবাকর্মী",
  "Reports by status": "অবস্থা অনুযায়ী অভিযোগ",
  "Reports by category": "ধরন অনুযায়ী অভিযোগ",
  "No reports yet.": "এখনো কোনো তথ্য জমা পড়েনি।",
  "Where help is needed": "যেখানে সহায়তা প্রয়োজন",
  "reports ·": "টি তথ্য ·",
  resolved: "টি সমাধান",
  "reports are not yet linked to a catalogued road.":
    "টি তথ্য এখনো তালিকাভুক্ত রাস্তার সঙ্গে যুক্ত হয়নি।",
  "Community point leaders": "পয়েন্টে এগিয়ে আছেন যাঁরা",
  pts: "পয়েন্ট",
  "Contributions will appear here.": "অবদান এখানে দেখা যাবে।",
  "Search all reports": "সব অভিযোগ ও তথ্য খুঁজুন",
  "Search by area, road or complaint": "এলাকা, রাস্তা অথবা অভিযোগ দিয়ে খুঁজুন",
  "Open a report to assign a worker or request automatic assignment.":
    "সেবাকর্মীকে দায়িত্ব দিতে অথবা স্বয়ংক্রিয়ভাবে দায়িত্ব দেওয়ার অনুরোধ করতে অভিযোগটি খুলুন।",
  "Search accounts": "অ্যাকাউন্ট খুঁজুন",
  "Name, email or phone": "নাম, ইমেইল অথবা ফোন নম্বর",
  "No phone supplied": "ফোন নম্বর দেওয়া হয়নি",
  Active: "সক্রিয়",
  Blocked: "ব্লক করা হয়েছে",
  Block: "ব্লক করুন",
  Unblock: "ব্লক তুলে দিন",
  Reason: "কারণ",
  "Block account & revoke sessions":
    "অ্যাকাউন্ট ব্লক করুন ও সব সেশন বাতিল করুন",
  "Unblock account": "অ্যাকাউন্টের ব্লক তুলে দিন",
  "NID fingerprint supplied": "এনআইডি নম্বরের সুরক্ষিত ছাপ দেওয়া হয়েছে",
  "Image-based application": "পরিচয়পত্রের ছবিসহ আবেদন",
  "Inspect private identity document ↗": "ব্যক্তিগত পরিচয়পত্র দেখুন ↗",
  "Review notes": "পর্যালোচনার মন্তব্য",
  Decision: "সিদ্ধান্ত",
  "Approve worker": "সেবাকর্মী হিসেবে অনুমোদন দিন",
  "Reject application": "আবেদন প্রত্যাখ্যান করুন",
  "Save decision": "সিদ্ধান্ত সংরক্ষণ করুন",
  "Review the original report, community votes and image evidence. Accepting a disliked report marks it false; you can also block the reported account here.":
    "মূল প্রতিবেদন, নাগরিকদের ভোট ও ছবির প্রমাণ পর্যালোচনা করুন। দ্বিমত পাওয়া প্রতিবেদন গ্রহণ করলে সেটি মিথ্যা হিসেবে চিহ্নিত হয়; এখান থেকেই অভিযুক্ত অ্যাকাউন্ট ব্লক করতে পারেন।",
  "Open original complaint →": "মূল অভিযোগ খুলুন →",
  "Image evidence": "ছবির প্রমাণ",
  "View image ↗": "ছবি দেখুন ↗",
  Outcome: "ফলাফল",
  "Evidence accepted / reviewed": "প্রমাণ গৃহীত / পর্যালোচিত",
  "Dismiss case": "অভিযোগ খারিজ করুন",
  "Save review": "পর্যালোচনা সংরক্ষণ করুন",
  "Under review: 5 citizens disagreed with this report. The mayor will decide; until then it does not change the road map.":
    "পর্যালোচনাধীন: ৫ জন নাগরিক এই প্রতিবেদনের সঙ্গে দ্বিমত জানিয়েছেন। মেয়র সিদ্ধান্ত নেবেন; ততক্ষণ এটি রাস্তার মানচিত্রে প্রভাব ফেলবে না।",
  Verified: "যাচাইকৃত",
  "Confirm report": "প্রতিবেদন নিশ্চিত করুন",
  "/5 citizens": "/৫ নাগরিক",
  "/3 workers confirmed": "/৩ সেবাকর্মী নিশ্চিত করেছেন",
  "Also block this account and revoke its sessions":
    "এই অ্যাকাউন্টও ব্লক করুন ও সব সেশন বাতিল করুন",
  "Community votes:": "নাগরিকদের ভোট:",
  dislikes: "দ্বিমত",
  "citizen confirmations": "নাগরিকের নিশ্চিতকরণ",
  "worker confirmations": "সেবাকর্মীর নিশ্চিতকরণ",
  "Workers dispute a report with false-information evidence instead":
    "সেবাকর্মীরা দ্বিমতের বদলে মিথ্যা তথ্যের প্রমাণ জমা দিন",
  "Block the reporter only when the case is actioned":
    "শুধু গৃহীত পর্যালোচনায় প্রতিবেদনদাতাকে ব্লক করা যায়",
  "Add an area": "নতুন এলাকা যোগ করুন",
  Name: "নাম",
  "Ward (optional)": "ওয়ার্ড (ঐচ্ছিক)",
  "Add area": "এলাকা যোগ করুন",
  "Add a road": "নতুন রাস্তা যোগ করুন",
  "Road name": "রাস্তার নাম",
  Area: "এলাকা",
  "Select an area": "এলাকা বেছে নিন",
  "Add road": "রাস্তা যোগ করুন",
  "Road catalog": "রাস্তার তালিকা",
  open: "অমীমাংসিত",
  "User not found": "ব্যবহারকারী পাওয়া যায়নি",
  "Administrator accounts cannot be blocked here":
    "এখান থেকে প্রশাসকের অ্যাকাউন্ট ব্লক করা যায় না",
  "Application not found": "আবেদন পাওয়া যায়নি",
  "Application has already been reviewed": "আবেদনটি আগেই পর্যালোচনা করা হয়েছে",
  "Applicant is not an active citizen": "আবেদনকারী সক্রিয় নাগরিক নন",
  "An entry with this name already exists": "এই নামে আগে থেকেই তথ্য রয়েছে",
  "Unknown area": "এলাকা পাওয়া যায়নি",
  "Case not found": "অভিযোগের পর্যালোচনা পাওয়া যায়নি",
  "Case has already been reviewed": "অভিযোগটি আগেই পর্যালোচনা করা হয়েছে",
  "This complaint has moved on; record the review as actioned":
    "এই অভিযোগের অবস্থা বদলেছে; পর্যালোচনাটি গৃহীত হিসেবে সংরক্ষণ করুন",
  "Choose a photo": "ছবি বেছে নিন",
  "No photo selected": "কোনো ছবি বাছাই করা হয়নি",
  "Tell us what happened": "কী হয়েছে জানান",
  "A few details help the right team take action.":
    "কিছু তথ্য সঠিক দলকে ব্যবস্থা নিতে সাহায্য করে।",
  "Road update": "রাস্তার খবর",
  "Flag a problem to be fixed": "সমাধানের জন্য সমস্যা জানান",
  "Share the latest road condition": "রাস্তার বর্তমান অবস্থা জানান",
  "Describe the problem, when you noticed it, and who is affected.":
    "সমস্যাটি কী, কখন দেখেছেন এবং কারা ভুগছেন তা লিখুন।",
  "Road, area, or a nearby landmark": "রাস্তা, এলাকা অথবা কাছের পরিচিত স্থান",
  "Pin the exact spot": "সঠিক জায়গা চিহ্নিত করুন",
  "Click the map to drop a pin. Drag it to adjust.":
    "মানচিত্রে ক্লিক করে পিন বসান। টেনে সঠিক জায়গায় নিন।",
  "Choose report location on the map": "মানচিত্রে অভিযোগের স্থান বেছে নিন",
  "Selected report location. Drag to adjust.":
    "অভিযোগের নির্বাচিত স্থান। টেনে অবস্থান ঠিক করুন।",
  "Zoom in": "বড় করে দেখুন",
  "Zoom out": "ছোট করে দেখুন",
  "Use map centre": "মানচিত্রের মাঝের জায়গা বাছুন",
  "Loading map…": "মানচিত্র আসছে…",
  "Map unavailable? Use your current location or enter coordinates below.":
    "মানচিত্র আসছে না? বর্তমান অবস্থান ব্যবহার করুন অথবা নিচে অক্ষাংশ ও দ্রাঘিমাংশ লিখুন।",
  "Location selected": "জায়গা বাছাই করা হয়েছে",
  "No location selected yet": "এখনো জায়গা বাছাই করা হয়নি",
  "Finding your location…": "আপনার অবস্থান খোঁজা হচ্ছে…",
  "Or choose a known road": "অথবা তালিকা থেকে রাস্তা বাছুন",
  "Enter coordinates manually": "অক্ষাংশ ও দ্রাঘিমাংশ লিখুন",
  "Location access failed. Pick a place on the map or enter coordinates.":
    "আপনার অবস্থান পাওয়া যায়নি। মানচিত্রে জায়গা বাছুন অথবা অক্ষাংশ ও দ্রাঘিমাংশ লিখুন।",
  "Choose a location on the map or enter valid Dhaka coordinates.":
    "মানচিত্রে জায়গা বাছুন অথবা ঢাকার সঠিক অক্ষাংশ ও দ্রাঘিমাংশ লিখুন।",
  "Add a little evidence": "প্রমাণ যোগ করুন",
  Optional: "ঐচ্ছিক",
  "A clear photo makes your report easier to understand.":
    "একটি স্পষ্ট ছবি অভিযোগটি বুঝতে সাহায্য করে।",
  "JPEG, PNG or WebP · up to 5 MB": "JPEG, PNG অথবা WebP · সর্বোচ্চ ৫ মেগাবাইট",
  "Have an image link instead?": "ছবির লিংক আছে?",
  "Your city. Your contribution.": "আপনার শহর। আপনার অবদান।",
  "Add at most 5 images in total.": "সব মিলিয়ে সর্বোচ্চ ৫টি ছবি দিন।",
  "DHAKA · LIVE CITY MAP": "ঢাকা · সরাসরি নগর মানচিত্র",
  "Dhaka city map": "ঢাকার মানচিত্র",
  "Roads in this view": "এই তালিকার রাস্তা",
  "Needs attention": "ব্যবস্থা প্রয়োজন",
  "Good conditions": "ভালো অবস্থা",
  "Reports shown": "দেখানো তথ্য",
  "Dhaka map workspace": "ঢাকার মানচিত্রের কর্মক্ষেত্র",
  "Filter road conditions": "রাস্তার অবস্থা বাছুন",
  "Search the map": "মানচিত্রে খুঁজুন",
  "Search a road, area or report": "রাস্তা, এলাকা বা অভিযোগ খুঁজুন",
  "Clear search": "খোঁজ মুছুন",
  "No roads match your search.": "আপনার খোঁজের সাথে কোনো রাস্তা মেলেনি।",
  "No matching roads to avoid right now.":
    "আপনার খোঁজের সাথে মেলা কোনো রাস্তা এখন এড়িয়ে চলার দরকার নেই।",
  "Try another road name or clear your search.":
    "অন্য রাস্তার নাম লিখে খুঁজুন অথবা খোঁজ মুছে ফেলুন।",
  "Public map · No account needed":
    "উন্মুক্ত মানচিত্র · অ্যাকাউন্ট প্রয়োজন নেই",
  "Map activity": "মানচিত্রের তথ্য",
  "Updates every 20s": "প্রতি ২০ সেকেন্ডে আপডেট",
  "Recent reports": "সাম্প্রতিক তথ্য",
  Roads: "রাস্তা",
  "Road conditions": "রাস্তার অবস্থা",
  "View report": "বিস্তারিত দেখুন",
  "Nothing in this view yet": "এখানে এখনো তথ্য নেই",
  "Try another search or show all conditions.":
    "অন্য কিছু খুঁজুন অথবা সব অবস্থা দেখুন।",
  "Community reports will appear here as people share updates.":
    "এলাকাবাসীর দেওয়া অভিযোগ ও রাস্তার খবর এখানে দেখা যাবে।",
  "Roads will appear here when the city road catalog is added.":
    "শহরের রাস্তার তালিকা যোগ হলে এখানে দেখা যাবে।",
  "Clear filters": "সব তথ্য দেখুন",
  "Share a local update": "এলাকার খবর জানান",
  "Map style": "মানচিত্রের ধরন",
  Auto: "স্বয়ংক্রিয়",
  Streets: "রাস্তা",
  Light: "হালকা",
  Dark: "গাঢ়",
  "Follows the site's light or dark theme":
    "সাইটের হালকা বা গাঢ় থিম অনুসরণ করে",
  "Traffic & water": "যানজট ও জলাবদ্ধতা",
  "Status source": "তথ্যের উৎস",
  Waterlogging: "জলাবদ্ধতা",
  "Reported · last 4 h": "অভিযোগ · গত ৪ ঘণ্টা",
  "Usual at this time": "এই সময়ে সাধারণত",
  "Now · weather + history": "এখন · আবহাওয়া + ইতিহাস",
  "Dhaka now": "ঢাকা এখন",
  "Roads to avoid now": "এখন যে রাস্তাগুলো এড়িয়ে চলুন",
  "No main road needs avoiding right now.":
    "এই মুহূর্তে কোনো প্রধান সড়ক এড়িয়ে চলার দরকার নেই।",
  "Jam reported": "যানজটের খবর এসেছে",
  "Waterlogging reported": "জলাবদ্ধতার খবর এসেছে",
  "Jam likely now": "এখন যানজটের সম্ভাবনা",
  "Waterlogging likely now": "এখন জলাবদ্ধতার সম্ভাবনা",
  "Reports from people on the road come first. “Likely” is a prediction from current weather and the synthetic history.":
    "রাস্তায় থাকা মানুষের খবর আগে দেখানো হয়। “সম্ভাবনা” হলো এখনকার আবহাওয়া ও কৃত্রিম ইতিহাস থেকে করা অনুমান।",
  "Weather is unavailable, so this list uses reports only.":
    "আবহাওয়ার তথ্য নেই, তাই তালিকাটি শুধু খবরের ভিত্তিতে।",
  PREDICTION: "অনুমান",
  Now: "এখন",
  "no rain": "বৃষ্টি নেই",
  "light rain": "হালকা বৃষ্টি",
  "heavy rain": "ভারী বৃষ্টি",
  "Current rain from Open-Meteo, an open-source weather API, picks the matching part of the synthetic history: how often each road was jammed or waterlogged at this hour with this much rain. A prediction, not a measurement; community reports show actual conditions.":
    "উন্মুক্ত আবহাওয়া সেবা Open-Meteo-র এখনকার বৃষ্টি অনুযায়ী কৃত্রিম ইতিহাসের মিল থাকা অংশ বেছে নেওয়া হয়: এই সময়ে এতটা বৃষ্টিতে প্রতিটি রাস্তায় কতবার যানজট বা জলাবদ্ধতা হয়েছে। এটি অনুমান, পরিমাপ নয়; আসল অবস্থা জানায় নাগরিকদের খবর।",
  Reported: "অভিযোগ এসেছে",
  "Reported clear": "স্বাভাবিক বলে জানানো হয়েছে",
  "No recent report": "সাম্প্রতিক অভিযোগ নেই",
  High: "বেশি",
  Moderate: "মাঝারি",
  Low: "কম",
  "No data": "তথ্য নেই",
  "● Reported": "● অভিযোগ এসেছে",
  "● Reported clear": "● স্বাভাবিক বলে জানানো হয়েছে",
  "● Stale or no recent report": "● পুরোনো বা সাম্প্রতিক খবর নেই",
  "● High": "● বেশি",
  "● Moderate": "● মাঝারি",
  "● Low": "● কম",
  "● No data": "● তথ্য নেই",
  Usual: "সাধারণত",
  "Rain 3 h": "৩ ঘণ্টার বৃষ্টি",
  until: "পর্যন্ত",
  clear: "স্বাভাবিক",
  none: "নেই",
  mm: "মিমি",
  "Citizens' reports from the last 4 hours. A newer “clear” update clears the road; each report expires after 4 hours.":
    "গত ৪ ঘণ্টায় নাগরিকদের পাঠানো খবর। পরে “স্বাভাবিক” খবর এলে রাস্তাটি স্বাভাবিক দেখায়; প্রতিটি খবর ৪ ঘণ্টা পর মেয়াদোত্তীর্ণ হয়।",
  "SYNTHETIC HISTORY": "কৃত্রিম ইতিহাস",
  "How often this road was jammed or waterlogged in a generated two-year Dhaka history, for this hour and kind of day. Not observed data.":
    "তৈরি করা দুই বছরের ঢাকার ইতিহাসে এই সময়ে ও এই ধরনের দিনে রাস্তাটিতে কতবার যানজট বা জলাবদ্ধতা হয়েছে। এটি পর্যবেক্ষিত তথ্য নয়।",
  "Live rainfall from Open-Meteo is not available right now.":
    "Open-Meteo থেকে এখনকার বৃষ্টির তথ্য পাওয়া যাচ্ছে না।",
  "Showing the last rainfall update; Open-Meteo could not be reached.":
    "Open-Meteo-তে সংযোগ হয়নি; সর্বশেষ বৃষ্টির তথ্য দেখানো হচ্ছে।",
  "workdays (Sunday–Thursday)": "কর্মদিবস (রবি–বৃহস্পতি)",
  Fridays: "শুক্রবার",
  Saturdays: "শনিবার",
  "dry season": "শুষ্ক মৌসুম",
  "pre-monsoon": "বর্ষার আগে",
  monsoon: "বর্ষা",
  "post-monsoon": "বর্ষার পরে",
  "Waterlogging · three sources": "জলাবদ্ধতা · তিনটি উৎস",
  "Traffic · three sources": "যানজট · তিনটি উৎস",
  "Compare three sources": "তিনটি উৎস মিলিয়ে দেখুন",
  "Colours follow the source and hazard you choose.":
    "আপনার বেছে নেওয়া উৎস ও সমস্যা অনুযায়ী রং দেখানো হয়।",
  Stale: "পুরোনো তথ্য",
  stale: "পুরোনো",
  "Last observed": "সর্বশেষ দেখা",
  "older than 4 hours": "৪ ঘণ্টার বেশি আগের",
  "After that the road shows as stale with the time it was last observed.":
    "এরপর রাস্তাটি পুরোনো তথ্য হিসেবে দেখায় এবং সর্বশেষ কখন দেখা হয়েছিল তা জানায়।",
  "Based on": "তথ্যের ভিত্তি",
  "Unresolved complaints": "অমীমাংসিত অভিযোগ",
  "Citizen road update": "নাগরিকের দেওয়া রাস্তার খবর",
  "Confirmed repair": "যাচাইকৃত মেরামত",
  "Complaint counts": "অভিযোগের সংখ্যা",
  Complaints: "অভিযোগ",
  Reports: "অভিযোগ",
  "Repair jobs": "মেরামতের কাজ",
  Range: "সীমা",
  "Reports per road": "রাস্তাভিত্তিক অভিযোগ",
  "reports per road": "প্রতি রাস্তায় অভিযোগ",
  "Complaint reports · unresolved problems": "অভিযোগ · অমীমাংসিত সমস্যা",
  "Compare complaint counts": "অভিযোগের সংখ্যা মিলিয়ে দেখুন",
  "Colours show how many valid reports are still unresolved.":
    "কতগুলো সঠিক অভিযোগ এখনো অমীমাংসিত, রং তা দেখায়।",
  "Complaint data is missing for this road.":
    "এই রাস্তার অভিযোগের তথ্য পাওয়া যায়নি।",
  "Valid complaint reports on unresolved problems, including several people reporting the same one. Repair jobs count each problem once. False, resolved and hidden reports and road updates are not counted.":
    "অমীমাংসিত সমস্যার সঠিক অভিযোগ, একই সমস্যা একাধিক মানুষ জানালেও সব গোনা হয়। মেরামতের কাজে প্রতিটি সমস্যা একবার গোনা হয়। মিথ্যা, সমাধান হওয়া ও লুকানো অভিযোগ এবং রাস্তার খবর গোনা হয় না।",
  "Next 60 minutes": "আগামী ৬০ মিনিট",
  "60 minutes ahead": "৬০ মিনিট পরের",
  "60-minute forecast": "৬০ মিনিটের পূর্বাভাস",
  "Look 60 minutes ahead": "৬০ মিনিট পরের অবস্থা দেখুন",
  "Waterlogging · 60-minute forecast": "জলাবদ্ধতা · ৬০ মিনিটের পূর্বাভাস",
  "Traffic · 60-minute forecast": "যানজট · ৬০ মিনিটের পূর্বাভাস",
  "SYNTHETIC FORECAST · DEMO": "কৃত্রিম পূর্বাভাস · ডেমো",
  "What might it be like in an hour?": "এক ঘণ্টা পর কেমন হতে পারে?",
  "Trained on simulated road history. This is an estimate, not a live observation.":
    "কৃত্রিমভাবে তৈরি রাস্তার ইতিহাসে প্রশিক্ষিত। এটি একটি অনুমান, সরাসরি দেখা তথ্য নয়।",
  "Forecast start": "পূর্বাভাসের শুরু",
  "From now": "এখন থেকে",
  "Another time": "অন্য সময়",
  "Forecast from · Asia/Dhaka (UTC+6)": "যে সময় থেকে পূর্বাভাস · ঢাকা (UTC+6)",
  "Show forecast": "পূর্বাভাস দেখুন",
  "Forecast for": "যে সময়ের জন্য",
  Issued: "তৈরির সময়",
  "Data source": "তথ্যের উৎস",
  "Synthetic road history": "রাস্তার কৃত্রিম ইতিহাস",
  "Recent inputs": "সাম্প্রতিক তথ্য",
  "Roads with recent reports": "সাম্প্রতিক খবর আছে এমন রাস্তা",
  "Open-Meteo rainfall": "Open-Meteo-র বৃষ্টির তথ্য",
  "last known Open-Meteo rainfall": "Open-Meteo-র সর্বশেষ বৃষ্টির তথ্য",
  "rainfall unavailable": "বৃষ্টির তথ্য নেই",
  "rainfall not used for this time":
    "এই সময়ের জন্য বৃষ্টির তথ্য ব্যবহার হয়নি",
  "Held-out test": "আলাদা রাখা তথ্যে পরীক্ষা",
  "Brier score": "ব্রায়ার স্কোর",
  "road-by-hour average": "রাস্তা ও ঘণ্টাভিত্তিক গড়",
  "lower is better": "কম হলে ভালো",
  "trained on": "প্রশিক্ষণ",
  "tested on": "পরীক্ষা",
  "road-hours": "রাস্তা-ঘণ্টা",
  Model: "মডেল",
  problem: "সমস্যা",
  "Insufficient history": "পর্যাপ্ত ইতিহাস নেই",
  "No forecast": "পূর্বাভাস নেই",
  "Uses a citizen report from": "ব্যবহৃত নাগরিকের খবরের সময়",
  "Live updates and complaint counts still work on the other map layers.":
    "মানচিত্রের অন্য স্তরে সরাসরি খবর ও অভিযোগের সংখ্যা এখনো দেখা যাচ্ছে।",
  "The 60-minute forecast learns from simulated history for Airport Road and Mirpur Road. Other roads show insufficient history.":
    "৬০ মিনিটের পূর্বাভাস বিমানবন্দর সড়ক ও মিরপুর রোডের কৃত্রিম ইতিহাস থেকে শেখে। অন্য রাস্তায় পর্যাপ্ত ইতিহাস নেই দেখায়।",
  "Road status by source": "উৎস অনুযায়ী রাস্তার অবস্থা",
  "Traffic & water compares three sources: citizens' reports from the last 4 hours, a synthetic history for the current hour, and a prediction for now from the open-source Open-Meteo weather API and that history.":
    "যানজট ও জলাবদ্ধতা তিনটি উৎস মিলিয়ে দেখায়: গত ৪ ঘণ্টায় নাগরিকদের খবর, বর্তমান সময়ের কৃত্রিম ইতিহাস এবং উন্মুক্ত Open-Meteo আবহাওয়া সেবা ও সেই ইতিহাস থেকে এখনকার অনুমান।",
  "Road prediction is unavailable because the road-risk model is not loaded. Retrain or reload the model, then try again.":
    "রাস্তার ঝুঁকির মডেল লোড না থাকায় পূর্বাভাস পাওয়া যাচ্ছে না। মডেলটি আবার প্রশিক্ষণ বা লোড করে আবার চেষ্টা করুন।",
  "The ML service could not complete this prediction. Try again.":
    "এমএল সেবা এই পূর্বাভাস সম্পন্ন করতে পারেনি। আবার চেষ্টা করুন।",
  "Choose a time within seven days of now":
    "এখন থেকে সাত দিনের মধ্যে একটি সময় বেছে নিন",
  "Forecast horizon must be 30, 60 or 120 minutes":
    "পূর্বাভাসের সময়সীমা ৩০, ৬০ বা ১২০ মিনিট হতে হবে",
  "The loaded road-risk model supports only the 60-minute horizon. Choose 60 minutes, or retrain the model with the supplied dataset.":
    "লোড করা রাস্তার ঝুঁকির মডেল শুধু ৬০ মিনিটের পূর্বাভাস দিতে পারে। ৬০ মিনিট বেছে নিন, অথবা সরবরাহকৃত ডেটাসেট দিয়ে মডেলটি আবার প্রশিক্ষণ দিন।",
  "Check the date, horizon and rainfall, then try again.":
    "তারিখ, সময়সীমা ও বৃষ্টির পরিমাণ যাচাই করে আবার চেষ্টা করুন।",
  "Technical details": "কারিগরি বিস্তারিত",
  "You choose this amount. It is not taken from the Dhaka weather widget or any live weather feed.":
    "এই পরিমাণ আপনি নির্ধারণ করেন। এটি ঢাকার আবহাওয়া উইজেট বা কোনো সরাসরি আবহাওয়ার তথ্য থেকে নেওয়া হয় না।",
  "How are conditions determined?": "রাস্তার অবস্থা কীভাবে নির্ধারিত হয়?",
  "Reset view": "আগের দৃশ্যে ফিরুন",
  "Some street tiles could not load. Reports are still available in the activity panel.":
    "মানচিত্রের কিছু অংশ আসেনি। পাশের তথ্য তালিকায় অভিযোগগুলো দেখা যাবে।",
  "Passwords do not match.": "পাসওয়ার্ড দুটি মিলছে না।",
  "Add your NID number or a private HTTPS link to your NID image.":
    "আপনার এনআইডি নম্বর অথবা এনআইডি ছবির ব্যক্তিগত HTTPS লিংক দিন।",
  "Too many attempts. Wait a few minutes and try again.":
    "অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
  "Could not connect. Please try again.": "সংযোগ করা যায়নি। আবার চেষ্টা করুন।",
  "Please fill out this field.": "এই ঘরটি পূরণ করুন।",
  "Enter a valid link.": "একটি সঠিক লিংক দিন।",
  "Enter a valid email address.": "একটি সঠিক ইমেইল ঠিকানা দিন।",
  "Enter a valid value.": "সঠিক তথ্য দিন।",
  "Minimum characters:": "সর্বনিম্ন অক্ষর:",
  "Maximum characters:": "সর্বোচ্চ অক্ষর:",
  "Minimum value:": "সর্বনিম্ন মান:",
  "Maximum value:": "সর্বোচ্চ মান:",
  "Use a 10, 13 or 17 digit NID number.":
    "১০, ১৩ অথবা ১৭ সংখ্যার এনআইডি নম্বর দিন।",
  "Road prediction service is not reachable. Start the ML service, then try again.":
    "রাস্তার পূর্বাভাস সেবা পাওয়া যাচ্ছে না। এমএল সেবা চালু করে আবার চেষ্টা করুন।",
  "The ML service returned an invalid prediction response. Try again.":
    "এমএল সেবা থেকে সঠিক পূর্বাভাস পাওয়া যায়নি। আবার চেষ্টা করুন।",
  "Road prediction unavailable. The road-risk model is not loaded.":
    "রাস্তার পূর্বাভাস পাওয়া যাচ্ছে না। ঝুঁকি মডেলটি লোড করা নেই।",
  "The road-risk model is not loaded.": "রাস্তার ঝুঁকি মডেলটি লোড করা নেই।",
  "Recover with a password you remember.":
    "মনে থাকা পাসওয়ার্ড দিয়ে অ্যাকাউন্ট উদ্ধার করুন।",
  "Use your current password or one of your last four passwords, your date of birth, and a link delivered to your email.":
    "বর্তমান বা আগের ৪টি পাসওয়ার্ডের একটি, জন্মতারিখ ও ইমেইলে পাঠানো লিংক ব্যবহার করুন।",
  "Check your inbox": "ইনবক্স দেখুন",
  "If your details match an eligible account, a single-use password reset link will arrive by email.":
    "তথ্য মিলে গেলে পাসওয়ার্ড পরিবর্তনের একটি একক ব্যবহারের লিংক ইমেইলে পাঠানো হবে।",
  "Enter email token": "ইমেইল টোকেন দিন",
  Email: "ইমেইল",
  "Date of birth": "জন্মতারিখ",
  "A password you remember": "মনে থাকা একটি পাসওয়ার্ড",
  "These details do not sign you in. You must still open the email link and choose a new password.":
    "এই তথ্যে সরাসরি লগইন হবে না। ইমেইল লিংক খুলে নতুন পাসওয়ার্ড দিতে হবে।",
  "Checking…": "যাচাই করা হচ্ছে…",
  "Request recovery email": "অ্যাকাউন্ট উদ্ধারের ইমেইল পাঠান",
  "Use ordinary email password reset":
    "সাধারণ ইমেইল পাসওয়ার্ড পরিবর্তন ব্যবহার করুন",
  "You have not submitted any reports yet.":
    "আপনি এখনো কোনো অভিযোগ বা তথ্য জমা দেননি।",
  Notifications: "বিজ্ঞপ্তি",
  "Updates on work assignments and completed reports.":
    "কাজের দায়িত্ব এবং সম্পন্ন হওয়া প্রতিবেদনের হালনাগাদ তথ্য।",
  Unread: "অপঠিত",
  Read: "পঠিত",
  "Mark as read": "পঠিত হিসেবে চিহ্নিত করুন",
  "Marking…": "চিহ্নিত হচ্ছে…",
  "No notifications yet.": "এখনো কোনো বিজ্ঞপ্তি নেই।",
  "Unread notifications": "অপঠিত বিজ্ঞপ্তি",
  "Total notifications": "মোট বিজ্ঞপ্তি",
  "Could not load notifications.": "বিজ্ঞপ্তি লোড করা যায়নি।",
  "That page is empty. Returned to the previous page.":
    "এই পৃষ্ঠায় কোনো তথ্য নেই। আগের পৃষ্ঠায় ফিরিয়ে নেওয়া হয়েছে।",
  Refresh: "রিফ্রেশ",
  "Worker coverage watch": "কর্মী উপস্থিতি পর্যবেক্ষণ",
  "Zero worker coverage during high demand":
    "উচ্চ চাহিদার সময়ে কোনো কর্মী পাওয়া যাচ্ছে না",
  "No coverage alert right now": "এই মুহূর্তে কোনো অনুপস্থিতি সতর্কতা নেই",
  "Unassigned incidents (window)": "অনিয়োজিত অভিযোগ (সময়সীমা)",
  "Unavailable since": "অনুপস্থিত শুরু",
  "Counted today": "আজকের হিসাবকৃত সময়",
  "Informational only. No automatic penalties or assignment changes are applied.":
    "শুধুমাত্র তথ্যের জন্য। কোনো স্বয়ংক্রিয় শাস্তি বা নিয়োগের পরিবর্তন হয় না।",
  "Outside Dhaka monitoring hours (06:00–20:00).":
    "ঢাকার পর্যবেক্ষণ সময়সীমার (সকাল ০৬:০০–রাত ২০:০০) বাইরে।",
  "No active approved workers are registered yet.":
    "এখনো কোনো সক্রিয় অনুমোদিত কর্মী নিবন্ধিত নেই।",
  "At least one approved worker is not marked unavailable.":
    "কমপক্ষে একজন অনুমোদিত কর্মী অনুপস্থিত হিসেবে চিহ্নিত নন।",
  "Unassigned backlog is below the high-demand threshold.":
    "অনিয়োজিত অভিযোগের সংখ্যা উচ্চ চাহিদার সীমার নিচে আছে।",
  "All approved workers are unavailable, but none has reached one continuous hour today yet.":
    "সব অনুমোদিত কর্মী অনুপস্থিত, তবে আজ এখনো কেউ টানা ১ ঘণ্টা পূর্ণ করেননি।",
  h: "ঘণ্টা",
  min: "মিনিট",
  "unassigned incidents in the last": "টি অনিয়োজিত অভিযোগ শেষ",
  "minutes · all": "মিনিটে · সব",
  "approved workers marked unavailable (06:00–20:00 Dhaka).":
    "জন অনুমোদিত কর্মী অনুপস্থিত চিহ্নিত (০৬:০০–২০:০০ ঢাকা)।",
  "Backlog:": "বকেয়া অভিযোগ:",
  "Threshold:": "সতর্কতা সীমা:",
  "Could not mark notification as read.":
    "বিজ্ঞপ্তিটি পঠিত হিসেবে চিহ্নিত করা যায়নি।",
  "A complaint has been assigned to you.":
    "আপনাকে একটি অভিযোগের দায়িত্ব দেওয়া হয়েছে।",
  "A complaint has been reassigned to you.":
    "একটি অভিযোগের দায়িত্ব পরিবর্তন করে আপনাকে দেওয়া হয়েছে।",
  "A complaint assigned to you has been reassigned to another worker.":
    "আপনার দায়িত্বে থাকা একটি অভিযোগ অন্য সেবাকর্মীকে দেওয়া হয়েছে।",
  "Work has been completed on your reported issue and is awaiting community review.":
    "আপনার জানানো সমস্যার কাজ সম্পন্ন হয়েছে এবং কমিউনিটি যাচাইয়ের অপেক্ষায় আছে।",
};

export function civicValidationMessage(
  validity: Partial<ValidityState>,
  field: {
    name?: string;
    type?: string;
    minLength?: number;
    maxLength?: number;
    min?: string;
    max?: string;
  },
  language: CivicLanguage,
) {
  const tr = (text: string) => civicText(text, language);
  if (validity.valueMissing) return tr("Please fill out this field.");
  if (validity.tooShort)
    return `${tr("Minimum characters:")} ${civicNumber(field.minLength ?? 0, language)}`;
  if (validity.tooLong)
    return `${tr("Maximum characters:")} ${civicNumber(field.maxLength ?? 0, language)}`;
  if (validity.rangeUnderflow)
    return `${tr("Minimum value:")} ${civicNumber(Number(field.min), language)}`;
  if (validity.rangeOverflow)
    return `${tr("Maximum value:")} ${civicNumber(Number(field.max), language)}`;
  if (validity.patternMismatch && field.name === "nid_number")
    return tr("Use a 10, 13 or 17 digit NID number.");
  if (validity.typeMismatch && field.type === "url")
    return tr("Enter a valid link.");
  if (
    validity.typeMismatch &&
    (field.type === "email" || field.name === "email")
  )
    return tr("Enter a valid email address.");
  return tr("Enter a valid value.");
}

export function civicNumber(value: number, language: CivicLanguage = "en") {
  return new Intl.NumberFormat(language === "bn" ? "bn-BD" : "en-GB").format(
    value,
  );
}
export function civicDate(value: number, language: CivicLanguage = "en") {
  return new Date(value * 1000).toLocaleString(
    language === "bn" ? "bn-BD" : "en-GB",
    { timeZone: "Asia/Dhaka" },
  );
}
export function civicLabel(
  value: string,
  language: CivicLanguage = "en",
  fallback?: string,
) {
  return (
    labels[value]?.[language === "bn" ? 1 : 0] ??
    fallback ??
    value.replaceAll("_", " ")
  );
}
export function civicText(
  value: string,
  language: CivicLanguage = "en",
): string {
  if (language === "en") return value;
  const key = value.trim();
  const translated = civicTranslations[key];
  if (translated) return value.replace(key, translated);
  if (key.startsWith("Value error, "))
    return civicText(key.slice(13), language);
  if (key.startsWith("Road prediction unavailable."))
    return "রাস্তার পূর্বাভাস সাময়িকভাবে পাওয়া যাচ্ছে না। পরে আবার চেষ্টা করুন।";
  if (key.startsWith("The ML service could not complete this prediction"))
    return "এমএল সেবা থেকে পূর্বাভাস সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।";
  if (/String should match pattern|valid URL|Input should be a valid/.test(key))
    return "তথ্যের ধরন সঠিক নয়। দেওয়া নির্দেশনা অনুযায়ী লিখুন।";
  const length = key.match(
    /String should have (at least|at most) (\d+) characters/,
  );
  if (length)
    return `${length[1] === "at least" ? "কমপক্ষে" : "সর্বোচ্চ"} ${civicNumber(Number(length[2]), language)} অক্ষর ব্যবহার করুন।`;
  const bound = key.match(
    /Input should be (greater than or equal to|less than or equal to) ([\d.]+)/,
  );
  if (bound)
    return `${bound[1].startsWith("greater") ? "ন্যূনতম" : "সর্বোচ্চ"} মান ${civicNumber(Number(bound[2]), language)} হতে হবে।`;
  if (key.includes(": Value error, "))
    return civicText(
      key.split(": Value error, ").slice(1).join(": Value error, "),
      language,
    );
  if (key.includes("Field required")) return "প্রয়োজনীয় সব তথ্য পূরণ করুন।";
  return value;
}
