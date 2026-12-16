export const editorialReviewVersion = "caption-format-v1";

const internalDirections = /\*\[|\[plan |\[lien en bio\]|voix off|version "mystère"|photo floue d/i;

export function reviewEditorialCaption(text: string) {
  if (!text.trim()) return { status: "rejected", code: "MISSING_COPY" };
  if (internalDirections.test(text))
    return { status: "rejected", code: "INTERNAL_CREATIVE_DIRECTION" };
  if (!text.includes("**")) return { status: "accepted" };

  // Only repair paired, single-line emphasis. An unmatched marker still needs review.
  const proposedText = text.replace(/\*\*([^*\r\n]+)\*\*/g, "$1");
  return proposedText.trim() && !proposedText.includes("**") && !internalDirections.test(proposedText)
    ? { status: "rejected", code: "CAPTION_MARKUP", proposedText }
    : { status: "rejected", code: "CAPTION_MARKUP" };
}
