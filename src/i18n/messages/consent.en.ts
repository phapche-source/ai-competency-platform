const consentEn = {
  cs: {
    title: "Consent to use your data", lead: "See what you agreed to and take it back at any time. This does not affect what was done with the data before.",
    never: "You have not agreed to this.", agreed: "Agreed on {date} (policy {version}).", withdrawn: "Withdrawn on {date} (policy {version}).",
    withdraw: "Withdraw consent", agree: "I agree", agreedOk: "Your consent is recorded.", withdrawnOk: "Recorded. The data protection team will act on it and reply below.",
    confirm: "Withdraw consent: {what}?", upcoming: "You have an exam on {date}. After withdrawing you may not be able to enter it.",
    type: { BIOMETRIC_PROCESSING: "Use my portrait to compare faces", ID_DOCUMENT: "Keep images and number of my identity document", PROCTORING_RECORDING: "Take monitoring photos during the exam" },
    effect: { BIOMETRIC_PROCESSING: "If you withdraw, staff compare you in person at the venue.", ID_DOCUMENT: "If you withdraw, bring the original document and verify again before your next exam.", PROCTORING_RECORDING: "Monitored exams need this." },
    askTitle: "Ask to see, correct, delete or restrict my data", askLead: "We reply within 2 working days. Exam results and issued certificates may have to be kept by law.",
    kindLabel: "Request", detail: "Details", send: "Send request", sent: "Request sent.", mine: "My requests", sentDue: "Sent on {sent}, completed by {due}.",
    kind: { WITHDRAW: "Withdraw consent", VIEW: "See my data", CORRECT: "Correct wrong data", DELETE: "Delete data", RESTRICT: "Restrict use of data", OBJECT: "Object to the processing" },
    st: { NEW: "Received", IN_PROGRESS: "In progress", DONE: "Done", REJECTED: "Could not be done" },
    e: { PROFILE_REQUIRED: "Save your profile first.", DETAIL_REQUIRED: "Please say more about what you need.", TOO_MANY_REQUESTS: "You have many requests waiting. Please wait for those first.", NOT_AUTHENTICATED: "Please sign in again." },
  },
  gc: {
    title: "Parent consent forms", lead: "Pupils under 18 need the consent of a parent or guardian, and must agree themselves, before an official exam. The school collects the forms by class and enters them here.",
    org: "Organisation", choose: "Choose an organisation", open: "Open list", done: "Consent received: {n} of {all} pupils.", grade: "Class", all: "All classes",
    pupil: "Pupil", dob: "Date of birth", examDate: "Exam date", guardian: "Parent's full name", relation: "Relation", phone: "Phone", agrees: "Pupil agrees", state: "State",
    ok: "Received", missing: "Missing", noPupils: "This organisation has no pupils under 18 in upcoming exams.", father: "Father", mother: "Mother", other: "Other guardian",
    selected: "{n} pupils selected", pickAll: "Select all missing", paper: "Number or name of the paper file kept by the school", file: "Photo or scan (PDF, JPG, PNG, up to 10 MB)",
    sure: "The school confirms it holds the signed forms and has asked each pupil.", submit: "Record consent", saved: "Recorded for {n} pupils.",
    revoked: "Withdrawn.", revoke: "Withdraw", revokeTitle: "Withdraw consent for {name}", reason: "Reason", view: "View form", notOrg: "This account is not linked to an organisation.",
    e: { NOTHING_SELECTED: "Select at least one pupil.", PAPER_REQUIRED: "Enter the paper file number or upload a scan.", GUARDIAN_DETAILS_REQUIRED: "Parent name, relation or phone is missing for {msg}.", STUDENT_MUST_AGREE: "Pupil agreement is not ticked: {msg}.", BOOKING_NOT_FOUND: "This pupil is not in the organisation.", REASON_REQUIRED: "Enter a reason (at least 5 characters).", ORG_REQUIRED: "Choose an organisation.", NOT_AUTHORIZED: "You have no rights for this organisation.", BAD_FILE: "The file must be PDF, JPG or PNG, up to 10 MB." },
  },
};
export default consentEn;
