import { assertEquals } from "jsr:@std/assert@1";
import { checkCvTopics, MAX_CV_TOPIC_LENGTH, MAX_CV_TOPICS } from "./cv.ts";

Deno.test("only short lines without anything personal are kept from a CV, each once", () => {
  assertEquals(
    checkCvTopics([
      "  Stage bij een waterschap,\n grondwater gemeten ",
      "- Penningmeester van de studievereniging",
      "penningmeester van de studievereniging",
      "Bereikbaar via 06 1234 5678",
      "Portfolio op www.example.nl/werk",
      "Geboren 12-03-2003",
      "[weggehaald] in Utrecht",
      "x".repeat(MAX_CV_TOPIC_LENGTH + 1),
      42,
      "",
    ]),
    ["Stage bij een waterschap, grondwater gemeten", "Penningmeester van de studievereniging"],
  );
  assertEquals(checkCvTopics("not a list"), []);
  assertEquals(checkCvTopics(Array.from({ length: 10 }, (_, index) => `Project ${index + 1}`)).length, MAX_CV_TOPICS);
});
