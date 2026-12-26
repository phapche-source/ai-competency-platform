import type opsVi from "./ops.vi";

const opsEn: typeof opsVi = {
  room: {
    queue: "Many candidates are entering at the same time, so please wait a little. Do not reload the page. The clock has not started.",
    startingClock: "Opening the exam and starting the clock…", retry: "Try again",
    waiting: "{n} changes not sent yet", offlineTitle: "No internet connection.", offlineText: "Keep working. Your answers are kept on this computer and sent automatically when the connection returns. Do not clear your browser data.",
    authTitle: "Your sign-in has expired.", authText: "Your answers are kept on this computer. Sign in again in a new tab, then come back here and they will be sent automatically.", keptHere: "Your work is kept on this computer and will be sent again.",
    submitWaiting: "{n} changes have not reached the system, so the exam is not submitted yet. Check your connection and submit again.", submitOffline: "The system cannot be reached. Your work is safe. Check your connection and try again.", retrying: "Trying again automatically. Do not close this page.",
    resumeTitle: "Continue your exam", resumeText: "Your answers are safe. The clock is still running, so press the button below to turn the camera back on and continue.", resumeButton: "Continue the exam", resuming: "Opening…",
    startOffline: "The system cannot be reached, so the clock has not started. Check your connection and try again.", photoFailed: "The photo could not be sent. Check your connection and take it again. If it still fails, tell the exam staff.", uploadFailed: "The file {name} could not be uploaded. Check your connection and choose it again.", sandboxOffline: "Your question could not be sent. Check your connection and send it again.",
  },
  sys: {
    busy: "the system is busy, please try again in a few seconds (code {code})",
    loading: "Loading…", errorTitle: "This page could not be loaded", errorText: "The connection may have dropped or the system may be busy. Please try again in a few seconds.", retry: "Try again", home: "Back to home",
    errorCode: "Error code to give the organizers: {code}", notFoundTitle: "Page not found", notFoundText: "The address is wrong or the page has moved.", offline: "Your device is offline.",
  },
  ops: {
    nav: "Organisation lists", title: "Import candidates by organisation",
    lead: "Choose the organisation and session, upload the Excel file, check every row, then confirm. Only valid rows get a seat.",
    org: "Organisation", orgPick: "Choose an organisation", orgNew: "Add an organisation", orgCode: "Organisation code", orgName: "Organisation name", orgEmail: "Contact email", orgPhone: "Phone", orgSave: "Save organisation", orgSaved: "Organisation saved.",
    framework: "Population", slot: "Exam session", slotPick: "Choose a session", slotLeft: "{n} seats left", file: "Candidate list (.xlsx)",
    template: "Download the template", templateNote: "Columns: full name, email, phone, date of birth (dd/mm/yyyy), parent consent (Có/Không), parent name, parent phone. Candidates under 18 need a parent's consent.",
    check: "Check file", confirm: "Confirm {n} valid candidates", working: "Working…",
    confirmAsk: "Hold seats for {n} candidates, total fee {fee}. The organisation will receive a confirmation email. Continue?",
    feeNote: "The fee is {fee} per candidate. Each seat is held for 24 hours pending payment.",
    counts: "{total} rows: {valid} valid, {error} with errors, {dup} duplicates", row: "Row", name: "Full name", dob: "Date of birth", state: "Check result",
    stValid: "Valid", stError: "Error", stDup: "Duplicate",
    done: "{created} registrations created, {failed} rows could not be created. Batch {code}, total fee {fee}.",
    missingCols: "The file is missing columns: {list}", noRows: "The file has no candidate rows.", tooMany: "Import at most {n} candidates at a time.", badFile: "The file could not be read. Use an .xlsx file under 5 MB.", badInput: "Choose the organisation, population, session and file.",
    capacity: "This session has only {n} seats left, fewer than the valid candidates. Rows beyond that will not get a seat.",
    e: {
      MISSING_FULL_NAME: "name missing", MISSING_EMAIL: "email missing", INVALID_EMAIL: "invalid email", MISSING_PHONE: "phone missing", MISSING_DATE_OF_BIRTH: "date of birth missing or unreadable", INVALID_DATE_OF_BIRTH: "invalid date of birth",
      PARENT_CONSENT_REQUIRED: "parent consent needed", GUARDIAN_CONSENT_REQUIRED: "under 18, parent consent needed", DUPLICATE_EMAIL_IN_FILE: "email repeated in the file", DUPLICATE_EMAIL_IN_ORG: "already registered by this organisation",
      INVALID_FRAMEWORK: "invalid population", INVALID_PROGRAM: "invalid programme",
    },
    itEdit: "Edit this question", itTitle: "Edit question", itBack: "← Back to review", itStem: "Question", itOption: "Option {k}", itWhy: "Why this option is wrong (or right)", itKey: "Correct answer", itRationale: "Answer rationale",
    itCognitive: "Cognitive demand", itLicense: "Source and licence", itPolicy: "AI use policy during the exam", itSave: "Save question", itSaving: "Saving…", itSaved: "Saved as version {v}.{r}.",
    itNewVersion: "This question is currently “{s}”. Saving creates a new version in Draft, and the question leaves new forms until it is reviewed again. Exams already delivered keep the old answer key.",
    itOnlyMcq: "Only single-answer questions can be edited here.", itConflict: "Someone else has just edited this question. Reload the page and try again.", itNoRight: "You can only edit questions you wrote.", itInvalid: "The question is not valid yet: {list}", itReviewNote: "Latest comment: {note}",
    s: {
      option_empty: "empty option", option_count_must_be_4: "four options needed", option_duplicate: "duplicate options", rationale_vi_required: "Vietnamese rationale missing", option_rationale_required: "reason missing for a wrong option",
      single_correct_required: "exactly one correct answer needed", population_framework_required: "population missing", stage_code_required_for_f1: "stage missing (F1)", domain_required: "domain missing", competency_required: "competency missing", target_level_required: "level missing",
      difficulty_class_required: "difficulty missing", cognitive_demand_required: "cognitive demand missing", stem_vi_required: "Vietnamese question missing", stem_en_required: "English question missing", traceability_required: "no learning outcome linked",
      source_license_required: "source and licence missing", source_type_required: "source type missing", ai_assistance_policy_required: "AI use policy missing", human_review_required_for_ai: "AI-written questions need human review",
    },
    lock: "Lock", unlock: "Unlock", locked: "Locked", lockReason: "Reason for locking {email}. They will be signed out and unable to sign in.",
    dcIncomplete: "Tasks missing, cannot be decided yet", dcStale: "{n} earlier signature(s) no longer count because the score changed or the signer left the Exam Board.", dcYouSigned: "You have signed; waiting for the second member", dcViewOnly: "View only. Signing is for the Exam Board.", dcScoreChanged: "The score has just changed. Check the new score, then sign.",
    ciNotToday: "This candidate's exam is on {date}. Attendance can only be confirmed on the exam day.",
    kpiAttempts: "Attempts",
    holdNoPhotos: "You are holding seat {code} on {date} at {time}, but the photos were not uploaded. Choose the same session and population again and resend the photos.", holdExists: "You are holding seat {code} on {date} at {time}. Open it at the top of the page to pay.",
  },
};
export default opsEn;
