# AI Workflow

This document explains how AI tools supported the planning, implementation, debugging, testing, and documentation of Ajaia Docs. AI was used to accelerate development and improve coverage, while implementation decisions and final verification remained subject to human review.

## 1. AI Tools Used

| Tool | How it was used |
|---|---|
| Cursor AI | Primary development environment. Used for codebase analysis, implementation, refactoring, debugging, and running the application. |
| Cursor Browser Tools | Used to inspect and interact with the running application, including the dashboard, editor, import dialog, sharing flows, and account menu. |
| ChatGPT | Used for prompt generation, technical problem-solving, reviewing implementation approaches, generating test scenarios, and verifying technical documentation. |
| Google Gemini | Used as an additional AI assistant for prompt generation, reviewing technical approaches, generating test cases, and cross-checking documentation and implementation details. |
| Vitest | Used to execute the project's automated unit tests. |

ChatGPT and Google Gemini were used as supporting assistants rather than replacements for implementation or testing. Cursor was the primary environment for applying code changes.

## 2. Planning and Product Decisions

The project started from `docs/ajaia-techdoc.md`, which outlined the intended architecture and technical direction, including:

- Next.js application architecture.
- Supabase authentication and persistence.
- Row Level Security for document access.
- Rich-text document editing.
- File import and document management.
- Document sharing.
- A later collaboration upgrade using Yjs and Hocuspocus.

AI assistants helped break the requirements into smaller implementation tasks, identify dependencies, generate implementation prompts, and evaluate possible approaches.

The implementation was divided into focused tasks instead of asking AI to generate the entire application in one step.

Human review remained responsible for product scope and prioritization.

Examples of deliberate product decisions:

- Version history and the comment control were removed from the visible editor to keep the initial experience focused.
- Trash uses soft deletion through `deleted_at` rather than permanently deleting documents.
- The service-role key remains restricted to the collaboration process.
- Features that were not fully implemented were kept out of claims about completed functionality.

## 3. Implementation

Cursor AI accelerated repetitive and structured development work, including:

- Server Action implementation.
- Dashboard and editor UI development.
- Database migration SQL.
- Document management workflows.
- File import functionality.
- Sharing functionality.
- Collaboration hooks and WebSocket integration.
- Error handling and UI refinements.

ChatGPT and Gemini were useful during implementation preparation, particularly for:

- Turning feature requirements into clear coding prompts.
- Breaking complex changes into smaller tasks.
- Identifying potential edge cases.
- Reviewing implementation approaches.
- Generating test scenarios before manual verification.

AI-generated code was not accepted without inspection. Several areas required additional debugging and refinement.

### Examples of AI-generated implementation that required correction

**1. Imported content being overwritten**

The editor initially created an empty Y.Doc and bound TipTap immediately. This caused the empty document to overwrite imported content.

The implementation was adjusted to wait for synchronization and seed the Yjs fragment from `document.content` only when the fragment was empty.

**2. Collaboration provider lifecycle**

The provider was initially created using `useMemo` and could be destroyed while the socket was still connecting.

It was changed to create the provider inside an effect and clean it up only for that effect run.

**3. Shared document filtering**

The "Shared with me" query initially included documents shared by the current owner because Row Level Security allowed the owner to read those sharing records.

The query was corrected to filter using `shared_with_user_id`.

**4. Account menu rendering**

The account menu initially rendered a label outside its expected menu group, causing a runtime error when opening the menu.

The component structure was corrected, and the relevant control was explicitly configured as `type="button"`.

These examples demonstrate why generated code was reviewed against actual application behavior instead of being accepted based only on successful compilation.

## 4. Debugging and Problem Solving

AI assistants helped identify possible causes of errors and suggest targeted fixes. Cursor was then used to inspect and modify the relevant files.

Some important issues addressed included:

- A share page failing during prerender because of `Date.now()` usage under Cache Components.
- The editor showing "Saving…" continuously because initial synchronization was incorrectly treated as a local edit.
- Imported document content being overwritten during initial Yjs synchronization.
- A document appearing in the wrong sharing list because of incorrect query filtering.
- Trash operations failing when the `deleted_at` database migration had not been applied.
- Account menu rendering issues that were only visible when interacting with the menu.

Rather than rewriting large parts of the application, fixes were targeted at the affected components, queries, actions, or lifecycle logic.

## 5. Testing and Verification

Testing was performed using a combination of automated tests and manual verification.

### Automated testing

Vitest is used for automated unit tests.

The test coverage includes:

- Document permissions.
- File upload validation.
- Text and Markdown conversion.
- Content validation.
- Sharing-link decisions.
- In-process collaboration synchronization.

Automated tests were used to validate isolated application logic. They were not treated as proof that every end-to-end workflow was working.

### Manual testing

Manual testing and verification were performed against the running application.

The main scenarios checked included:

- User sign-in and dashboard access.
- Creating a new document.
- Editing document content.
- Rich-text formatting.
- Saving changes and confirming the saved status.
- Reopening documents and checking persistence.
- Importing a small text file.
- Generating and opening public sharing links.
- Sharing a document directly with another user.
- Signing in as the recipient and checking the "Shared with me" list.
- Verifying that shared documents were not incorrectly displayed as owned documents.
- Opening and interacting with the account menu.
- Checking the editor's saving, saved, connecting, and offline status indicators.

### Test-case generation and review

ChatGPT and Google Gemini were also used to generate additional test scenarios based on the assignment requirements and application workflows.

These scenarios helped identify cases worth checking manually, including:

- Invalid or unsupported file uploads.
- Empty document content.
- Document access by unauthorized users.
- Sharing permissions.
- Missing database migrations.
- Document persistence after refresh.
- Initial collaboration synchronization.
- Network disconnection and reconnection behavior.

Generated test cases were treated as suggestions. Actual verification was performed manually or through the existing automated tests.

## 6. Human Review and Engineering Judgment

AI tools supported implementation, but the final engineering decisions were reviewed manually.

Important decisions included:

- Choosing which assignment requirements to prioritize within the available time.
- Reviewing generated code before accepting changes.
- Checking database migrations and permission logic.
- Verifying that document ownership and sharing behavior matched the intended product workflow.
- Checking the UI in the browser rather than relying exclusively on code inspection.
- Identifying incomplete features and documenting their limitations.
- Avoiding unsupported claims about production readiness or completed functionality.

Security-sensitive decisions also received explicit attention:

- Public sharing links are intentionally accessible without a signed-in session.
- Dashboard and private document access are not intended to be public.
- Raw sharing tokens are not stored.
- The Supabase service-role key is restricted to the collaboration process and is not intended for the Next.js hosting environment.
- Access restrictions are enforced through the application's permission logic and database policies.

## 7. UX and Reliability Verification

The application was reviewed manually in the browser to improve usability and catch runtime issues.

Some refinements included:

- Keeping the editor toolbar in the sticky header.
- Preventing toolbar interactions from unnecessarily clearing text selection.
- Keeping the sharing control accessible on the right side.
- Improving the visual organization of the dashboard and editor.
- Distinguishing connecting, saving, saved, and offline states.
- Improving the document import experience.
- Checking account menu interactions and dashboard navigation.

No formal usability study or comprehensive automated browser-testing matrix was conducted.

The following areas remain outside the recorded verification scope:

- Formal usability testing with external users.
- Comprehensive mobile device testing.
- Load testing of the collaboration server.
- Large-scale concurrent editing tests.
- Production infrastructure reliability under sustained traffic.

The Render deployment may also experience cold starts when using a sleeping instance.

## 8. Documentation Verification

ChatGPT and Google Gemini were used to assist with generating and reviewing technical documentation.

The documentation review focused on:

- Checking whether described features matched the implementation.
- Improving setup and configuration instructions.
- Reviewing architecture explanations.
- Identifying missing assignment deliverables.
- Checking consistency between the README, architecture notes, and submission documentation.
- Avoiding claims about functionality that had not been verified.

Repository configuration and source code remained the reference for technical details. AI-generated documentation was reviewed rather than accepted without verification.

## 9. Limitations of AI-Assisted Development

AI assistance significantly reduced the time needed for repetitive implementation, prompt preparation, documentation, and test-case generation.

However, several issues showed why human verification was necessary:

- Generated code could be technically valid but incorrect in the actual runtime.
- UI components could follow an expected component pattern but still fail when opened.
- Collaboration synchronization issues were difficult to identify through isolated code inspection.
- Database permissions and query filtering required checking against actual user workflows.
- Successful unit tests did not guarantee that the complete application worked correctly.

The overall approach was to use AI for acceleration, suggestions, and broader test coverage while retaining responsibility for implementation decisions and final verification.

## 10. Final Assessment

AI tools were used throughout the development lifecycle:

1. **Planning:** Understanding requirements and breaking them into implementation tasks.
2. **Prompt generation:** Preparing focused prompts for code changes and debugging.
3. **Implementation:** Accelerating frontend, backend, and database development through Cursor.
4. **Problem solving:** Investigating runtime issues and evaluating possible fixes.
5. **Testing:** Generating test scenarios and supporting automated test development.
6. **Verification:** Reviewing implementation behavior, documentation, and edge cases.
7. **Delivery:** Preparing the repository and assignment documentation.

The final implementation was reviewed through source-code inspection, automated tests, and manual application testing.

AI-generated output was treated as a starting point, not as a guarantee of correctness. The responsibility for the final product, its behavior, and its documented limitations remained with the developer.