/** International AI competency frameworks shown on /khung-quoc-te. Facts checked against official pages, Dec 2026. */
type Bi = { vi: string; en: string };
export type IntlFramework = {
  code: string; name: Bi; issuer: Bi; year: string; audience: Bi; structure: Bi; levels: Bi;
  points: Bi[]; url: string; assessed: boolean;
};

export const INTL_FRAMEWORKS: IntlFramework[] = [
  {
    code: "UNESCO-S",
    name: { vi: "Khung năng lực AI cho học sinh (UNESCO)", en: "AI Competency Framework for Students (UNESCO)" },
    issuer: { vi: "UNESCO", en: "UNESCO" }, year: "2024",
    audience: { vi: "Học sinh phổ thông", en: "School students" },
    structure: { vi: "4 chiều: Tư duy lấy con người làm trung tâm · Đạo đức AI · Kỹ thuật và ứng dụng AI · Thiết kế hệ thống AI", en: "4 dimensions: Human-centred mindset · Ethics of AI · AI techniques and applications · AI system design" },
    levels: { vi: "3 mức: Hiểu · Áp dụng · Sáng tạo", en: "3 levels: Understand · Apply · Create" },
    points: [
      { vi: "Ra mắt tại Tuần lễ Học tập số 2024, nhằm giúp học sinh trở thành người dùng và người đồng sáng tạo AI có trách nhiệm.", en: "Launched at Digital Learning Week 2024 to help students become responsible users and co-creators of AI." },
      { vi: "Nhấn mạnh quyền tự chủ của con người và tác động xã hội, môi trường của AI.", en: "Stresses human agency and the social and environmental impact of AI." },
    ],
    url: "https://www.unesco.org/en/articles/ai-competency-framework-students", assessed: false,
  },
  {
    code: "UNESCO-T",
    name: { vi: "Khung năng lực AI cho giáo viên (UNESCO)", en: "AI Competency Framework for Teachers (UNESCO)" },
    issuer: { vi: "UNESCO", en: "UNESCO" }, year: "2024",
    audience: { vi: "Giáo viên các cấp", en: "Teachers" },
    structure: { vi: "5 chiều: Tư duy lấy con người làm trung tâm · Đạo đức AI · Nền tảng và ứng dụng AI · Sư phạm với AI · AI cho phát triển nghề nghiệp", en: "5 dimensions: Human-centred mindset · Ethics of AI · AI foundations and applications · AI pedagogy · AI for professional development" },
    levels: { vi: "3 mức: Tiếp thu · Đào sâu · Sáng tạo", en: "3 levels: Acquire · Deepen · Create" },
    points: [
      { vi: "Định hướng cho việc bồi dưỡng giáo viên dùng AI trong dạy học một cách an toàn, hiệu quả và có đạo đức.", en: "Guides teacher training on using AI in teaching safely, effectively and ethically." },
    ],
    url: "https://www.unesco.org/en/articles/ai-competency-framework-teachers", assessed: false,
  },
  {
    code: "AILIT",
    name: { vi: "Khung AI Literacy (Ủy ban châu Âu và OECD)", en: "AI Literacy Framework (European Commission & OECD)" },
    issuer: { vi: "Ủy ban châu Âu (EC) và OECD", en: "European Commission (EC) and OECD" }, year: "2026",
    audience: { vi: "Giáo dục tiểu học và trung học", en: "Primary and secondary education" },
    structure: { vi: "4 lĩnh vực: Tương tác với AI · Sáng tạo cùng AI · Quản lý AI · Thiết kế AI; 19 năng lực gồm kiến thức, kỹ năng, thái độ", en: "4 domains: Engaging with AI · Creating with AI · Managing AI · Designing AI; 19 competences across knowledge, skills and attitudes" },
    levels: { vi: "Mô tả theo các năng lực, không chia bậc chứng nhận", en: "Described by competence, no certification levels" },
    points: [
      { vi: "Công bố ngày 18/6/2026, là cơ sở xây dựng lĩnh vực đánh giá hiểu biết AI của PISA 2029.", en: "Presented on 18 June 2026; it feeds into the PISA 2029 AI literacy assessment domain." },
    ],
    url: "https://digital-skills-jobs.europa.eu/en/latest/research/ailit-framework", assessed: false,
  },
  {
    code: "DIGCOMP3",
    name: { vi: "DigComp 3.0 — Khung năng lực số châu Âu", en: "DigComp 3.0 — European Digital Competence Framework" },
    issuer: { vi: "Trung tâm Nghiên cứu chung (JRC), Ủy ban châu Âu", en: "Joint Research Centre (JRC), European Commission" }, year: "2025",
    audience: { vi: "Mọi công dân", en: "All citizens" },
    structure: { vi: "Giữ cấu trúc các lĩnh vực năng lực số; AI (kể cả AI tạo sinh) được lồng vào mọi lĩnh vực; hơn 500 kết quả học tập", en: "Keeps the digital competence areas; AI (including generative AI) is built into every area; over 500 learning outcomes" },
    levels: { vi: "Các mức thành thạo từ cơ bản đến chuyên sâu", en: "Proficiency levels from foundation to highly specialised" },
    points: [
      { vi: "Cập nhật ngày 27/11/2025, bổ sung AI, an ninh mạng, quyền số, sức khỏe số và chống tin sai lệch.", en: "Updated 27 November 2025, adding AI, cybersecurity, digital rights, wellbeing and misinformation." },
    ],
    url: "https://joint-research-centre.ec.europa.eu/scientific-activities/key-competences-lifelong-learning/digital-competence-framework-digcomp/digcomp-30_en", assessed: false,
  },
  {
    code: "VN-TT02",
    name: { vi: "Khung năng lực số cho người học (Bộ GD&ĐT)", en: "Digital Competence Framework for Learners (Vietnam MOET)" },
    issuer: { vi: "Bộ Giáo dục và Đào tạo Việt Nam — Thông tư 02/2025/TT-BGDĐT", en: "Vietnam Ministry of Education and Training — Circular 02/2025/TT-BGDĐT" }, year: "2025",
    audience: { vi: "Người học từ phổ thông đến đại học", en: "Learners from school to university" },
    structure: { vi: "6 miền, 24 năng lực thành phần; miền 6 là “Ứng dụng trí tuệ nhân tạo”", en: "6 domains, 24 competences; domain 6 is “Applying artificial intelligence”" },
    levels: { vi: "4 trình độ, 8 bậc", en: "4 proficiency stages, 8 levels" },
    points: [
      { vi: "Có hiệu lực từ 11/3/2025. Là căn cứ trong nước để Khung AIVAC kết nối với chương trình năng lực số tại nhà trường.", en: "In force since 11 March 2025. Vietnam's reference point for connecting the AIVAC framework to school digital competence programmes." },
    ],
    url: "https://thuvienphapluat.vn/van-ban/Giao-duc/Circular-02-2025-TT-BGDDT-Digital-Competence-Framework-646278.aspx", assessed: false,
  },
  {
    code: "DEC",
    name: { vi: "Khung AI Literacy của Digital Education Council", en: "Digital Education Council AI Literacy Framework" },
    issuer: { vi: "Digital Education Council", en: "Digital Education Council" }, year: "2025",
    audience: { vi: "Giáo dục đại học (giảng viên, sinh viên)", en: "Higher education (faculty and students)" },
    structure: { vi: "5 chiều: Hiểu AI và dữ liệu · Tư duy phản biện và phán đoán · Dùng AI có đạo đức, có trách nhiệm · Lấy con người làm trung tâm, trí tuệ cảm xúc và sáng tạo · Chuyên môn lĩnh vực", en: "5 dimensions: Understanding AI and data · Critical thinking and judgement · Ethical and responsible AI use · Human-centricity, emotional intelligence and creativity · Domain expertise" },
    levels: { vi: "Các mức năng lực nối tiếp cho từng chiều", en: "Sequential competency levels for each dimension" },
    points: [
      { vi: "Hướng dẫn các trường đại học xây dựng chương trình hiểu biết AI cho giảng viên và sinh viên.", en: "Guides universities in building AI literacy programmes for faculty and students." },
    ],
    url: "https://campustechnology.com/articles/2025/03/31/digital-education-council-defines-5-dimensions-of-ai-literacy.aspx", assessed: false,
  },
  {
    code: "AI4K12",
    name: { vi: "Năm ý tưởng lớn về AI (AI4K12)", en: "Five Big Ideas in AI (AI4K12)" },
    issuer: { vi: "AAAI và CSTA (Hoa Kỳ)", en: "AAAI and CSTA (USA)" }, year: "2019–nay",
    audience: { vi: "Học sinh mẫu giáo đến lớp 12", en: "K-12 students" },
    structure: { vi: "5 ý tưởng: Tri giác · Biểu diễn và suy luận · Học máy · Tương tác tự nhiên · Tác động xã hội", en: "5 ideas: Perception · Representation and reasoning · Learning · Natural interaction · Societal impact" },
    levels: { vi: "Theo các nhóm lớp", en: "By grade band" },
    points: [
      { vi: "Nền tảng phổ biến cho chương trình dạy AI ở phổ thông tại Hoa Kỳ.", en: "A widely used basis for K-12 AI curricula in the United States." },
    ],
    url: "https://ai4k12.org/", assessed: false,
  },
  {
    code: "EU-AIACT",
    name: { vi: "Nghĩa vụ hiểu biết AI — Điều 4 Đạo luật AI của EU", en: "AI literacy duty — Article 4 of the EU AI Act" },
    issuer: { vi: "Liên minh châu Âu", en: "European Union" }, year: "2025",
    audience: { vi: "Nhân sự của tổ chức cung cấp và sử dụng hệ thống AI", en: "Staff of organisations that provide or deploy AI systems" },
    structure: { vi: "Yêu cầu pháp lý: tổ chức phải bảo đảm nhân sự có đủ hiểu biết về AI phù hợp với vai trò", en: "Legal requirement: organisations must ensure staff have sufficient AI literacy for their role" },
    levels: { vi: "Không quy định bậc", en: "No levels defined" },
    points: [
      { vi: "Áp dụng từ 2/2/2025. Cho thấy hiểu biết AI của người lao động đang trở thành yêu cầu bắt buộc, không chỉ là lợi thế.", en: "Applies since 2 February 2025, showing workforce AI literacy is becoming a requirement, not just an advantage." },
    ],
    url: "https://artificialintelligenceact.eu/article/4/", assessed: false,
  },
];
