/**
 * Item review pipeline, mirroring lifecycle_transition_rules in the DB.
 * The DB is the authority (it re-checks role, separation of duties and required
 * prior reviews); this file only drives labels, defaults and checklists in the UI.
 */
/** All item lifecycle states; labels live in messages (adm.stage.*). */
export const STAGES = [
  "BLUEPRINT", "DRAFT", "REVISION", "SME_REVIEW", "PSYCHOMETRIC_REVIEW", "FAIRNESS_REVIEW", "ACCESSIBILITY_REVIEW",
  "LOCALIZATION_REVIEW", "MEASUREMENT_EQUIVALENCE_REVIEW", "SECURITY_CLASSIFICATION", "PILOT_READY", "PILOT",
  "POST_PILOT_REVIEW", "APPROVAL_RELEASE", "ACTIVE", "MONITORING", "QUARANTINED", "RETIRED",
];

/** Recommended forward path. Every stage before APPROVAL_RELEASE is needed for ACTIVE (SME, accessibility, security, equivalence for EN source). */
export const PIPELINE = [
  "DRAFT", "SME_REVIEW", "PSYCHOMETRIC_REVIEW", "FAIRNESS_REVIEW", "ACCESSIBILITY_REVIEW",
  "LOCALIZATION_REVIEW", "MEASUREMENT_EQUIVALENCE_REVIEW", "SECURITY_CLASSIFICATION", "APPROVAL_RELEASE", "ACTIVE",
];

export function recommendedNext(state: string): string | null {
  const i = PIPELINE.indexOf(state);
  return i >= 0 && i < PIPELINE.length - 1 ? PIPELINE[i + 1] : null;
}

/** Which content review a stage records before it moves on. */
export const STAGE_REVIEW: Record<string, string> = {
  SME_REVIEW: "SME_REVIEW",
  PSYCHOMETRIC_REVIEW: "PSYCHOMETRIC_REVIEW",
  FAIRNESS_REVIEW: "FAIRNESS_REVIEW",
  ACCESSIBILITY_REVIEW: "ACCESSIBILITY_REVIEW",
  LOCALIZATION_REVIEW: "LOCALIZATION_REVIEW",
  MEASUREMENT_EQUIVALENCE_REVIEW: "MEASUREMENT_EQUIVALENCE_REVIEW",
  SECURITY_CLASSIFICATION: "SECURITY_REVIEW",
};

/** `key` is stored with the review; `label` is a message key under adm.check. */
export type Check = { key: string; label: string };

const EQUIVALENCE: Check[] = [
  { key: "semantic", label: "semantic" },
  { key: "terminology", label: "terminology" },
  { key: "instruction", label: "instruction" },
  { key: "difficulty", label: "difficulty" },
  { key: "answerKey", label: "answerKey" },
  { key: "leakage", label: "leakage" },
  { key: "cultural", label: "cultural" },
];

export const CHECKLIST: Record<string, Check[]> = {
  SME_REVIEW: [
    { key: "alignment", label: "alignment" },
    { key: "level", label: "level" },
    { key: "key_correct", label: "key_correct" },
    { key: "distractors", label: "distractors" },
    { key: "currency", label: "currency" },
  ],
  PSYCHOMETRIC_REVIEW: [
    { key: "difficulty", label: "difficulty_fit" },
    { key: "one_construct", label: "one_construct" },
    { key: "no_cue", label: "no_cue" },
  ],
  FAIRNESS_REVIEW: [
    { key: "bias", label: "bias" },
    { key: "context", label: "context" },
  ],
  ACCESSIBILITY_REVIEW: [
    { key: "readable", label: "readable" },
    { key: "no_visual_only", label: "no_visual_only" },
  ],
  LOCALIZATION_REVIEW: EQUIVALENCE,
  MEASUREMENT_EQUIVALENCE_REVIEW: EQUIVALENCE,
  SECURITY_CLASSIFICATION: [
    { key: "no_leak", label: "no_leak" },
    { key: "class_ok", label: "class_ok" },
  ],
};
