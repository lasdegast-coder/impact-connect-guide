// A ready-made programme for tests. Give only the columns a test is about.

import type { Programme } from "./recommendations.ts";

export function programme(changes: Partial<Programme> = {}): Programme {
  return {
    id: "VOL-01",
    name: "Bermbeheer met vrijwilligers",
    type: "Volunteering",
    host: null,
    description: "Volunteers restore road verges around Utrecht.",
    one_liner: null,
    url: "https://example.org/bermen",
    duration: null,
    location_details: "Utrecht",
    costs_details: "Not paid",
    deadline_details: null,
    main_field: "Nature & Biodiversity",
    other_fields: [],
    topics: ["road verges"],
    ways_of_contributing: ["Hands-on & Fieldwork"],
    skills: ["teamwork"],
    experience_level: 1,
    hours_per_week: "2-4",
    costs: "Free",
    languages: ["Dutch"],
    location: "Utrecht",
    deadline_status: "Rolling",
    next_deadline: null,
    good_fit_for: "Students who like working outside.",
    ...changes,
  };
}
