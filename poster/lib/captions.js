// Hindi captions.
//
// Seeker content is Hindi only. A Hindi card with an English caption sends a
// mixed signal to exactly the audience the account exists for, and the caption
// is where the link lives, so it is the part that has to be readable.
//
// The caption is assembled from the post's own Hindi title and URL. Nothing
// here paraphrases the article: the only sentences written by hand are the two
// fixed lines below, which make no factual claim.

/** Evergreen tags. Deliberately small and stable rather than a churn of trends. */
const BASE_TAGS = [
  "#नौकरी", "#जॉब", "#Jobs24India", "#सरकारीनौकरी_नहीं", "#प्राइवेटजॉब",
  "#दिल्लीNCR", "#फ्रेशरजॉब", "#JobSearchIndia",
];

/** Category-specific tags, keyed on the blog category label the API returns. */
const TAGS_BY_TAG = {
  "Delivery Jobs": ["#डिलीवरीजॉब", "#DeliveryJobs", "#Zomato", "#Swiggy", "#Blinkit"],
  "Driver Jobs": ["#ड्राइवरजॉब", "#DriverJobs", "#कैबड्राइवर"],
  "Security Guard Jobs": ["#सिक्योरिटीगार्ड", "#SecurityJobs", "#गार्डजॉब"],
  "Warehouse & Logistics": ["#वेयरहाउसजॉब", "#WarehouseJobs", "#लोडरजॉब"],
  "Telecaller & BPO": ["#टेलीकॉलर", "#BPOJobs", "#कॉलसेंटर"],
  "Data Entry & Back Office": ["#डेटाएंट्री", "#DataEntryJobs"],
  "Job Safety & Scams": ["#जॉबस्कैम", "#ठगीसेबचें", "#JobFraud", "#सावधान"],
  "Salary Guides": ["#सैलरी", "#वेतन", "#PF", "#SalaryGuide"],
  "Interview Tips": ["#इंटरव्यू", "#InterviewTips", "#नौकरीकीतैयारी"],
  "Resume & Profile": ["#रिज्यूमे", "#Resume", "#बायोडाटा"],
};

/**
 * Five hashtags, category first.
 *
 * Instagram's actual cap is 30; five is their own published recommendation and
 * what Instagram has said performs best. Category tags come before the generic
 * ones because the first few are the ones that do any work — a post about
 * security guard pay is better served by #सिक्योरिटीगार्ड than by #नौकरी, which
 * it shares with half the country.
 */
const TAG_LIMIT = 5;

function tagsFor(tag) {
  return [...(TAGS_BY_TAG[tag] || []), ...BASE_TAGS].slice(0, TAG_LIMIT);
}

/**
 * Instagram counts every hashtag against the 2,200-character caption limit and
 * shows only the first two lines before "more", so the hook has to survive
 * truncation on its own.
 */
function instagram({ title, url, tag, lang }) {
  if (lang === "en") {
    return [
      title,
      "",
      "Full guide on the website — link in bio.",
      "Searching and applying on Jobs24India is completely free.",
      "",
      // The Hindi tags would be noise on an English post and would put it in
      // front of an audience the card is not written for.
      ["#Jobs", "#JobSearch", "#FresherJobs", "#CareerTips", "#Jobs24India"].join(" "),
    ].join("\n");
  }
  return [
    title,
    "",
    "पूरी जानकारी वेबसाइट पर पढ़ें — लिंक बायो में।",
    "जॉब्स24इंडिया पर नौकरी खोजना और अप्लाई करना पूरी तरह मुफ्त है।",
    "",
    tagsFor(tag).join(" "),
  ].join("\n");
}

/**
 * Facebook shows a link preview and does not hide the caption behind a "more",
 * so the URL goes in the text here where on Instagram it would be dead weight.
 * Fewer hashtags: they read as spam on a Page and do little for reach.
 */
function facebook({ title, url, tag, lang }) {
  if (lang === "en") {
    return [
      title,
      "",
      "Full guide:",
      url,
      "",
      "Searching and applying on Jobs24India is completely free.",
      "",
      "#Jobs #CareerTips #Jobs24India",
    ].join("\n");
  }
  // Fewer still on a Page, where hashtags read as spam and do little for reach.
  const tags = (TAGS_BY_TAG[tag] || []).slice(0, 3);
  return [
    title,
    "",
    "पूरी जानकारी यहां पढ़ें:",
    url,
    "",
    "जॉब्स24इंडिया पर नौकरी खोजना और अप्लाई करना पूरी तरह मुफ्त है।",
    "",
    [...tags, "#Jobs24India", "#नौकरी"].join(" "),
  ].join("\n");
}

/**
 * Promo captions.
 *
 * The two audiences get different languages and different asks, and never the
 * same post: an employer reading Hindi job-seeker copy learns nothing about
 * posting a vacancy, and a seeker reading "post a job free" is being sold
 * something they do not need.
 *
 * The URL is written out for employers because the Page and LinkedIn are where
 * they see it and both linkify; the seeker caption points at the bio, since
 * Instagram does not.
 */
const PROMO_TAGS = {
  employer: ["#Hiring", "#JobsInDelhiNCR", "#SmallBusiness", "#Recruitment", "#Jobs24India"],
  seeker: ["#नौकरी", "#जॉब", "#फ्रेशरजॉब", "#दिल्लीNCR", "#Jobs24India"],
};

function promoInstagram({ audience, title, cta }) {
  const lines = audience === "employer"
    ? [
        title,
        "",
        "Posting a job on Jobs24India is free, and you keep every application.",
        "Start at jobs24india.com",
      ]
    : [
        title,
        "",
        "जॉब्स24इंडिया पर नौकरी खोजना और अप्लाई करना पूरी तरह मुफ्त है।",
        "लिंक बायो में।",
      ];
  return [...lines, "", (PROMO_TAGS[audience] || []).join(" ")].join("\n");
}

function promoFacebook({ audience, title, url }) {
  const lines = audience === "employer"
    ? [title, "", "Post a job free:", url, "", "You keep every application. No commission on any hire."]
    : [title, "", "मुफ्त में नौकरी खोजें:", url];
  return [...lines, "", (PROMO_TAGS[audience] || []).slice(0, 3).join(" ")].join("\n");
}

/**
 * Job cards.
 *
 * The only posts the account makes about a specific, live vacancy, so the
 * caption carries the facts a seeker needs before they decide to tap: role,
 * employer, pay, place.
 *
 * Facebook gets `searchUrl`, never the job's own page. A listing expires in
 * thirty days and the page 404s from that moment, while the post stays up for
 * ever — the search link still shows every open job of that kind in that city
 * a year later. Instagram does not linkify text at all, so it points at the
 * bio either way.
 */
function jobInstagram({ title, company, city, pay, tag }) {
  return [
    `${title} — ${company}`,
    `${city} · ${pay}`,
    "",
    "अभी अप्लाई करें — लिंक बायो में।",
    "जॉब्स24इंडिया पर अप्लाई करना पूरी तरह मुफ्त है।",
    "",
    [...(TAGS_BY_TAG[tag] || []), "#नौकरी", "#जॉब", "#Jobs24India"].slice(0, 5).join(" "),
  ].join("\n");
}

function jobFacebook({ title, company, city, pay, searchUrl, tag }) {
  return [
    `${title} — ${company}`,
    `${city} · ${pay}`,
    "",
    "इस तरह की सभी नौकरियां यहां देखें:",
    searchUrl,
    "",
    "अप्लाई करना पूरी तरह मुफ्त है।",
    "",
    [...(TAGS_BY_TAG[tag] || []).slice(0, 2), "#नौकरी", "#Jobs24India"].join(" "),
  ].join("\n");
}

module.exports = { instagram, facebook, promoInstagram, promoFacebook, jobInstagram, jobFacebook };
