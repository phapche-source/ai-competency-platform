import "server-only";
import { bool, num, oneOf, text, uuid, BadField } from "./fields";
import { levels } from "./marking";
import type { RpcAction } from "./run";

const FILES = ["/quan-tri/tep"], REDO = ["/quan-tri/nop-lai"], DEFENCE = ["/quan-tri/bao-ve/[sessionId]/[seq]", "/quan-tri/bao-ve"];
export const PANEL_ROLES = ["RATER", "CHIEF_RATER", "MODERATOR", "EXAM_BOARD", "SME_REVIEWER", "EXAM_OPS"];
const task = (f: FormData) => ({ p_session_id: uuid(f, "session"), p_seq: num(f, "seq", 1, 50) });

export const practicalActions = {
  uploadPolicy: {
    roles: ["EXAM_BOARD", "PRODUCT_OWNER"], fn: "app_upload_policy_set", paths: FILES,
    args: (f) => {
      const exts = [...new Set(text(f, "exts").toLowerCase().split(/[\s,;.]+/).filter(Boolean))];
      if (!exts.length || exts.some((x) => !/^[a-z0-9]{1,8}$/.test(x))) throw new BadField("exts");
      return { p_max_mb: num(f, "mb", 1, 20), p_exts: exts, p_retention_months: num(f, "months", 1, 120) };
    },
  },
  fileRelease: { roles: ["EXAM_BOARD", "TECH_LEAD"], fn: "app_file_release", paths: FILES, args: (f) => ({ p_path: text(f, "path", 500), p_reason: text(f, "reason", 1000) }) },
  panelSet: { roles: ["EXAM_BOARD", "EXAM_OPS"], fn: "app_defense_panel_set", paths: DEFENCE, args: (f) => ({ ...task(f), p_user: uuid(f, "user"), p_on: bool(f, "on") }) },
  panelMark: { roles: PANEL_ROLES, fn: "app_defense_mark", paths: DEFENCE, args: (f) => ({ ...task(f), p_levels: levels(f), p_critical: bool(f, "critical"), p_comment: text(f, "comment", 8000) }) },
  panelConclude: { roles: PANEL_ROLES, fn: "app_defense_conclude", paths: DEFENCE, args: (f) => ({ ...task(f), p_questions: text(f, "questions", 20000), p_conclusion: oneOf(f, "conclusion", ["PASS", "FAIL", "REDO"]), p_note: text(f, "note", 8000) }) },
  redoPropose: { roles: ["EXAM_OPS", "EXAM_BOARD"], fn: "app_resubmit_propose", paths: REDO, args: (f) => ({ ...task(f), p_hours: num(f, "hours", 1, 168), p_reason: text(f, "reason", 2000) }) },
  redoDecide: { roles: ["EXAM_OPS", "EXAM_BOARD"], fn: "app_resubmit_decide", paths: REDO, args: (f) => ({ p_id: uuid(f, "id"), p_accept: bool(f, "accept") }) },
} satisfies Record<string, RpcAction>;
