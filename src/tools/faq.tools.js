
import { getData } from "../config/dataStore.js";
import { ApiError } from "../utils/ApiError.js";

const tokenize = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1);

const calculateRelevance = (query, faq) => {
  const queryWords = tokenize(query);
  const questionWords = tokenize(faq.question);
  const answerWords = tokenize(faq.answer);

  const questionText = questionWords.join(" ");
  const answerText = answerWords.join(" ");

  let score = 0;

  for (const word of new Set(queryWords)) {
    if (questionWords.includes(word)) score += 3;
    if (answerWords.includes(word)) score += 1;
  }

  const normalizedQuery = query.trim().toLowerCase();

  if (faq.question.toLowerCase() === normalizedQuery) {
    score += 10;
  }

  if (faq.question.toLowerCase().includes(normalizedQuery)) {
    score += 5;
  }

  // Small preference for matching the complete query phrase.
  if (questionText.includes(normalizedQuery)) {
    score += 2;
  }

  return score;
};

export const searchFaqs = async (caller, args = {}) => {
  const { query } = args;

  if (
    typeof query !== "string" ||
    !query.trim()
  ) {
    throw new ApiError(
      400,
      "invalid_request",
      "A non-empty query is required"
    );
  }

  const faqs = await getData("faqs");

  const visibleFaqs = faqs.filter((faq) => {
    if (faq.audience === "internal") {
      return caller.role === "coach";
    }

    return faq.audience === "all";
  });

  const results = visibleFaqs
    .map((faq) => ({
      faq,
      score: calculateRelevance(query, faq),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }

      return b.faq.updated_at.localeCompare(a.faq.updated_at);
    })
    .slice(0, 5)
    .map(({ faq }) => ({
      faq_id: faq.faq_id,
      question: faq.question,
      answer: faq.answer,
      updated_at: faq.updated_at,
    }));

  return { results };
};
