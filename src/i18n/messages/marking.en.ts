import type vi from "./marking.vi";

const markingEn: typeof vi = {
  mr: {
    nav: "Rubrics and sample papers", files: "Rater files and calibration", mine: "Calibration and conflicts of interest",
    fileNote: "Files open inside this page. Every opening is logged. Do not photograph or share candidates' work.",
    gateTitle: "Before you open this paper", gate: "I have no family, work or financial tie with any candidate I could recognise from this paper. If I recognise the author, I will hand it back at once.", gateOk: "Confirm and open",
    recuse: "I have a conflict of interest, hand this back", recuseHint: "Choose the relationship and explain it (at least 10 characters). The same candidate's other papers move to someone else too.", recused: "Paper handed back. It went to another rater if one was suitable.",
    ct: { SAME_ORG: "Same school or employer", RELATIVE: "Relative", FINANCIAL: "Financial interest", PRIOR_RELATIONSHIP: "Taught or worked together", SUPERVISION: "Direct supervision", OTHER: "Other" },
    samples: "Standard papers", errors: "Common mistakes", ai: "AI suggestion (for reference, never counted)", aiAsk: "Show the AI suggestion", aiNote: "Available only after you save your marks, so yours stay independent.", aiFail: "The AI could not answer. Your marks are not affected.",
    meLead: "Mark sample papers to check that you mark to the common standard, and declare people and organisations you are connected with.",
    auth: "May mark until", authNone: "no limit", calib: "Calibration valid until", calibNone: "not calibrated", rounds: "Calibration rounds", noRounds: "No calibration round yet.", rule: "Each criterion may differ by at most {d} levels. At most {f} papers may miss.",
    pass: "Passed", notYet: "Not yet", paper: "Paper {n}", send: "Submit marks for this paper", once: "Each paper is marked once. The standard marks appear afterwards.", you: "You", std: "Standard", dev: "Largest difference: {n} levels",
    conflicts: "Declared conflicts", addConflict: "Declare another", party: "Person or organisation", org: "Registering organisation (its papers will not be given to you)", orgNone: "Not in the list", note: "Note", onePaper: "One candidate (paper handed back)", declare: "Declare", trainings: "Training",
    filesLead: "Give time-limited marking rights, record training and watch agreement. Raters whose right has expired or who are outside the group get no papers.",
    agree: "Agreement between the two markings", agreeNone: "No paper has two level-based markings yet.", pairs: "{n} criterion pairs", exact: "identical", adj: "within 1 level", kappa: "Weighted kappa", kappaHint: "0.6 or more is good; below 0.4 calls for new calibration.", bias: "Against the co-marker: {b} levels, {e}% identical",
    specialty: "Expertise", pops: "Groups (empty = all)", lvls: "Levels (empty = all)", until: "May mark until (empty = no limit)", grant: "Rights and file", expired: "expired",
    addTraining: "Record training", tTitle: "Course", tProvider: "Provider", tOn: "Completed on", tHours: "Hours", tResult: "Result",
    require: "Require calibration before giving papers", requireOn: "On. Raters who have not passed calibration get no papers.", requireOff: "Off. Turn it on once sample papers are approved and raters are calibrated.", turnOn: "Turn on", turnOff: "Turn off",
    aiSwitch: "AI marking suggestion", aiOn: "On. Each view costs AI service fees.", aiOff: "Off. When on, raters can see a suggestion after saving their marks; each view costs AI service fees.",
    newRound: "Open a calibration round", rTitle: "Round name", rSamples: "Sample papers in this round", rNoSamples: "No approved sample paper yet. Write and approve them under Rubrics and sample papers.", rDev: "Largest difference (levels)", rFailed: "Papers allowed to miss", rMonths: "Valid for (months)", closeRound: "Close round", closed: "Closed", opened: "Open", resultLine: "{code}: {done} papers, {failed} missed",
    rbLead: "Criteria, level descriptions, common mistakes and standard papers of each rubric. Wording can change only while no paper has been marked with it.", common: "Common rubric", rbName: "Rubric", crit: "Criteria", smp: "Samples", tasks: "Tasks using this rubric", drafts: "{n} waiting", inUse: "This rubric has been used for marking, so its wording is locked.",
    edit: "Edit wording", weight: "weight {n}", critBelow: "Critical failure below {l}", errorsHint: "Mistakes candidates often make and how to mark them", addSample: "Add a sample paper", sTitle: "Sample name", sBody: "Sample work (never real work with personal data)", sLevels: "Standard level per criterion", sWhy: "Why these levels", approve: "Approve", retire: "Retire", ownSample: "Someone else must approve a sample you wrote.", st: { DRAFT: "Waiting", APPROVED: "Approved", RETIRED: "Retired" }, byWho: "Written by {a}", okWho: "approved by {b}",
  },
};
export default markingEn;
