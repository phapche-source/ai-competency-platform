/**
 * Prompt templates for AI-assisted item writing. Each template fixes the item
 * pattern the AI must follow, so examiners pick a pattern instead of writing
 * prompts. Templates are versioned; the version is logged with every item.
 * Custom templates approved in the database (ai_prompt_templates) are merged in.
 */
export type PromptTemplate = {
  id: string;
  version: number;
  name: { vi: string; en: string };
  summary: { vi: string; en: string };
  /** Populations it suits; empty = all. */
  populations?: string[];
  /** Domains it suits; empty = all. */
  domains?: string[];
  /** Instruction appended to the system rules (English, the source language). */
  instruction: string;
  /** Item needs a short exhibit (AI output, data table, policy excerpt). */
  exhibit?: boolean;
  source: "builtin" | "custom";
};

export const BUILTIN_TEMPLATES: PromptTemplate[] = [
  {
    id: "scenario", version: 1, source: "builtin",
    name: { vi: "Tình huống thực tế", en: "Real-world scenario" },
    summary: { vi: "Một tình huống ngắn đúng vai trò của đối tượng; hỏi cách xử lý tốt nhất.", en: "A short role-specific situation; ask for the best action." },
    instruction: "Pattern: a 2–4 sentence scenario set in the candidate's real role (classroom, lecture hall, workshop, school office, etc.), ending with 'What should X do first/best?'. Distractors are actions people commonly take that are partly right but miss the key principle.",
  },
  {
    id: "spot-the-error", version: 1, source: "builtin", exhibit: true,
    name: { vi: "Phát hiện lỗi trong kết quả AI", en: "Spot the error in AI output" },
    summary: { vi: "Kèm một đoạn trả lời của AI có lỗi (ảo giác, thiên lệch, sai số liệu); hỏi lỗi chính là gì.", en: "Shows an AI answer with a flaw (hallucination, bias, wrong figure); ask what the main problem is." },
    domains: ["D2", "D3", "D4", "D5"],
    instruction: "Pattern: include a short exhibit (max 90 words) that quotes an AI assistant's answer containing exactly one important flaw (fabricated source, outdated fact, biased generalisation, privacy leak, or arithmetic error). Ask which statement best describes the main problem or the best next step. Put the exhibit text in the stem after the line 'Exhibit:'.",
  },
  {
    id: "prompt-quality", version: 1, source: "builtin",
    name: { vi: "So sánh câu lệnh (prompt)", en: "Compare prompts" },
    summary: { vi: "Bốn câu lệnh cho cùng một mục tiêu; chọn câu lệnh tốt nhất và vì sao.", en: "Four prompts for one goal; choose the best one." },
    domains: ["D2", "D3", "D4"],
    instruction: "Pattern: state a concrete goal the candidate has, then give four alternative prompts as options. The key gives clear context, role, constraints and output format; each distractor misses one element (vague, leaks personal data, asks for a final decision the human must make, or lacks success criteria). Keep all four prompts of similar length.",
  },
  {
    id: "ethics-law", version: 1, source: "builtin",
    name: { vi: "Đạo đức, pháp lý và dữ liệu cá nhân", en: "Ethics, law and personal data" },
    summary: { vi: "Tình huống chạm tới NĐ 13/2023, Luật Bảo vệ dữ liệu cá nhân, bản quyền, liêm chính học thuật.", en: "Situations touching Decree 13/2023, the Personal Data Protection Law, copyright, academic integrity." },
    domains: ["D6", "D7", "D1"],
    instruction: "Pattern: a situation that raises an ethical, legal or data-protection issue in Vietnam (Decree 13/2023/ND-CP, the Personal Data Protection Law, copyright, academic integrity, child safety). Ask what the person should do or which principle applies. Do not test article numbers by memory; test the judgment. Avoid political content.",
  },
  {
    id: "concept-check", version: 1, source: "builtin",
    name: { vi: "Kiểm tra khái niệm", en: "Concept check" },
    summary: { vi: "Câu hỏi ngắn kiểm tra hiểu đúng một khái niệm cốt lõi (thích hợp cho L1–L2).", en: "Short item checking a core concept (good for L1–L2)." },
    instruction: "Pattern: a short, direct question about one core concept, phrased in everyday language for the population. Distractors are the most common misconceptions about that concept. Avoid textbook definitions copied verbatim.",
  },
  {
    id: "data-reading", version: 1, source: "builtin", exhibit: true,
    name: { vi: "Đọc và diễn giải số liệu", en: "Read and interpret data" },
    summary: { vi: "Kèm một bảng nhỏ hoặc kết quả đánh giá mô hình; hỏi kết luận hợp lý.", en: "Shows a small table or model evaluation; ask for the sound conclusion." },
    domains: ["D3", "D4", "D5", "D8"],
    instruction: "Pattern: include a small exhibit (a plain-text table of at most 5 rows, or a few metrics) about AI use or model results in an education setting. Ask which conclusion is best supported. Distractors over-generalise, confuse correlation and causation, or ignore sample size. Put the exhibit in the stem after the line 'Exhibit:'.",
  },
  {
    id: "leadership-policy", version: 1, source: "builtin", populations: ["F3", "F5", "F6"],
    name: { vi: "Chính sách và quản trị AI trong nhà trường", en: "AI policy and governance in institutions" },
    summary: { vi: "Dành cho giảng viên, giáo viên nghề và cán bộ quản lý: ra quyết định về chính sách, đầu tư, quản trị rủi ro.", en: "For lecturers, trainers and leaders: decisions about policy, investment and risk governance." },
    domains: ["D6", "D7", "D8"],
    instruction: "Pattern: a decision a lecturer, trainer or education leader must take about AI policy, procurement, staff development or risk governance in a Vietnamese institution. Ask for the most appropriate decision or first step. Distractors are plausible but skip stakeholder consultation, evidence, data protection, or proportionality.",
  },
];

export function templatesFor(all: PromptTemplate[], population: string, domain: string) {
  return all.filter((t) => (!t.populations?.length || t.populations.includes(population)) && (!t.domains?.length || t.domains.includes(domain)));
}

export const templateTag = (t: PromptTemplate) => `${t.source === "custom" ? "custom:" : ""}${t.id}@v${t.version}`;
