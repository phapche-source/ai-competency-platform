import type tlVi from "./tl.vi";

type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };

/** Admin page: languages and translations (staff only). */
const tlEn: Shape<typeof tlVi> = {
  tl: {
    nav: "Languages & translations", title: "Languages and translations",
    lead: "The exam site has 15 languages. Vietnamese and English are built in; the other 13 are translated from English by AI. The interface can be used as soon as it is translated. Questions and practical tasks are shown to candidates only after a reviewer checks them and clicks Approve; unapproved ones appear in English.",
    notReady: "The database part for 15 languages (app_16) is not applied yet; the exam still runs in Vietnamese and English.",
    noKey: "ANTHROPIC_API_KEY is not configured on the server, so AI translation is unavailable.",
    language: "Language", ui: "Interface", items: "Questions (approved / translated / total)", tasks: "Practical tasks (approved / translated / total)",
    builtIn: "built in", review: "Review and approve",
    translateUi: "AI-translate interface", translateItems: "AI-translate untranslated questions", translateTasks: "AI-translate untranslated tasks",
    translateAllUi: "AI-translate the interface into all 13 languages", running: "Translating… {done}/{total}", done: "Done: {n} entries.", failed: "Error: {msg}",
    uiNote: "Staff-only areas (rating, finance, admin) stay in English for the added languages. Confirmation emails are sent in English to candidates who chose a language other than Vietnamese.",
    reviewTitle: "{lang} translations", back: "← Languages and translations",
    tabItems: "Questions", tabTasks: "Practical tasks",
    fAll: "All", fMissing: "Not translated", fDraft: "Awaiting approval", fApproved: "Approved", stage: "Stage", search: "Search code or text", filter: "Filter",
    source: "Source (English)", target: "Translation", stem: "Question", exhibit: "Exhibit", option: "Option {k}",
    title2: "Task title", scenario: "Scenario", expected: "What to produce", prohibited: "Not allowed",
    stMissing: "Not translated", stDraft: "AI draft, awaiting approval", stReviewed: "Edited, awaiting approval", stApproved: "Approved",
    aiOne: "AI translate", save: "Save draft", approve: "Save and approve", approved: "Approved.", savedDraft: "Draft saved.",
    approveNote: "Approving means you compared it with the source: same meaning, no hint to the key, options still equivalent.",
    placeholderLost: "The translation lost {list}.", empty: "Nothing matches the filter.", page: "Page {n}/{total}",
    errRole: "Your account may not edit translations (needs PRODUCT_OWNER, TECH_LEAD or PSYCHOMETRIC_LEAD).",
  },
};
export default tlEn;
