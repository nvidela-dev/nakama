# Domain vocabulary and conceptual model

This logical model guides the implementation. M1/M2 tables live in reviewed SQL migrations; comments/activity are implemented; remaining lifecycle policy is still planned. [Flows](flows.md) own stage names; [collaboration](collaboration.md) owns access policy.

| Term | Meaning |
| --- | --- |
| Person | A Clerk identity; profile display data is not an authorization rule. |
| Project | An idea, purpose, flow, answers, discussions, decisions, and members. The access boundary. |
| Membership | A person's role and active/removed access to one project. |
| Invitation | A time-limited offer, separate from membership until accepted. |
| Flow template | Versioned project guidance; projects retain their chosen version. |
| Stage | Named flow section containing a question subdiagram and discussion. |
| Node | Stable, addressable question, activity, or outcome; not every diagram box needs a text field. |
| Answer revision | Content with author, timestamp, revision ID, and optional evidence. One supported image or Markdown file can be attached on each save, within the existing file limits. Saved files belong to the exact revision and stay available through question history to current project members. |
| Learning | Observation, including an unfavorable result or uncertainty. |
| Decision | Explicit choice with rationale and author/time, not inferred from completion count. |
| Comment | Discussion targeting exactly one project, stage, node, or project activity scope; not automatically an answer. |
| Activity | Attributable edit, decision, membership change, or future proposal review. |
| Task | Small planned action; detailed scheduling is deferred. |
| Artifact | A named project output in progress or ready, optionally associated with a stage; image set, Markdown document, or linked software. |

```mermaid
erDiagram
  PERSON ||--o{ MEMBERSHIP : holds
  PROJECT ||--|{ MEMBERSHIP : grants
  PROJECT ||--o{ INVITATION : offers
  FLOW_TEMPLATE o|--o{ PROJECT : guides
  PROJECT ||--o{ STAGE : contains
  STAGE ||--|{ NODE : contains
  NODE ||--o{ ANSWER_REVISION : records
  PROJECT ||--o{ COMMENT : scopes
  PROJECT ||--o{ DECISION : records
  PROJECT ||--o{ ACTIVITY : records
```

This summarizes ownership, not every foreign key. Comments additionally target one scope within their project. Decisions can reference stages/nodes and evidence. Stage/node instances retain stable IDs and template keys so exports/history survive label changes. A newly captured project may have no flow/stages; choosing a flow instantiates its stages.

## State and progress (implemented in the guided-flow slice)

- Node: `unanswered`, `draft`, `answered`, `skipped`, or `blocked`. An answer can explicitly record an unknown; empty text alone is not answered. Skips have reasons; blocked nodes retain drafts and explain blockers.
- Stage: `not_started`, `in_progress`, or `reviewed`. A human marks reviewed after considering the outcome. Reopening preserves history.
- Project: `active`, `parked`, or `finished_enough`. Decisions record changes and rationale; resuming preserves work.
- Archiving controls where a project is listed. Members can open archived projects from the Projects screen. Archiving and restoring preserve the project's flow state.

Show “answered X of Y question nodes” with separate skipped/blocked counts. Activity/outcome nodes are excluded from the denominator. Percentage is not validity or viability. A negative finding can be answered; parking can be a reviewed outcome.

Recommend a next node without locking earlier content or forcing every answer. A stage may be reviewed with unresolved questions if the person records them and explains the decision. Changed upstream answers flag dependent conclusions for review rather than deleting them. Dependency edges guide work; they do not grant access.

## Integrity rules

Every nested record must resolve to the same project; validate server-side and use database constraints where possible. Membership is unique per person/project. Under the proposed policy a project always retains an active owner. Answer edits check revisions to prevent silent overwrite. Store UTC timestamps; display local time.

Template updates never silently rewrite existing projects. Flow/version migration needs a preview of retained/unmapped answers; defer it in the first version. Whole-project deletion follows the owner-confirmed permanent removal policy in [collaboration](collaboration.md). Account retention/deletion and ownership succession remain deferred.

## Comment and activity records — 2026-10-22

Comments belong to one project and one scope: project, stage, node, project tasks, or project artifacts. Stage/node targets require the selected project flow; the server validates stable template keys. Authors retain their display name recorded with each comment when they leave. Revisions prevent silent overwrites. Deleted bodies are blanked permanently while the comment ID, original author/time, and deletion marker remain. Discussion does not count toward answered progress or invalidate answer reviews.

Activity describes attributable recorded actions. Current comment bodies are not duplicated into activity. Existing answer revisions and stage reviews provide historical source events; new project, flow, invitation, membership, and comment events are stored in a project-owned activity table. Former-member labels do not re-grant access. Whole-project deletion cascades through both stores.

## Outcomes and related projects — accepted direction, 2026-10-22

A project can produce one or more outcomes, such as a conclusion, actionable next steps, or an artifact. An outcome may motivate several follow-up projects; projects may be related to each other. These are distinct from answer counts or a stage-review flag. The first Investigation implementation records an output choice and developed result as ordinary answers. Artifacts now have dedicated project-scoped records; universal outcome records remain future work. Directed project relationships and spawning are implemented locally. Related projects retain independent membership boundaries, including when listing or following relationships.

## Project tasks — 2026-10-22

A Task is a project-scoped unit of work with a stable ID, title, Ready/In progress/Done status, optional parent task, saved collapsed state, attribution, and timestamps. It is independent of guided-flow nodes and question progress. Display numbers such as 1.2.1 are derived from sibling insertion order and change after deletion. Completing a parent never infers child completion: explicitly choose only the parent or its entire subtree. Reopening a task does not change its children. Deleting a task removes its subtree after confirmation. All task mutations compare the project task-list revision; conflicts retain the draft and require review before retrying.

Lock-In imports append a selected source tree into one authorized Nakama project, assigning new stable IDs and retaining task metadata. An import receipt prevents re-importing the exact same normalized source project. Export produces a version 1 Lock-In state with only the current project, no application memberships, guided answers, or comments. Cross-project relationships and spawning are separate from task import/export.

## Project artifacts — 2026-10-23

An Artifact belongs to exactly one project and optionally one of its selected flow's stages. It is an output, distinct from an answered node, stage review, project state, or conclusion. Image/design artifacts contain up to six uploaded images; Markdown artifacts contain one replaceable uploaded document; software artifacts reference an HTTPS GitHub repository/release/source URL. Artifact type is fixed at creation. An artifact's stable private URL links back to its project and stage.

Artifacts begin In progress and may exist before their output. Ready (shown as Ready to use / Listo para usar) is an explicit state requiring at least one correctly typed image, a Markdown file, or a GitHub link. An artifact's own shared to-do list holds up to 100 flat, individually named Ready/In progress/Done tasks. Tasks do not automatically set artifact readiness, guided progress, or project state; these tasks are separate from the project's hierarchical To-do list and its Lock-In file interchange.

One artifact revision protects metadata, to-dos, uploads, file removal, and deletion. A stale writer receives the latest authorized snapshot and retains drafts for explicit reconciliation. Replacing a file or changing the output set retains the previous output as an artifact version in the same transaction. Earlier output is still opened through the project-member-checked file route. New artifacts have independent histories. Software history retains earlier links, not copies of the external repository contents. Removing an image artifact's last ready output requires first returning it to In progress. Deleting an artifact removes its files/to-dos; project deletion cascades through artifacts too.

## Project lineage — 2026-10-23

A directed project link records a source project and a spawned project. Either endpoint can have several links: several projects can contribute to one new project, and one project can spawn several follow-ups. Self-links and circular ancestry are rejected. Repeated links are idempotent. Links describe origin, not task dependencies or shared ownership.

Spawning atomically creates the new project, creator's owner membership, optional selected flow, and selected source links. No memberships, answers, comments, tasks, artifacts, or files are copied. Links can also connect existing projects or be removed without deleting either endpoint. Deleting a project cascades only its incident links; linked projects survive.

## Persistence normalization and types — 2026-10-23

Artifact to-dos are now individual rows keyed by project, artifact, and task ID, with explicit position and the shared Task status vocabulary. Their update/reorder still compares and increments the artifact revision in one transaction. File size is computed from the stored payload. Node status, Task status, Artifact kind/readiness/media type, Membership role, Project state, Flow ID, activity kind, and answer origin have database enum types shared with generated TypeScript and input validators.

Current answers and historical revisions enforce the same content/state rules. Activity's optional comment reference resolves to the same project. Project/task ancestry and artifact output invariants are also guarded by the database. Storage types describe actual nullability and driver values; UI projections and untrusted operation inputs are separate contracts.

## Product glossary and naming contract — 2026-10-24

This document owns the system vocabulary and state contracts.

Use **Flow** for selected guidance, **Stage** for its sections, **Node** for addressable questions/activities/outcomes, and **Answer** for saved node content. Use **Project flow** for the guidance workspace and **Save answer** for answer submission. “Workflow,” “journey,” and “step” are synonyms or legacy presentation identifiers, not additional entities. New domain code should use `flow`, `stage`, `node`, and `answer`; existing component names, URL parameters, database enums, and interchange fields remain compatible.

Use **Task** for work, qualified as **Project task** (hierarchical) or **Artifact task** (flat) when ambiguous. “To-do” names the task workspace, not another entity. **Artifact readiness** and **Task status** are independent: a ready task is available to start; a ready artifact has usable output. **Discussion** names the conversation; **Comment** names one message. **Activity** names an attributable event, qualified as an activity node or operational log when referring to those different concepts.

**Learning**, **Decision**, and **Outcome** describe domain concepts; they do not imply universal dedicated storage or editors. Outcomes currently use answers and artifacts. Project context exports include guided learning, discussions and revisions as readable Markdown. **Project lineage** records source/spawned relationships and never implies inherited membership or copied content.

## Experiment lab — 2026-10-26

An **Experiment** belongs to one project, independently of its selected flow. Its short plan records a claim, method and success criteria. The optional plan inputs are responsible person and action/budget limits. Earlier plans can retain scope, metric/unit, baseline, milestone label and related question metadata when revised. A milestone is currently a label, not a task container or scheduler. Creative experiments need no commercial criteria.

**Plan versions** are retained. Starting a **Run** freezes the selected plan and related question's answer revision/content. Repeating creates another run. Execution is running, completed or cancelled; completion never means that the claim is supported. Human effort in minutes and actual cost/currency are optional; missing means unknown, including when the actual value is zero. Deviations remain attached to that execution. Completed/cancelled execution records cannot be rewritten through the service.

**Evidence** is append-only retained text with source attribution, kind (AI analysis, external evidence, measurement or observation), optional measured value/unit, actor and timestamp. Sources can name URLs or existing artifacts, but the referenced file/page is not fetched, versioned or guaranteed available. Include the observation, excerpt or data in the retained content. Corrections are additional records. Structured numeric comparisons and generic binary evidence uploads are deferred.

A **Review** belongs to a completed run and preserves its plan, execution and evidence snapshot. Claim assessment (supported, contradicted, inconclusive) and next action (continue, revise, stop) are separate. A rationale records scope and uncertainty. AI analysis alone cannot yield supported/contradicted empirical claims. Changed question input or a newer plan flags context changes and requires reconciliation. Subsequent evidence does not rewrite earlier reviews; the UI identifies newer material. New reviews preserve prior ones. No business-wide validation badge or inferred viability score exists.

**Agent contributions** are manually submitted proposals attached to a run, retaining original content, claimed agent attribution, sources and submitting member. A human accepts, edits or rejects with a review note, including changed-context reconciliation. Accepted content becomes attributed AI analysis; it does not change questionnaire answers or record a claim assessment. This is manual provenance, not authenticated proof of agent identity.

Project task hierarchy/status/Lock-In, artifacts/readiness, stage reviews, discussions and lineage remain independent. Each Lab card represents one experiment. New experiments start in To Do. Existing cards retain their stage and history. Completing a checklist item only updates that item. Reviews and their results belong to the originating Exploration. Confirmed experiment deletion removes that card and its dependent records.

### Universal experiment cycle — 2026-10-26

Every project is a place to develop and test ideas, regardless of its selected flow. The common learning cycle is **Idea → Test plan → Run → Evidence → Review → Next decision**, repeated as needed. Flow-specific questions frame the uncertainty; they do not establish truth. Completion of an answer, task, artifact, stage, or run never implies that the idea is validated.

A project description or selected question answer can be copied into an editable, unsaved experiment claim. The user must supply a method and criterion before saving; no method, threshold, baseline or result is invented. A question-derived experiment retains its question link, and runs snapshot that question as before. Unselected-flow projects can also start an experiment. This cycle is shared navigation, not an inferred progress meter or a new lifecycle enum.

Inputs retain their meaning: ideas and answers are candidate claims/context; tasks describe work; artifacts and observations can supply evidence when explicitly attributed to a run. Discussion and agent interpretation do not become empirical evidence merely by being saved. Results remain bounded to the retained plan, run and evidence snapshot. Assessment and the next action remain separate. Creative projects test user-chosen experiences or intentions without requiring market validation.

### Shirts and collections

A Shirt E-shop project represents one store. A shirt design specializes an image artifact and belongs to one named collection within that store. Placing artwork creates a layer that references a private source image. Chest, back and both sleeves have independent layer stacks, and left and right follow the wearer. Drops on the garment select a print area using the visible shirt surface. New brush strokes use print-area coordinates and can cross an image edge onto bare fabric. Each gesture is one undo step. Ink and images are composited in print order, so erasing clears earlier print and reveals the garment. A later image can cover that area again. A paint-only panel can be saved, marked ready and exported. Earlier placement-local edits still move with their source image. The flat editor, 3D sample and transparent print panels render the same saved strokes and placement coordinates. Saving from the 3D editor also records a small gallery photograph of the current angle. A print pack includes original source files, a manifest, production notes and the physical size of each panel. The garment preview represents a sample crew neck. The printer confirms fit and colour on the actual blank.

Project cards group by the selected flow, with a separate group for projects awaiting selection. Milestones show explicitly completed boards out of all created boards. Open tasks include all unfinished project tasks and subtasks. Each experiment counts once. A running run on its current plan takes precedence, followed by the latest run on that plan. A completed run is counted as completed. Planned and cancelled experiments contribute to the total. Shirt shops also count designs and distinct collection names within the project, ignoring letter case.

### Business prospects

A prospect is a business in Nakama's standalone, private sales backlog. Its single assignee identifies who is responsible now. Its stage describes the sales process, independently of dated outreach and outcomes. New businesses start Assess fit. The stages are Assess fit, Ready to call, Attempted contact, In conversation, Proposal sent, Negotiating, Won and Lost. Existing In progress records keep their legacy stage until a collaborator explicitly moves them. Adding or removing a card, recording an interaction and handing off a business do not change its sales stage. The sales summary shows the latest logged call note or outcome and the next open to-do, when present. Assignment changes and outreach events belong to the business and retain their author and time. See [prospect access](collaboration.md#business-prospects).

The catalogue owner can save a private, revision-checked fit assessment and advance a business from Assess fit only by explicitly selecting Ready to call and confirming the move. Research and Park record a decision without changing the stage. Four independent ratings describe evidence, impact, fit and likelihood to pay; the average appears only when all four are present and never moves a card. A private call debrief distinguishes connected calls that went well or poorly from no answer and voicemail. Drafts are editable; recorded debriefs are dated history and do not replace existing outreach events. Next actions may have draft dates, but their dates are required before the call is recorded.

A source package records what the previous catalogue contained at import. Nakama identifies the same business by catalogue and stable source ID. Research added in Nakama, contact corrections, assignment and outreach have their own durable records. The import receipt describes the input and image coverage at the time of publication.

### Activity attribution and flow outputs

Comments and recorded activity retain the display name captured at the time. Historical answers and stage reviews use the current member display name while it is available. After a member leaves, those entries display “Former member.” The activity feed never substitutes a private contact address.

Capture fields, project state choices and revisit destinations belong to the flow template. The investigation deliverable and platform production deliverable are outcome nodes. Their stored node IDs, choices and revision histories remain valid. Question-progress counts include question nodes.

## Personal finance reports

A **publication** is an atomic delivery of one or more period summaries for the configured financial owner. Its **receipt** identifies exactly which report revisions were accepted. A **report** covers one calendar period in America/Montevideo. Start is inclusive. End and data cutoff are exclusive. A closed period has reached its end and can still receive corrections. Source freshness describes collection evidence at publication time. It makes no claim about complete bank coverage.

A **revision** preserves the original category definitions and classification version. A **category** has a stable local ID, its exact original key, a display name and a lifecycle state. Unknown status and absent parent information remain explicit. A **budget membership** assigns direct spending once to a budget group, independently of the category hierarchy. Direct category totals sum to recorded purchases within a single currency. Budget utilization uses its own window and never adds to purchases. Missing limits and explicit zero limits have distinct meanings.

A **covered day** is a closed Montevideo day with a reconciled direct total for a given currency. A reported zero counts as coverage. A **gap** means coverage is unknown for that currency, including when the publisher withdraws a day. A **backfill** publishes the available history in resumable batches. Each change replaces a whole day's aggregate, including all its covered currencies.

A **chart interval** groups the latest daily revisions within the selected inclusive date range. The chart never adds other published reports or budgets to those days. A **reference conversion** estimates USD by dividing each day's UYU amount by a dated UYU-per-USD quote before combining days. It does not represent a card settlement rate.
