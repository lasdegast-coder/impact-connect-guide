import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../App";
import "../styles.css";
import { fakeBackend } from "./fakeBackend";

// The demo page: the real screens, a pretend student and a pretend guide. Nothing is saved and
// nothing is sent anywhere. Reloading the page starts from the beginning. The tracker starts
// empty, like a real student's, and fills with the pretend programmes that get a like.
const backend = fakeBackend();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App demo={{ backend, userId: "demo-student", email: "demo@example.org" }} />
  </StrictMode>,
);
