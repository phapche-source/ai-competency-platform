/** International science news feeds read once a day. Add or remove a feed here; a broken feed is skipped. */
export type NewsSource = { name: string; url: string; topic: string };

export const NEWS_SOURCES: NewsSource[] = [
  { name: "ScienceDaily", url: "https://www.sciencedaily.com/rss/computers_math/artificial_intelligence.xml", topic: "AI_RESEARCH" },
  { name: "MIT News", url: "https://news.mit.edu/rss/topic/artificial-intelligence2", topic: "AI_RESEARCH" },
  { name: "Nature", url: "https://www.nature.com/subjects/machine-learning.rss", topic: "AI_RESEARCH" },
  { name: "Google DeepMind", url: "https://deepmind.google/blog/rss.xml", topic: "AI_RESEARCH" },
  { name: "Harvard Gazette", url: "https://news.harvard.edu/gazette/section/science-technology/feed/", topic: "SCIENCE" },
  { name: "ScienceDaily", url: "https://www.sciencedaily.com/rss/science_society/education_and_learning.xml", topic: "AI_EDUCATION" },
];

/** Most international items added per daily run, so the page stays readable. */
export const DAILY_LIMIT = 8;
/** Only items published within this many days are considered. */
export const MAX_AGE_DAYS = 10;
