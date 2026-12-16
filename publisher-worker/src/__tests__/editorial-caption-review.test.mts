import test from "node:test";
import assert from "node:assert/strict";
import { reviewEditorialCaption } from "../editorial-caption-review";

test("proposes a minimal editorial correction and accepts the corrected version", () => {
  const review = reviewEditorialCaption("Découvrez **un roman**. https://example.test/livre");
  assert.deepEqual(review, {
    status: "rejected", code: "CAPTION_MARKUP",
    proposedText: "Découvrez un roman. https://example.test/livre",
  });
  assert.deepEqual(reviewEditorialCaption(review.proposedText!), { status: "accepted" });
});

test("internal production instructions require an alternative", () => {
  assert.deepEqual(reviewEditorialCaption("**[Plan serré]** voix off"), {
    status: "rejected", code: "INTERNAL_CREATIVE_DIRECTION",
  });
});
