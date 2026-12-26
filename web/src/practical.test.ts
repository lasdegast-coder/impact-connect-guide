import { describe, expect, it } from "vitest";
import { NO_CHOICE, openPracticalSubjects, practicalAnswer, practicalSubjects, togglePlace } from "./practical";

describe("practicalSubjects", () => {
  it("finds what the guide asks in its list", () => {
    const dutch = `Dan nog een paar praktische dingen, kort:
- Hoeveel uur per week heb je naast je studie, en wanneer (tijdens het jaar, in de zomer)?
- Moet het betaald zijn, of is onbetaald ook prima?
- Nederlands, Engels, of allebei?
- Is overal in Nederland goed, of zit je vast aan één plek? En is buitenland een optie?`;
    expect(practicalSubjects(dutch)).toEqual(["hours", "period", "paid", "languages", "place"]);
    const english = `A few quick practical things, short answers are fine:
- What are you studying, and in which year?
- How many hours a week do you have, and when (during the year, summer, after graduating)?
- Does it need to be paid, or is unpaid fine?
- Dutch, English, or both?
- Is abroad an option, or Netherlands only?`;
    expect(practicalSubjects(english)).toEqual(["hours", "period", "paid", "languages", "place", "study"]);
  });

  it("only offers what was asked", () => {
    const message = `Helder. Nog twee korte praktische dingen:
- In welke taal of talen kun je meedoen, Nederlands, Engels of allebei?
- Wat studeer je en in welk jaar zit je?`;
    expect(practicalSubjects(message)).toEqual(["languages", "study"]);
  });

  it("finds them in a sentence too", () => {
    expect(practicalSubjects("Helder. Nog twee dingen: welke talen (Nederlands, Engels of allebei), en maakt de plek in Nederland niet uit?"))
      .toEqual(["languages", "place"]);
  });

  it("is quiet when the guide repeats the answers and asks something else", () => {
    expect(practicalSubjects(
      "Helder: acht uur per week, Nederlands en Engels, onbetaald mag, en het liefst in Nederland.\n\nIk heb genoeg voor een eerste samenvatting. Zal ik de samenvatting laten zien, of praten we eerst verder?",
    )).toEqual([]);
  });

  it("is quiet at one question", () => {
    expect(practicalSubjects("Nog één praktisch ding: in welke taal kun je meedoen, alleen Nederlands of ook Engels?")).toEqual([]);
    expect(practicalSubjects("Hoeveel uur per week heb je, en wanneer?")).toEqual([]);
    expect(practicalSubjects("Wanneer kreeg je de meeste energie van je studie?")).toEqual([]);
  });

  it("is quiet when the guide asks where an interest comes from", () => {
    expect(practicalSubjects("Een stap terug: wanneer begon dit je te interesseren? Was er een moment, een plek of een persoon?")).toEqual([]);
    expect(practicalSubjects("When did this start to matter to you? Was there a moment or a place, in the Netherlands or somewhere else?")).toEqual([]);
  });

  it("knows other words for the same questions", () => {
    expect(practicalSubjects("Two things are missing:\n- Does it have to be paid?\n- Are you studying now, for example a master, or have you finished?")).toEqual(["paid", "study"]);
    expect(practicalSubjects("- Is abroad an option for you?\n- Which master are you doing?")).toEqual(["place", "study"]);
    expect(practicalSubjects("- hoeveel uur per week je hebt, en in welke periode\n- of het betaald moet zijn")).toEqual(["hours", "period", "paid"]);
    expect(practicalSubjects("- Moet het betaald zijn?\n- Zit je vast aan één plek?\n- Studeer je nog?")).toEqual(["paid", "place", "study"]);
  });
});

describe("openPracticalSubjects", () => {
  const asks = { role: "guide", text: "Twee dingen:\n- Moet het betaald zijn?\n- Hoeveel uur per week heb je?" };

  it("offers them until the student has answered", () => {
    expect(openPracticalSubjects([asks])).toEqual(["hours", "paid"]);
    expect(openPracticalSubjects([asks, { role: "student", text: "8 uur, betaald" }])).toEqual([]);
    expect(openPracticalSubjects([asks, { role: "student", text: "8 uur" }, { role: "guide", text: "Helder. Wat trok je erin?" }])).toEqual([]);
  });

  it("keeps them when a CV was shared in between", () => {
    expect(openPracticalSubjects([asks, { role: "cv", text: "Stage" }, { role: "guide", text: "Dank je. Wat zoek je?" }])).toEqual(["hours", "paid"]);
  });
});

describe("practicalAnswer", () => {
  const choice = {
    ...NO_CHOICE,
    hours: "8" as const,
    periods: ["summer" as const, "year" as const],
    paid: "no" as const,
    languages: "both" as const,
    places: ["netherlands" as const, "online" as const],
    stage: "bachelor" as const,
    study: " Biologie,  tweede jaar. ",
  };

  it("says every choice in one plain sentence", () => {
    expect(practicalAnswer("nl", choice).split("\n")).toEqual([
      "Ik heb tot 8 uur per week.",
      "Ik kan tijdens het studiejaar en in de zomer.",
      "Onbetaald mag ook.",
      "Ik kan in het Nederlands en in het Engels werken.",
      "Overal in Nederland is goed.",
      "Online kan ook.",
      "Ik doe een bachelor.",
      "Mijn studie is Biologie, tweede jaar.",
    ]);
    expect(practicalAnswer("en", choice).split("\n")).toHaveLength(8);
  });

  it("says nothing about what was left open", () => {
    expect(practicalAnswer("nl", NO_CHOICE)).toBe("");
    expect(practicalAnswer("en", { ...NO_CHOICE, paid: "yes" })).toBe("It has to be paid.");
  });

  it("does not name a study for someone who does not study", () => {
    expect(practicalAnswer("en", { ...NO_CHOICE, stage: "none", study: "Biology" })).toBe("I'm not studying (any more).");
  });
});

describe("togglePlace", () => {
  it("keeps anywhere in the Netherlands and only Utrecht apart", () => {
    expect(togglePlace(["utrecht", "online"], "netherlands")).toEqual(["netherlands", "online"]);
    expect(togglePlace(["netherlands"], "utrecht")).toEqual(["utrecht"]);
    expect(togglePlace(["netherlands"], "netherlands")).toEqual([]);
  });
});
