import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../App";
import "../styles.css";
import type { Tracked } from "../tracker";
import { fakeBackend } from "./fakeBackend";

// The demo page: the real screens, a pretend student and a pretend guide. Nothing is saved and
// nothing is sent anywhere. Reloading the page starts from the beginning.
const backend = fakeBackend();

// Three pretend programmes, so the tracker can be looked at and tried. They are made up: none of
// them is in the programmes database.
const tracker: Tracked[] = [
  { id: "demo-1", name: "Klimaat Challenge 2027", organisation: "Voorbeeld Stichting", kind: "Challenge", deadline: "2027-02-01", url: "https://example.org", stage: "saved" },
  { id: "demo-2", name: "Traineeship circulaire economie", organisation: "Voorbeeld BV", kind: "Traineeship", deadline: "2027-01-15", url: "https://example.org", stage: "saved" },
  { id: "demo-3", name: "Fellowship energietransitie", organisation: "Voorbeeld Fonds", kind: "Fellowship", url: "https://example.org", stage: "applied" },
];

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App demo={{ backend, userId: "demo-student", email: "demo@example.org", tracker }} />
  </StrictMode>,
);
