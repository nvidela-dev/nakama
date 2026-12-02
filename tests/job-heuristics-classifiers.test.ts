import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyJobRole,
  extractJobTechnologies,
} from "../src/features/jobs/heuristics-classifiers";

test("explicit job titles identify frontend, backend and full-stack; other titles are not guessed", () => {
  assert.equal(classifyJobRole("Senior Front-End Engineer"), "frontend");
  assert.equal(classifyJobRole("Staff Back‑end Developer"), "backend");
  assert.equal(classifyJobRole("Full Stack Software Engineer"), "fullstack");
  assert.equal(classifyJobRole("Front- and Back-end Software Engineer"), "fullstack");
  assert.equal(classifyJobRole("Engineering Manager"), "other");
  assert.equal(classifyJobRole("Senior Software Engineer (React/Node.js)"), "other");
  assert.equal(
    classifyJobRole("Frontend Engineer", ["Maintain server-side services sometimes."]),
    "frontend",
  );
});

test("generic role uses explicit duties, not technologies, requirements or teaming context", () => {
  assert.equal(
    classifyJobRole("Product Engineer", ["Build browser interfaces and design backend services."]),
    "fullstack",
  );
  assert.equal(
    classifyJobRole("Product Engineer", ["Build React components.", "Maintain REST APIs."]),
    "fullstack",
  );
  assert.equal(
    classifyJobRole("Product Engineer", [
      "You will develop user interfaces, collaborating with backend developers.",
    ]),
    "frontend",
  );
  assert.equal(
    classifyJobRole("Product Engineer", ["Build frontend components and consume REST APIs."]),
    "frontend",
  );
  assert.equal(
    classifyJobRole("Product Engineer", ["Own a backend service and partner with the UI team."]),
    "backend",
  );
  assert.equal(
    classifyJobRole("Product Engineer", [
      "Experience in front-end and backend programming preferred.",
      "Collaborate with frontend and backend teams.",
    ]),
    "other",
  );
  assert.equal(classifyJobRole("Product Engineer", ["React, Node.js, PostgreSQL"]), "other");
  assert.equal(
    classifyJobRole("Product Engineer", ["Build UI components using external APIs."]),
    "frontend",
  );
  assert.equal(
    classifyJobRole("Ingeniero de software", [
      "Desarrollar interfaces de usuario.",
      "Implementar APIs REST.",
    ]),
    "fullstack",
  );
  assert.equal(
    classifyJobRole("Product Engineer", ["Support frontend and backend teams in their work."]),
    "other",
  );
});

test("technology mentions normalize aliases and count one category-tagged key per listing", () => {
  const results = extractJobTechnologies([
    "TS, Typescript, JavaScript, React.js, ReactJS, React Native, Node JS",
    "Experience with Postgres, PostgreSQL, Amazon Web Services, AWS and Kubernetes (K8s).",
    "Java and C++",
    "Go",
  ]);
  assert.deepEqual(Object.fromEntries(results.map(({ label, category }) => [label, category])), {
    AWS: "cloud",
    "C++": "language",
    Go: "language",
    Java: "language",
    JavaScript: "language",
    Kubernetes: "tool",
    "Node.js": "platform",
    PostgreSQL: "database",
    React: "framework",
    "React Native": "framework",
    TypeScript: "language",
  });
});

test("soft skills and non-technology wording leave the listing without usable tech", () => {
  assert.deepEqual(
    extractJobTechnologies([
      "Communication, teamwork, leadership and system design",
      "Go take the lead and express your thoughts.",
    ]),
    [],
  );
  assert.deepEqual(
    extractJobTechnologies(["React Native", "Ruby on Rails"]).map((tech) => tech.label),
    ["Rails", "React Native"],
  );
});
