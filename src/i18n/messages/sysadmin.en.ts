import type vi from "./sysadmin.vi";

const sysadminEn: typeof vi = {
  sx: {
    navSecurity: "Security", save: "Save", add: "Add", close: "Close", reason: "Reason", none: "Nothing here yet.", yes: "Yes", no: "No", date: "Date", status: "Status", note: "Note", who: "Person", action: "Action", saved: "Saved.", export: "Export CSV",
    needSql: "This feature is waiting for a database update.",
    mfaTab: "Two-step sign-in", mfaTitle: "Staff two-step sign-in", mfaLead: "{on} of {all} staff have it on. Each person turns it on under Account security.",
    mfaMine: "Open my account security", mfaFree: "It is not required for anyone yet.", mfaFrom: "Required from {date}.",
    mfaWhen: "Required from", mfaApply: "Set the date", mfaCancel: "Stop requiring it", mfaNote: "From this date, people who have not set it up can still sign in and are taken to the setup page; nobody is locked out. Whoever sets the date must have it on and have saved recovery codes.",
    mfaApplyConfirm: "Require two-step sign-in for all staff from this date?",
    mfaRecovery: "Recovery codes left", lastSignIn: "Last sign-in", mfaReset: "Remove second step", mfaResetTitle: "Remove two-step sign-in for {email}", mfaResetLead: "Do this only after checking the person's identity by phone or in person. They are signed out everywhere, then sign in with their password and set it up again.",
    logVerify: "Check the log for changes", logNoSeal: "No sealed batch yet; {n} entries are waiting. The system seals them every hour.",
    logOk: "The log is intact: {events} entries in {seals} batches, up to {to}. Last batch code: {hash}", logBad: "Batch {n} does not match: a line was changed or removed between {from} and {to}. Please open a security incident.",
    e: {
      ENABLE_OWN_MFA_FIRST: "Turn on two-step sign-in for your own account first, then sign in with a code.", NEED_RECOVERY_CODES: "Create and save recovery codes for your own account first.", CANNOT_RESET_SELF: "You cannot do this for yourself here. Use a recovery code or ask another administrator.", MFA_REQUIRED: "Enter your two-step code first.",
    },
  },
};
export default sysadminEn;
