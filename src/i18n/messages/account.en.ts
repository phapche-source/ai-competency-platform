import type accountVi from "./account.vi";

type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };

const accountEn: Shape<typeof accountVi> = {
  acct: {
    menu: "My account", signedInTitle: "You are already signed in", signedInAs: "Signed in as", switchNote: "Want to use or create another account? Sign out first.",
    signupLead: "Your account receives the confirmation email, shows your admission ticket and lets you sit the exam. After you sign up, we send you a confirmation email.",
    termsPre: "I have read and agree to the", and: "and",
    termsRequired: "Please tick the box to accept the Terms of Use and Privacy Policy.",
    rateLimited: "Too many emails were sent just now. Please wait a few minutes and try again.",
    exists: "{email} already has an account. Please sign in, or reset your password if you forgot it.",
    forgot: "Forgot password?",
    sentTo: "We sent a confirmation email to {email}. Open it and click the button to activate your account.",
    tipSpam: "Can't see it? Check your Spam or Promotions folder. The email comes from AIVAC Việt Nam.",
    tipWait: "It usually arrives within 1–2 minutes, sometimes longer.",
    tipWrong: "Typed the wrong email? Go back and sign up again with the right one.",
    resend: "Resend confirmation email", resendIn: "Resend in {s}s", resent: "Sent again. Please check your inbox.",
    notConfirmed: "This email has not been confirmed yet. Open the confirmation email (check Spam too), or resend it below.",
    linkExpired: "This link has expired or was already used. Please sign in, or ask for a new email.",
    forgotTitle: "Forgot password", forgotLead: "Enter the email you registered with. We will send you a link to set a new password.",
    sendReset: "Send reset link", resetSent: "If this email is registered, a password reset email will arrive in a few minutes. Please check Spam too.",
    newPwTitle: "Set a new password", repeatPw: "Repeat password", savePw: "Save new password",
    mismatch: "The two passwords do not match.",
    security: "Account security", welcome: "Your email is confirmed. Welcome!", pwChanged: "Password changed.",
  },
  legal: { termsTitle: "Terms of Use", privacyTitle: "Privacy Policy" },
};
export default accountEn;
