import type vi from "./secure.vi";

const secureEn: typeof vi = {
  mfa: {
    title: "Two-step sign-in", on: "On", off: "Off",
    lead: "When you sign in, you enter your password and a 6-digit code from an app on your phone. Someone who learns your password still cannot get in.",
    turnOn: "Turn on two-step sign-in", step1: "Install Google Authenticator or Microsoft Authenticator on your phone.",
    step2: "Open the app, choose to add an account and scan this code:", qrAlt: "QR code that adds your AIVAC account to an authenticator app", manual: "Cannot scan? Type this key:",
    step3: "Enter the 6-digit code shown in the app:", confirm: "Confirm", code: "6-digit code",
    phone: "Phone {n}", remove: "Remove", addPhone: "Add a backup phone", newCodes: "Create new recovery codes", codesLeft: "{n} unused recovery codes left.",
    newCodesConfirm: "Your old recovery codes will stop working. Create a new set?", offConfirm: "Remove this phone from your account? If it is the only one, two-step sign-in turns off.",
    codesTitle: "Save your 10 recovery codes", codesLead: "If you lose your phone, enter one of these codes to get back into your account. Each works once. Keep them somewhere safe, away from your password. They are shown only now.",
    fileTitle: "AIVAC account recovery codes", download: "Download", print: "Print", savedThem: "I have saved these codes somewhere safe", done: "Done",
    askTitle: "Enter your code", askLead: "Open the authenticator app on your phone and enter the 6-digit code for your AIVAC account.",
    lostPhone: "Lost your phone or cannot get a code?", lostLead: "Enter one of your saved recovery codes. The old authenticator is removed and you set up a new phone.",
    recoveryCode: "Recovery code", useRecovery: "Use recovery code", lostAll: "No recovery codes left? Write to admin@aivac.vn. AIVAC will check your identity and remove the old authenticator.",
    badCode: "The code is wrong or has expired. Enter the latest code in the app.", badRecovery: "This recovery code is wrong or already used.", tooMany: "Too many attempts. Please wait 15 minutes and try again.",
    tryAgain: "That did not work. Reload the page and try again.", codesFailed: "Two-step sign-in is on, but the recovery codes could not be created. Reload the page and choose Create new recovery codes.",
    recovered: "You are back in your account. The old authenticator was removed; please turn two-step sign-in on again on your new phone.",
    requiredNow: "Your role requires two-step sign-in. Turn it on here, it takes about 2 minutes, then carry on.", requiredSoon: "From {date} your role requires two-step sign-in. Turn it on now to avoid an interruption.",
    devices: "Signed-in devices", devicesLead: "See a device you do not know? Sign it out and change your password.", thisDevice: "This device",
    since: "Signed in {date}", lastSeen: "Last used {date}", signOutDevice: "Sign out", signOutOthers: "Sign out all other devices",
  },
};
export default secureEn;
