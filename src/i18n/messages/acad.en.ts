const acadEn = {
  acad: {
    nav: "Competency framework", view: "Show", add: "Add", edit: "Edit", move: "Change step", status: "Status", note: "Note", code: "Code", codeHint: "Capital letters, digits and underscores, starting with a letter.", nameVi: "Vietnamese name", nameEn: "English name",
    yes: "Yes", no: "No", using: "In use", stopped: "No longer used", before: "Before", after: "After", grade: "Grade", level: "Level", competency: "Competency", risk: "Risk", count: "{n} entries", approvedBy: "Approved by {who}",
    pickFirst: "Select at least one row.", partDone: "{n} rows done, {m} rows not done.", allDone: "{n} rows done.",
    e: {
      SELF_APPROVAL_DENIED: "You wrote this or confirmed the step before, so another person has to approve it.", WRONG_STEP: "This entry is at another step. Reload the page and try again.", BAD_LEVEL_RANGE: "The level is not valid. The lowest level cannot be above the highest.",
      BAD_POPULATION: "The group must be F1 to F6.", FIXED_LIST: "This list is fixed by the V-THRIVE framework; only its descriptions can be edited.", BAD_EVIDENCE_FAMILY: "There is no such evidence family.", OUTCOME_NOT_FOUND: "Learning outcome not found.",
      OUTCOME_IN_REVIEW: "This outcome is under review and cannot be edited. Return it to draft first.", BAD_RISK: "Choose a risk level.", STAGE_ONLY_F1: "The school-stage sub-framework is required for F1 and not used for other groups.", BAD_COMPETENCY: "This competency is not in the framework.",
      VERSION_OPEN: "A version is waiting for approval. Approve or reject it first.", BAD_CODE: "The code has the wrong form.", FRAMEWORK_NOT_FOUND: "Framework not found.", SOURCE_REQUIRED: "Enter the source document before confirming.", RATIONALE_REQUIRED: "Please give the reason.",
      BAD_PARAM: "The data sent is not valid.", MISSING_REQUIRED_FIELD: "Some required fields are empty.", INVALID_TRANSITION: "It cannot move to this step.", MAPPING_APPROVED_IMMUTABLE: "An approved mapping cannot be changed.",
      SME_REVIEW_REQUIRED: "Another person has to complete the subject review first.",
    },
    st: {
      DRAFT: "Draft", SME_REVIEW: "Subject review", LOCALIZATION_REVIEW: "Translation review", FAIRNESS_ACCESSIBILITY_REVIEW: "Fairness and accessibility review", APPROVAL: "Waiting for approval", APPROVED: "Approved", SUPERSEDED: "Replaced by a newer version", RETIRED: "No longer used",
      IN_REVIEW: "Under review", REJECTED: "Rejected",
    },
    to: {
      SME_REVIEW: "Send to subject review", APPROVAL: "Review passed, send for approval", APPROVED: "Approve", DRAFT: "Return to draft", IN_REVIEW: "Send for review", REJECTED: "Reject", REVIEWED: "Review passed", APPLIED: "Mark as carried out", WITHDRAWN: "Withdraw the request",
    },
    risks: { LOW: "Low", MODERATE: "Moderate", HIGH: "High", CRITICAL: "Critical" },
    stage: { PRIMARY: "Primary", LOWER_SECONDARY: "Lower secondary", UPPER_SECONDARY: "Upper secondary" },
    fam: { KNOW: "Know", APPLY: "Apply", VERIFY: "Verify", DEFEND: "Defend", JUDGE: "Judge", CREATE: "Create", PORTFOLIO: "Portfolio", EVIDENCE: "Practical evidence" },
    claimType: { KNOWLEDGE_CLAIM: "Knowledge", APPLICATION_CLAIM: "Application", VERIFICATION_CLAIM: "Verification", JUDGEMENT_CLAIM: "Judgement", CREATION_CLAIM: "Creation", ASSURANCE_CLAIM: "Assurance", GOVERNANCE_CLAIM: "Governance", LEADERSHIP_CLAIM: "Leadership" },
    mx: {
      tab: "Matrix and coverage", title: "Competency and level matrix", lead: "Each cell shows how many outcomes, items and tasks exist for a competency at a level. Yellow cells are still empty.",
      outcomes: "learning outcomes", items: "items", tasks: "practical tasks of the domain", rubrics: "Rubrics", modules: "Learning materials", short: { outcomes: "LO", items: "It.", tasks: "Task" },
      legend: "Yellow: no outcome or no item yet. Green: both exist. Grey: outside the levels of this group. Select the outcome count to see the list.", gradeList: "Learning outcomes for grade {g} ({n})",
      gaps: "Gaps being followed", noGaps: "No gap has been recorded for this group.", gapUpdate: "Update",
    },
    gap: { OPEN: "Open", UNDER_REVIEW: "Under review", ACADEMIC_INPUT_REQUIRED: "Needs expert input", RESOLVED: "Resolved", ACCEPTED_AS_DEFERRED: "Accepted for later" },
    out: {
      tab: "Learning outcomes", title: "Learning outcomes", lead: "Each outcome names the learner, an observable action, the context, the quality condition and the evidence. The author and the approver must be two different people.", add: "Add an outcome",
      stage: "School-stage sub-framework", stageHint: "Required for F1, empty for other groups.", subject: "Learner", subjectHint: "For example: Grade 6 students", action: "Observable action", actionHint: "For example: compare, check, explain", context: "Object and context", quality: "Quality condition", evidence: "Expected evidence",
      newVersion: "This version is approved. Saving creates a new draft version and keeps the current one in use until the new one is approved.", version: "New version", apply: "Move the selected rows", move: "Next step", links: "{c} claims, {i} items", levelStep: "Level",
    },
    lv: {
      title: "Confirm the level", lead: "Three steps: propose a level, another person confirms it, then it is approved.", step: "Action", PROPOSE: "Propose a level", CONFIRM: "Confirm the proposal", APPROVE: "Approve the level", RETURN: "Return for another look",
      PENDING: "not proposed", IN_REVIEW: "proposed", REVIEWED: "confirmed", APPROVED: "approved", NEEDS_REVISION: "needs another look", REJECTED: "rejected",
    },
    cl: {
      tab: "Claims and evidence", title: "Claims and evidence requirements", lead: "From each outcome, state what AIVAC will claim about a candidate and what evidence that claim needs.", empty: "No claims yet. Open Learning outcomes and select Add a claim.",
      add: "Add a claim", type: "Claim type", statement: "Claim", hint: "For example: The candidate can verify an AI answer against an independent source.", addEvidence: "Add an evidence requirement", family: "Evidence family", requirement: "Evidence needed", count: "Minimum number", quality: "Minimum quality",
      min: "at least {n}", mandatory: "mandatory", verify: "authorship must be verified", defence: "Live defence", def: { NONE: "Not needed", SELECTIVE: "Sampled", MANDATORY: "Mandatory" },
    },
    cat: {
      tab: "Framework lists", title: "Sub-frameworks, roles, sectors and assessment components", lead: "Base lists used by outcomes, items and tasks. Entries that were used are switched off, never deleted.",
      stages: "School-stage sub-frameworks", roles: "Roles", sectors: "Sectors", families: "Evidence families", subtypes: "Evidence types", components: "Assessment components",
      grades: "Grades", min: "Lowest level", max: "Highest level", progress: "Progression", purpose: "Purpose", evidence: "Evidence requirements", family: "Main evidence family", levels: "Levels", pops: "Groups", mandatory: "Mandatory", used: "Used in {n} places",
    },
    ver: {
      tab: "Versions", title: "Framework versions", lead: "Each version is a full copy of the framework at one moment. A released version cannot be changed. The author and the releaser must be different people.", new: "New version of framework {f}", create: "Save a version", type: "Kind of change", summary: "Summary of changes",
      types: { MAJOR: "Major", MINOR: "Minor", EDITORIAL: "Wording only" }, empty: "No version of this framework has been saved yet.", no: "Version", people: "People", current: "In force", old: "Released, replaced by a newer one", broken: "Content does not match its checksum", from: "In force from {d}",
      compareNow: "Compare with now", comparePrev: "Compare with previous", diff: "Differences between {a} and {b}: {n}", now: "now", same: "The two versions are the same.", where: "Where", added: "did not exist", removed: "removed", first: "Only the first {n} are shown.",
    },
    cr: {
      tab: "Change requests", title: "Change requests and impact analysis", lead: "Before changing the framework, check how many items, sealed forms and exam papers it touches. Requesters cannot approve their own request.",
      impact: "Check the impact", what: "Kind of object", target: "Object code", targetHint: "For example: D4.2, L3, F2, VT-THEORY-2026-F2 or an item code", check: "Check", new: "New request", send: "Send the request", name: "Request title", proposal: "Proposal",
      types: { FRAMEWORK: "Framework", DOMAIN: "Domain", COMPETENCY: "Competency", LEVEL: "Level", OUTCOME: "Learning outcome", BLUEPRINT: "Blueprint", RUBRIC: "Rubric", ITEM: "Item", POLICY: "Policy" },
      im: { outcomes: "Outcomes", claims: "Claims", items: "Items", tasks: "Tasks", blueprints: "Blueprints", forms_sealed: "Sealed forms", sessions: "Exam papers", mappings: "Mappings", translations: "Translations" },
      st: { DRAFT: "Draft", SUBMITTED: "Waiting for a decision", APPROVED: "Agreed, to be carried out", REJECTED: "Declined", APPLIED: "Carried out", WITHDRAWN: "Withdrawn" },
    },
    rv: {
      tab: "Review calendar", title: "Regular review calendar", lead: "Content that depends on AI tools or legal texts is reviewed every quarter, blueprints every year. Reviews due soon appear on the Overview page.", what: "Content to review", cadence: "Interval (months)", next: "Next due", owner: "Responsible", active: "Being followed", last: "Last review",
      every: "Every {n} months", late: "{n} days late", left: "{n} days left", record: "Record a review", result: "Result", NO_CHANGE: "Still valid", CHANGE_NEEDED: "Needs changes", due: "Content due for review", dueLine: "{n} entries are due in the next 30 days, {m} of them already late.",
    },
    ext: {
      tab: "External frameworks", title: "External frameworks and mapping", lead: "Ministry and international frameworks with their source documents. A second person has to check each framework and each requirement against the original.", name: "Framework", version: "Version", check: "Source check", reqs: "Requirements",
      counts: "{n} requirements, {v} checked, {m} mapped", type: "Type", provenance: "Origin", jurisdiction: "Applies in", authority: "Issued by", source: "Source document", sourceHint: "Document number or official link.", published: "Issued on", effective: "In force from",
      resetNote: "Saving sends the framework back to waiting for a source check.", verify: "Confirm the source check", verifyHint: "Confirm only after opening the original and finding that it matches. The person who entered it cannot confirm it.", checkedHow: "Which copy and page you checked",
      reqTitle: "Requirements: {name}", mapping: "Mapping", unmapped: "Not mapped yet", addReq: "Add a requirement", import: "Import from Excel", strand: "Domain code", topic: "Component code", text: "Exact text", locator: "Place in the document", locatorHint: "For example: Appendix I, page 4",
      addMap: "Map to V-THRIVE", editMap: "Edit the mapping", reviewMap: "Review the mapping", relation: "Relation", confidence: "Confidence",
      importHint: "An .xlsx file whose first row is headings. Nine columns in this order: domain code, domain name, component code, component name, level, requirement code, exact text, place in the document, grade (may be empty).",
      needFile: "Choose an Excel file.", tooBig: "The file is larger than 5 MB.", badFile: "The file cannot be read, is empty, or has more than 2,000 rows.", checkFile: "Check the file", commit: "Import {n} valid rows", checked: "{n} rows, {v} valid.", imported: "{n} rows imported, {m} rows with errors skipped.", row: "Row {n}",
      types: { NATIONAL_FRAMEWORK: "National framework", INTERNATIONAL_REFERENCE: "International reference", SECTOR_FRAMEWORK: "Sector framework", ORGANIZATIONAL_FRAMEWORK: "Organisation's framework", POLICY_REFERENCE: "Policy document" },
      prov: { MOET_OFFICIAL_FRAMEWORK: "Official MOET framework", MOET_POLICY: "MOET policy", VIETNAM_LEGAL_AUTHORITY: "Vietnamese law", INTERNATIONAL_REFERENCE: "International reference", USAII_REFERENCE: "USAII material" },
      pub: { DRAFT_REFERENCE: "Reference copy", PROVISIONAL: "Provisional", OFFICIAL: "Official", SUPERSEDED: "Replaced", RETIRED: "No longer in force" }, ver: { UNVERIFIED: "Not checked", PENDING_REVIEW: "Waiting for a check", VERIFIED: "Checked" },
      rel: { EQUIVALENT: "Equivalent", CONTAINS: "V-THRIVE covers it", PARTIAL: "Partly matches", NOT_CORRESPONDING: "Does not correspond", EXACT: "Exact match", BROADER: "Broader", NARROWER: "Narrower", RELATED: "Related", NO_MATCH: "No match" },
      conf: { HIGH: "high confidence", MEDIUM: "medium confidence", LOW: "low confidence" }, map: { PROPOSED: "Proposed", REVIEWED: "Reviewed", APPROVED: "Approved", SUPERSEDED: "Replaced" },
      err: {
        MISSING_REQUIREMENT_CODE: "requirement code missing", DUPLICATE_CODE_IN_FILE: "code repeated in the file", MISSING_DOMAIN_CODE: "domain code missing", MISSING_COMPONENT_CODE: "component code missing", MISSING_LEVEL_LABEL: "level missing", MISSING_REQUIREMENT_TEXT: "text missing", MISSING_SOURCE_LOCATOR: "place in the document missing",
        INVALID_GRADE: "grade must be 1 to 12", DUPLICATE_CODE_IN_FRAMEWORK: "code already in the framework",
      },
    },
    gl: {
      tab: "Glossary", title: "Vietnamese and English glossary", lead: "Terms shared by items, translations and documents. Editing an approved term returns it to draft.", cat: "Group", cats: { concept: "Concept", domain: "Domain", level: "Level", label: "Label", legal: "Law", exam: "Exams and marking" },
      vi: "Vietnamese", en: "English", defVi: "Vietnamese definition", defEn: "English definition", approve: "Approve the selected terms", approveHint: "Terms you edited yourself cannot be selected.",
    },
  },
};
export default acadEn;
