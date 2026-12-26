import type liveVi from "./live.vi";

const liveEn: typeof liveVi = {
  live: {
    rules: "Rules for this exam", resources: "You may bring and use", aiTools: "AI tools allowed", aiNone: "no AI tools", support: "Support approved for you",
    supExtra: "{n}% extra time", supText: "large text", supAloud: "questions read aloud", supCaptions: "captions",
    help: "Call the proctor", helpWhat: "What do you need? (optional)", helpSend: "Call", helpSent: "The proctor has been called. You can keep working while you wait.", helpOffline: "The call could not be sent because the network is down. Raise your hand and the proctor will come to you.",
    textSize: "Text size", smaller: "Smaller text", larger: "Larger text", light: "Save data",
    pausedTitle: "The exam is paused", pausedText: "The clock has stopped and you lose no time. Your work is safe and the exam opens again when the proctor lets it continue. Do not close this page.",
    msgTitle: "Message from the proctor", warnTitle: "Warning from the proctor", read: "I have read this", autoReminder: "The system has noted several times that you left the page, looked away or that someone was speaking. Please stay in front of the camera and look only at the exam.",
    packText: "If the network does not return before time runs out, save your work to a file and tell the proctor. The file is locked and only the exam system can open it.", packSave: "Save my work to a file", packDone: "The file is saved on this computer. Tell the proctor so it can be loaded into the system.", packFail: "The file could not be created on this computer. Keep this page open and tell the proctor.",
    readAloud: "Read this question", stopReading: "Stop reading", noVoice: "This computer has no voice for the language of the question. Please call the proctor.",
    bioConsent: "I separately agree that the system analyses my face, the direction I look in and objects seen by the camera during the exam. If you do not agree you can still take the exam: the camera only takes a photo from time to time and the proctor checks in person.",
    realTitle: "Real person check", realLead: "You will be asked to blink and turn your head, to confirm that this is a real person and not a photo.", realStart: "Start the check", realAgain: "The movement was not seen. Sit closer to the camera, in good light, and try again.",
    realOk: "Real person confirmed.", realStaff: "The system could not confirm this. You can still enter the exam and the proctor will look at the photo.", step: { blink: "Blink your eyes", left: "Turn your head to the left", right: "Turn your head to the right" },
    aiOff: "The AI assistant is not allowed in this exam, or the exam is paused.",
    msTitle: "Milestones during the project", msLead: "Send a short report at each milestone. Hand in the final version with the submit button.", msDue: "due {time}", msDone: "Handed in at {time}", msLate: "Handed in at {time}, late", msWhat: "What have you finished, and what is left?", msSend: "Hand in this milestone", msSaved: "Handed in.",
    fileBroken: "The file {name} is damaged and was not accepted. Open it on your computer, save a new copy and upload that.", fileHeld: "The file {name} is being held for staff to check, so it is not part of your work yet. Send another copy, or call the proctor.",
    file: {
      TYPE_MISMATCH: "The content does not match the file type. Export it again in the right format.", MACRO: "The file contains macros. Save it as .docx, .xlsx or .pptx without macros.", PROGRAM_INSIDE: "There is a program inside. Remove it and compress the files again.",
      LOCKED: "The file has a password. Remove the password and upload it again.", DAMAGED: "", TOO_COMPRESSED: "The compressed file opens to a very large size. Split it and send the parts.", ACTIVE_CONTENT: "The PDF contains a script or an attached file. Print it to a new PDF.",
    },
  },
  aid: {
    nav: "Special exam support", title: "Request special support for the exam", lead: "For candidates with a disability, a medical condition or another need. Send it before the exam day so the venue can prepare.",
    want: "What support do you need?", extra: "Extra time", extraHint: "Extra time (%)", large: "Large text", aloud: "Questions read aloud", captions: "Captions or a text version of anything with sound", venue: "Arrangements at the venue (seat, access, helper)",
    why: "Reason", whyHint: "Write briefly what matters for the exam. You do not need to describe your medical history.", doc: "Supporting document (if you have one)", docHint: "Image or PDF, under 5 MB.",
    consent: "I agree that AIVAC uses the health information in this request only to decide on and arrange support for the exam.", send: "Send request", sent: "Request sent. The answer will appear on this page.", withdraw: "Withdraw", withdrawn: "Request withdrawn.",
    mine: "Your requests", granted: "Approved support", note: "Note from the organisers", st: { REQUESTED: "Waiting for a decision", APPROVED: "Approved", REJECTED: "Not approved", WITHDRAWN: "Withdrawn", REPLACED: "Replaced by a newer request" }, needProfile: "Add your name and date of birth to your profile before sending a request.",
  },
  cs: {
    title: "Your exam is under review", banner: "The organisers are reviewing something in your exam. Please read it and send your explanation.", bannerDone: "The review of your exam has been decided.", open: "See details",
    lead: "This is not a decision yet. You have the right to explain before the exam board decides.", exam: "Exam", notice: "What the organisers told you", reply: "Your explanation", replyPh: "Describe what happened in your own words", send: "Send explanation", sent: "Explanation sent.",
    decision: "Decision of the exam board", upheld: "Violation confirmed", dismissed: "No violation", appeal: "You can appeal until {date}.", none: "None of your exams is under review.",
  },
};
export default liveEn;
