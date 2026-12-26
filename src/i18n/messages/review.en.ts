import type vi from "./review.vi";

const reviewEn: typeof vi = {
  cx: {
    ap: {
      title: "Appeals and complaints", link: "Appeal a result", lead: "You have {n} days from the result to appeal. Whoever reviews it did not mark or sign your exam.",
      can: "Results you can still appeal", none: "No result is open for appeal right now.", until: "Appeal by: {d}", open: "An appeal is being handled", used: "This result has already been appealed",
      write: "Appeal", reason: "Say which part you think is wrong and why (at least {n} characters)", send: "Submit appeal", sent: "Appeal received. Follow its progress on this page.",
      mine: "My appeals", THEORY: "Theory", PRACTICAL: "Practical", withdraw: "Withdraw", withdrawAsk: "Withdraw this appeal?",
      st: { SUBMITTED: "Submitted", RECEIVED: "Received", UNDER_REVIEW: "Under review", DECIDED: "Decided", WITHDRAWN: "Withdrawn", EXPIRED: "Expired" },
      out: { UPHELD_ORIGINAL: "Result unchanged", OVERTURNED: "Accepted, the result is being reconsidered", PARTIALLY_OVERTURNED: "Partly accepted", REJECTED: "Appeal not accepted" },
      cases: "Notices about your exam", reply: "Your answer", replyHint: "You have 3 days to respond. Each notice can be answered once.", replySend: "Send answer", replied: "Answer sent.", yourReply: "You answered", decision: "Conclusion",
      ist: { open: "Under review", reviewing: "Under review", upheld: "Violation found", dismissed: "No violation" }, appealCase: "Appeal this conclusion",
      voided: "Cancelled exams",
    },
  },
  wk: {
    badField: "A field is empty or not valid.",
    yes: "Yes", no: "No", none: "Nothing here yet.", back: "← Back", open: "Open", save: "Save", by: "{name}, {at}", details: "Details",
    nav: { ap: "Appeals", an: "Exam anomalies" },
    e: {
      RATER_AUTH_EXPIRED: "This rater's right to mark has expired.", RATER_WRONG_GROUP: "This rater may not mark this group or level.", RATER_NOT_CALIBRATED: "This rater has not passed calibration, or it has expired.", CANNOT_AUTHORISE_SELF: "You cannot give yourself marking rights.",
      SAMPLE_NOT_APPROVED: "One of the sample papers is not approved.", OWN_SAMPLE: "You wrote or approved this sample, so it cannot calibrate you.", MISSING_CRITERION: "Choose a level for every criterion.", ALREADY_SCORED: "This paper has already been marked.", NOT_A_RATER: "Your account is not in the rater list.", RUBRIC_IN_USE: "This rubric has been used, so its wording is locked.",
      ALREADY_OPEN: "A proposal for this item is already waiting.", ALREADY_CONCLUDED: "This defence already has a conclusion.",
      DEFENSE_NOT_HELD: "Mark the defence as held before concluding.", PANEL_TOO_SMALL: "The panel is too small. This level needs at least {msg} members.", PANEL_NOT_FINISHED: "A member has not marked yet.", PANEL_SAYS_CRITICAL: "At least half of the members recorded a critical failure, so it cannot be a pass.", NOT_A_PROJECT_TASK: "This task has no defence.",
      RATER_IS_CANDIDATE: "This person is the candidate of the paper.", RATER_CONFLICT_OF_INTEREST: "This person declared a conflict of interest for the paper.",
      AGE_GRADE_MISMATCH: "Age ({msg}) does not match the grade. Check the date of birth, or write the reason below (at least 10 characters).", CODE_TAKEN: "This code is taken.", SAFETY_CONTACT_REQUIRED: "The school first needs a safety contact and a child protection procedure.", NO_PUPIL_FITS: "No pupil fits and has a guardian's consent.", GROUP_PART_REQUIRED: "Write the group name and what the group made.", ADULT_PART_REQUIRED: "If an adult helped, write who and with what.",
      SECOND_TEACHER_REQUIRED: "Another teacher must do this.", SCHOOL_ADMIN_ONLY: "Only the school administrator can do this.", GUARDIAN_CONSENT_REQUIRED: "The guardian has not agreed yet.", EXAM_NOT_RUNNING: "This exam is not running.",
      AI_MARKING_OFF: "The AI suggestion is off, or you have not saved your marks yet.", BAD_PARAM: "A field is empty or not valid.",
      REASON_TOO_SHORT: "The text is too short. Please explain more.", NOT_FOUND: "This record was not found.", APPEAL_WINDOW_CLOSED: "The appeal period is over.", APPEAL_ALREADY_OPEN: "An appeal on this is already open.", APPEAL_USED: "This result has already been appealed once.",
      APPEAL_CLOSED: "This appeal is closed.", REPLY_CLOSED: "You have already answered, or the case is closed.", RECEIVE_FIRST: "Receive the appeal first, so the evidence is locked.", REVIEWER_NOT_INDEPENDENT: "This person marked or signed the exam, or has no suitable role.",
      INDEPENDENCE_REQUIRED: "Please confirm you have no interest in this exam.", ALREADY_PROPOSED: "The board has proposed a conclusion, so the opinion can no longer change.", OPINION_REQUIRED: "The independent reviewer's opinion is needed first.",
      RESCORE_NO_CHANGE: "Rescoring with today's answer key does not change the score. If a question is wrong, correct its key in the bank first.", EVIDENCE_FROZEN: "This exam is under appeal, so its evidence is locked.",
      NOTIFY_FIRST: "The candidate must be told first.", REPLY_WINDOW_OPEN: "The candidate still has time to answer (3 days).", CANNOT_SIGN_OWN_RESULT: "You cannot decide on your own exam.", NOT_DECIDED: "This exam has no conclusion yet.",
    },
    ap: {
      title: "Appeals", lead: "Receive the appeal, give it to an independent reviewer, then two board members conclude. The work and marks stay locked from receipt to conclusion.",
      window: "Appeal period (days)", min: "Shortest reason (characters)", settings: "Appeal rules", candidate: "Candidate", exam: "Exam", sent: "Submitted", reviewer: "Reviewer",
      receive: "Receive and lock the evidence", received: "Evidence locked at {at}", hash: "Checksum", hashBad: "The stored copy no longer matches its checksum. Do not conclude; tell the technical administrator.",
      reason: "Candidate's reason", evidence: "Locked evidence", score: "Score", rater: "Marking {n}", rescore: "Rescored with today's key: {a}/{t} (recorded: {b})", answers: "{n} answers", files: "{n} files",
      assign: "Assign a reviewer", assignHint: "People who marked or signed this exam are not listed.", pick: "Choose a person",
      opinion: "Reviewer's opinion", opinionHint: "Comments on the marks and how they were given (at least 20 characters)", independent: "I did not mark or sign this exam and have no interest in it.", saveOpinion: "Send opinion",
      rec: { UPHOLD: "Keep the result", OVERTURN: "Reconsider the result", REJECT: "The appeal has no grounds" },
      propose: "Propose a conclusion", notes: "Conclusion, shown to the candidate (at least 20 characters)", proposed: "Waiting for the second member", overturnTheory: "Accept: the theory score is recalculated with today's answer key.", overturnPractical: "Accept: the result reopens, any certificate is revoked, then assign a third rater or return it for re-marking.", overturnCase: "Accept: the violation is cancelled and the exam restored.",
      history: "History", change: { REOPENED: "The result has been reopened for marking and signing.", RESCORED: "The theory score has been recalculated.", INCIDENT_CLEARED: "The violation has been cancelled." }, only: "Only board members propose and sign conclusions.",
      ev: { SUBMITTED: "Submitted", RECEIVED: "Received, evidence locked", REVIEWER_ASSIGNED: "Reviewer assigned", OPINION: "Opinion sent", PROPOSED: "Conclusion proposed", PROPOSAL_DECLINED: "Proposal withdrawn or declined", DECIDED: "Concluded", WITHDRAWN: "Withdrawn" },
    },
    an: {
      title: "Exam anomalies", lead: "Handle a doubt about one exam or a problem with a whole session. The candidate is always told and has 3 days to answer before a violation is concluded. Cancelling results takes two board members.",
      cases: "Cases about one exam", search: "Find by name or exam code", openCase: "Open a case", what: "What happened (at least 20 characters)", type: "Type", severity: "Severity", sev: { low: "Low", medium: "Medium", high: "High" },
      types: { IDENTITY_DOUBT: "Identity in doubt", EXTERNAL_HELP: "Outside help", ITEM_LEAK: "Leaked questions", DEVICE_VIOLATION: "Device violation", ANSWER_SIMILARITY: "Unusually similar answers", TIMING_ANOMALY: "Unusual timing", TECHNICAL_FAULT: "Technical fault", OTHER: "Other" },
      evidence: "Evidence", addEvidence: "Add evidence", notify: "Tell the candidate", notifyHint: "Message to the candidate, shown on their Appeals page", notified: "Told at {at}", reply: "Candidate's answer", noReply: "The candidate has not answered.",
      propose: "Propose a conclusion", upheld: "Violation", dismissed: "No violation", void: "Cancel this exam's result (any certificate is revoked too)", decision: "Conclusion, shown to the candidate (at least 20 characters)", voided: "Exam cancelled",
      slots: "Problem with a whole session", date: "Exam date", show: "Show sessions", noSlot: "No session with candidates on this date.", affected: "{n} candidates, {m} exams affected", report: "Report a problem", act: { NOTE: "Only record the problem", VOID: "Cancel all results of the session" },
      log: "Reported problems", list: "Affected candidates", pending: "Waiting for the board", CONFIRMED: "Confirmed", REJECTED: "Declined", rebook: "After cancelling, move the candidates to another session on the Registrations page and choose AIVAC as the reason.",
    },
  },
};
export default reviewEn;
