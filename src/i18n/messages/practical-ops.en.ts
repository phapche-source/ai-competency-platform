import type vi from "./practical-ops.vi";

type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };
const practicalOpsEn: Shape<typeof vi> = {
  pf: {
    hint: "File types: {exts}. At most {mb} MB per file.", refused: "The system does not accept this file.", pii: "The file seems to contain an ID number, a card number or a password. Hide it and upload again if your work does not need it.", held: "This file is in quarantine.",
    f: {
      PROGRAM: "This is a program.", MALWARE: "The file contains malware.", NOT_WHAT_IT_SAYS: "The content does not match the file extension.", MACRO: "The file has macros. Save it again without macros.", PDF_LAUNCH: "The PDF tries to start a program.", PDF_SCRIPT: "The PDF contains a script.", PDF_ATTACHMENT: "The PDF has a file attached inside.",
      ENCRYPTED: "The file is password protected.", ZIP_BOMB: "The archive unpacks to far too much data.", PROGRAM_IN_ZIP: "The archive contains a program.", NESTED_ZIP: "The archive contains another archive.", EMBEDDED_OBJECT: "The document has an embedded object.", DAMAGED: "The file is damaged.", PII_CCCD: "It has numbers that look like ID numbers.", PII_CARD: "It has numbers that look like bank card numbers.", SECRET: "It has an access key or password.",
    },
    receipt: "Submission receipt", receiptLead: "The system wrote this receipt when you submitted. The checksums show whether a file was changed afterwards.", code: "Exam code", name: "Candidate", level: "Level", at: "Submitted at", text: "Written part", chars: "{n} characters", file: "File", size: "Size", sum: "SHA-256 checksum", manifest: "Receipt code", version: "Submission {n}", none: "This paper was submitted before automatic receipts existed.", print: "Print the receipt",
  },
  pr: {
    navFiles: "Exam files", navRedo: "Resubmit practical work",
    filesLead: "Every file is checked when the candidate uploads it and again each time a marker opens it. A dangerous file is held back and nobody can open it until the Exam Board allows it.", virus: "Checked by content: disguised programs, macros, PDF scripts, odd archives, personal data. No antivirus server is connected yet, so known viruses are not recognised by signature.", virusOn: "A ClamAV antivirus server is configured.",
    checked: "{n} files checked again", unchecked: "{n} files not checked again yet", check: "Check the next 20 files", checkedNow: "{n} files checked, {b} held back.", overdue: "{n} files are past the storage period.",
    policy: "Rules for submitted files", maxMb: "Largest file (MB, at most 20)", exts: "Accepted extensions, separated by commas", keep: "Storage period for submitted work (months)",
    held: "Files to look at", v: { BLOCKED: "Held", FLAGGED: "Take note", CLEAN: "Normal" }, changed: "The file differs from what the candidate uploaded", release: "Allow this file", releaseWhy: "Reason (at least 10 characters)", released: "Allowed: {why} ({who})", task: "task {n}",
    panelOpen: "Defence panel and minutes", panelTitle: "Project defence", panel: "Panel", panelNeed: "Level {l} needs at least {n} members. Whoever marks here cannot sign the conclusion of this paper.", add: "Add a member", remove: "Remove", marked: "Marked", toMark: "Not marked yet", closed: "Concluded", work: "Submitted work", meeting: "Defence time", round: "Defence no. {n}",
    mark: "Mark", critical: "Critical failure (does not understand own work, dishonest, harmful)", comment: "Comment (at least 10 characters)", hidden: "Other members' marks appear after you have marked.",
    minutes: "Minutes", questions: "Questions and answers", conclusion: "Conclusion", c: { PASS: "Pass", FAIL: "Fail", REDO: "Defend again" }, note: "Grounds for the conclusion", conclude: "Close the minutes", waitDefense: "Waiting for the defence panel", failDefense: "Did not pass the defence", myPanels: "Defences you take part in",
    redoLead: "Reopen one task only for a good reason (system fault, damaged file) and only while nobody has marked it. Operations proposes, the Exam Board approves. The submitted version is kept.", find: "Search by name or exam code", findBtn: "Search", propose: "Propose a resubmission", hours: "Time to redo it (hours)", why: "Reason", st: { PROPOSED: "Waiting", APPROVED: "Approved", REJECTED: "Refused", WITHDRAWN: "Withdrawn" }, submitted: "Submitted at {at}",
    run: "Run the Python code again", runNote: "The code runs in a sealed frame on your computer, with no network, only Python's standard library, and stops after 60 seconds.", running: "Running…", runTimeout: "Stopped after 60 seconds.", runEmpty: "The code finished and printed nothing.",
  },
};
export default practicalOpsEn;
