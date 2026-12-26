import { XMLParser } from "fast-xml-parser";
import type { BankItem, Key, Lang2, Opt, Options } from "./content";
import { AUTO_TYPES, say } from "./content";

/** QTI 3.0 items out; QTI 2.x and 3.0 items in. Vietnamese is the item language, English travels in our own metadata file. */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ident = (s: string) => s.replace(/[^A-Za-z0-9_.-]/g, "_").replace(/^([^A-Za-z_])/, "_$1");

export function toQti(i: BankItem, imageHref?: string): string {
  const p = `<qti-prompt>${esc(say(i.stem))}</qti-prompt>`, k = i.key, list = Array.isArray(i.options) ? i.options : [];
  const values = (v: string[]) => (v.length ? `<qti-correct-response>${v.map((x) => `<qti-value>${esc(x)}</qti-value>`).join("")}</qti-correct-response>` : "");
  const decl = (card: string, base: string, v: string[]) => `<qti-response-declaration identifier="RESPONSE" cardinality="${card}" base-type="${base}">${values(v)}</qti-response-declaration>`;
  const choices = (tag: string, o: Opt[], extra = "") => o.map((x) => `<${tag} identifier="${ident(x.key)}"${extra}>${esc(say(x.text))}</${tag}>`).join("");
  let d: string, b: string;
  if (i.type === "mcq" || i.type === "multi_select") {
    d = decl(i.type === "mcq" ? "single" : "multiple", "identifier", (k.correct ?? []).map(ident));
    b = `<qti-choice-interaction response-identifier="RESPONSE" max-choices="${i.type === "mcq" ? 1 : 0}">${p}${choices("qti-simple-choice", list)}</qti-choice-interaction>`;
  } else if (i.type === "ordering") {
    d = decl("ordered", "identifier", (k.correct_order ?? []).map(ident));
    b = `<qti-order-interaction response-identifier="RESPONSE" shuffle="true">${p}${choices("qti-simple-choice", list)}</qti-order-interaction>`;
  } else if (i.type === "matching" || i.type === "true_false") {
    const o = i.options && !Array.isArray(i.options) && "left" in i.options ? i.options : { left: list, right: [{ key: "TRUE", text: { vi: "Đúng" } }, { key: "FALSE", text: { vi: "Sai" } }] };
    const pairs = i.type === "matching" ? (k.pairs ?? []).map(([a, z]) => `${ident(a)} ${ident(z)}`) : (k.statements ?? []).map((s) => `${ident(String(s.id))} ${s.value ? "TRUE" : "FALSE"}`);
    d = decl("multiple", "directedPair", pairs);
    b = `<qti-match-interaction response-identifier="RESPONSE" max-associations="0">${p}<qti-simple-match-set>${choices("qti-simple-associable-choice", o.left, ' match-max="1"')}</qti-simple-match-set><qti-simple-match-set>${choices("qti-simple-associable-choice", o.right, ' match-max="0"')}</qti-simple-match-set></qti-match-interaction>`;
  } else if (i.type === "fill_blank") {
    d = decl("single", "string", (k.accepted ?? k.correct ?? []).slice(0, 1));
    b = `<p>${esc(say(i.stem)).replace(/_{3,}/, '<qti-text-entry-interaction response-identifier="RESPONSE"/>')}</p>`;
  } else if (i.type === "hotspot" && i.options && "regions" in i.options) {
    d = decl("single", "identifier", (k.correct ?? []).slice(0, 1).map(ident));
    b = `<qti-hotspot-interaction response-identifier="RESPONSE" max-choices="1">${p}<object type="image/png" data="${esc(imageHref ?? i.options.stimulus)}" width="1000" height="1000"/>${i.options.regions.map((r) => `<qti-hotspot-choice identifier="${ident(r.key)}" shape="rect" coords="${[r.x, r.y, r.x + r.w, r.y + r.h].map((n) => Math.round(n * 10)).join(",")}"/>`).join("")}</qti-hotspot-interaction>`;
  } else {
    d = decl("single", "string", []);
    b = `<qti-extended-text-interaction response-identifier="RESPONSE">${p}</qti-extended-text-interaction>`;
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="${ident(i.code)}" title="${esc(i.code)}" adaptive="false" time-dependent="false" xml:lang="vi">
${d}
<qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
<qti-item-body>${b}</qti-item-body>
${AUTO_TYPES.includes(i.type) ? '<qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct"/>\n' : ""}</qti-assessment-item>
`;
}

export function toManifest(files: { id: string; href: string }[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest xmlns="http://www.imsglobal.org/xsd/qti/qtiv3p0/imscp_v1p1" identifier="AIVAC-BANK"><metadata><schema>QTI Package</schema><schemaversion>3.0.0</schemaversion></metadata><organizations/><resources>
${files.map((f) => `<resource identifier="${ident(f.id)}" type="imsqti_item_xmlv3p0" href="${esc(f.href)}"><file href="${esc(f.href)}"/></resource>`).join("\n")}
</resources></manifest>
`;
}

type Node = { [tag: string]: Node[] | string } & { ":@"?: Record<string, string> };
const parser = new XMLParser({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: "", trimValues: false, parseTagValue: false, parseAttributeValue: false });
/** Tag names without the "qti-" prefix, dashes or namespace, in lower case: the same for QTI 2 and QTI 3. */
const plain = (t: string) => t.replace(/^.*:/, "").replace(/^qti-/, "").replace(/-/g, "").toLowerCase();
const tagOf = (n: Node) => Object.keys(n).find((k) => k !== ":@") ?? "";
const kids = (n: Node) => { const v = n[tagOf(n)]; return Array.isArray(v) ? v : []; };
const attr = (n: Node, name: string) => Object.entries(n[":@"] ?? {}).find(([k]) => plain(k) === name)?.[1];
const find = (n: Node, name: string): Node[] => kids(n).flatMap((c) => [...(plain(tagOf(c)) === name ? [c] : []), ...find(c, name)]);
const textOf = (n: Node, skip: string[] = []): string => {
  const t = tagOf(n);
  if (t === "#text") return String(n[t]);
  if (skip.includes(plain(t))) return plain(t) === "textentryinteraction" ? " ______ " : "";
  return kids(n).map((c) => textOf(c, skip)).join("") + (["p", "div", "li", "br"].includes(plain(t)) ? "\n" : "");
};
const clean = (s: string) => s.replace(/[ \t\r]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{2,}/g, "\n").trim();

/** Reads one assessment item. Interactions we do not support return null. */
export function fromQti(xml: string): BankItem | null {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) return null; // no document type definitions: they can pull in outside files
  const root = (parser.parse(xml) as Node[]).find((n) => plain(tagOf(n)) === "assessmentitem");
  if (!root) return null;
  const body = find(root, "itembody")[0];
  if (!body) return null;
  const correct = find(root, "responsedeclaration").slice(0, 1).flatMap((d) => find(d, "correctresponse")).flatMap((c) => find(c, "value")).map((v) => clean(textOf(v)));
  const cardinality = attr(find(root, "responsedeclaration")[0] ?? root, "cardinality");
  const list = (n: Node, tag: string): Opt[] => find(n, tag).map((c, i) => ({ key: attr(c, "identifier") ?? String(i + 1), text: { vi: clean(textOf(c)) } }));
  const stem = (skip: string[]): Lang2 => ({ vi: clean(textOf(body, skip)) });
  const out = (type: string, s: Lang2, options: Options, key: Key): BankItem => ({ code: attr(root, "identifier") ?? "", f: "", c: "", l: 0, type, stem: s, options, key });
  const ch = find(body, "choiceinteraction")[0];
  if (ch) return out(cardinality === "multiple" ? "multi_select" : "mcq", stem(["simplechoice"]), list(ch, "simplechoice"), { correct });
  const or = find(body, "orderinteraction")[0];
  if (or) return out("ordering", stem(["simplechoice"]), list(or, "simplechoice"), { correct_order: correct });
  const ma = find(body, "matchinteraction")[0];
  if (ma) {
    const [left, right] = find(ma, "simplematchset").map((s) => list(s, "simpleassociablechoice"));
    if (!left || !right) return null;
    const pairs = correct.map((x) => x.split(/\s+/) as [string, string]);
    if (right.length === 2 && right.every((r) => ["TRUE", "FALSE"].includes(r.key))) return out("true_false", stem(["simpleassociablechoice"]), left, { statements: pairs.map(([id, v]) => ({ id, value: v === "TRUE" })) });
    return out("matching", stem(["simpleassociablechoice"]), { left, right }, { pairs });
  }
  if (find(body, "textentryinteraction").length === 1) {
    const mapped = find(root, "mapentry").map((e) => attr(e, "mapkey") ?? "").filter(Boolean);
    return out("fill_blank", stem(["textentryinteraction"]), null, { correct, accepted: [...new Set([...correct, ...mapped])] });
  }
  if (find(body, "extendedtextinteraction").length) return out("extended_response", stem([]), null, { criteria: [{ title: "Nội dung trả lời", max: Number(attr(find(root, "outcomedeclaration")[0] ?? root, "normalmaximum")) || 10 }] });
  return null;
}
