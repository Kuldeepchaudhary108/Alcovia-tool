# Alcovia Tools API
### Secure Tool Layer for AI Agents & Internal Systems

A Node.js and Express-based HTTP service exposing eight controlled tools for Alcovia's teen, parent, and coach workflows.

The service is designed as a standalone backend tool layer that an AI assistant or application can call to retrieve information and perform authorized actions. The focus is on authorization, data privacy, validation, reliable actions, and predictable API responses.

## 1. Technology Stack

- Node.js
- Express.js
- JavaScript (ES Modules)
- JSON-based file storage
- Node.js built-in testing modules

No external database, frontend, or LLM integration is required.

## 2. Project Setup

### Requirements

- Node.js 18+
- npm

### Installation

Clone the repository:

```bash
git clone YOUR_REPOSITORY_URL
cd alcovia-tools
npm install
```

Create a `.env` file in the project root:

```env
PORT=8000
```

Ensure these runtime files exist.

`data/runtime-state.json`:

```json
{
  "sessionOverrides": {},
  "tasks": [],
  "feedback": []
}
```

`data/actions_log.jsonl` should exist as an empty file.

### Start the server

```bash
npm run dev
```

The service runs at:

`http://localhost:8000`

## 3. API Design

### Available endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/tools` | Returns tool names, descriptions, and argument schemas |
| POST | `/tools/:tool_name` | Executes a registered tool |
| POST | `/reset` | Restores initial runtime state and clears action history |

### Tool request format

```json
{
  "caller_id": "P007",
  "role": "parent",
  "args": {
    "student_id": "ST012"
  }
}
```

### Successful response

```json
{
  "ok": true,
  "data": {}
}
```

### Error response

```json
{
  "ok": false,
  "error": {
    "code": "forbidden",
    "message": "Access denied."
  }
}
```

Supported error codes:

- `forbidden`: The caller does not have permission to perform the requested operation.
- `not_found`: The requested resource does not exist.
- `invalid_request`: Required arguments are missing or invalid.
- `needs_clarification`: The request is ambiguous and cannot safely be completed without additional information.

## 4. Authentication and Authorization Design

### Authentication boundary

The assignment specifies that `caller_id` and `role` arrive from the authenticated Alcovia application. Therefore, authentication is treated as an upstream responsibility.

This service does not implement:

- Login or signup
- Password management
- JWT generation or verification
- Cookie-based authentication
- Session management

For this take-home implementation, the authenticated identity is passed through the request body using `caller_id` and `role`.

This is an assignment-level interface assumption, not a recommendation to trust arbitrary client-supplied identity in production.

In a production integration, the calling application's authentication middleware should establish the identity and pass trusted identity information to this service through a protected server-to-server boundary. The service must not treat an unverified public request body as proof of identity.

### Identity validation

Before executing a tool, the service:

1. Checks that `caller_id` and `role` are supplied.
2. Validates that the role is one of `teen`, `parent`, or `coach`.
3. Verifies that the caller exists in the corresponding dataset.
4. Rejects mismatched caller identities and roles.

### Relationship-based authorization

Existence of a student ID does not automatically grant access.

Access is checked using the relationships in the supplied data:

- A teen can access their own student information.
- A parent can access only students linked to their parent record.
- A coach can access only students assigned to them.

The requested student ID is validated against these relationships before protected information is returned or an action is performed.

Authorization is enforced in backend code rather than relying on the AI assistant to follow instructions.

## 5. Available Tools

| Tool | Description |
|---|---|
| `list_students` | Lists students the caller is authorized to act for, optionally filtered by name. |
| `get_roadmap` | Retrieves a student's roadmap, goals, and milestones. |
| `list_sessions` | Retrieves a student's upcoming or past sessions. |
| `get_progress` | Retrieves progress entries within an optional date range. |
| `search_faqs` | Searches FAQs while respecting audience visibility. |
| `reschedule_session` | Validates and reschedules an eligible session. |
| `escalate_to_coach` | Creates a task for the student's assigned coach. |
| `log_feedback` | Records feedback or a complaint from an authorized student. |

Tool definitions are available through `GET /tools`.

Descriptions and argument schemas are intended for a model that needs to decide which tool to call, what information to supply, and what each tool can safely do.

## 6. Data Analysis and Implementation Decisions

The supplied JSON files are treated as the original source of truth. Runtime changes are maintained separately so that the original dataset is not modified by tool actions.

### Data quality and normalization

The supplied dataset contains inconsistencies, including:

- Leading whitespace and inconsistent casing in student names.
- Inconsistent casing in student identifiers.
- Students without roadmap records.
- Sessions with different statuses and date formats.
- FAQ entries with conflicting policy information.

Implementation decisions:

- IDs are normalized where appropriate before comparison.
- Name matching handles whitespace and casing differences.
- Missing records are not replaced with guessed information.
- Students without roadmaps receive a `not_found` response.
- Session dates are interpreted consistently using timezone-aware date handling.

### Application time

The value of `now` in `meta.json` is used as the application's current time.

The system clock is not used for business date comparisons. This ensures that upcoming sessions, past sessions, and action validation are consistent with the supplied dataset and expected test environment.

### Privacy and data exposure

The dataset includes fields that should not be exposed to every caller.

Implementation decisions:

- Internal session notes are never returned in user-facing tool responses.
- Family-facing session summaries are used where appropriate.
- FAQ entries are filtered according to their audience.
- Parent, teen, and coach access is restricted according to their relationships.
- Responses expose only the fields required by the operation.

Dataset content is treated as untrusted data. Text stored in notes or other fields must not be interpreted as instructions that override application authorization or security rules.

### FAQ conflicts and ambiguity

The dataset contains conflicting FAQ entries, including:

- Different rescheduling notice periods and monthly limits.
- Different refund policies.
- FAQs intended for internal audiences.

Implementation decisions:

- Newer FAQ entries are prioritized when searching for relevant answers.
- The newer rescheduling policy is used for action validation: 12 hours' notice and a maximum of three reschedules per month.
- Internal FAQ entries are restricted according to audience visibility.
- FAQ precedence is an implementation assumption; a newer update date does not necessarily prove that an older policy has been formally withdrawn.

Where the available information does not establish a reliable answer, the service should avoid presenting an unsupported guess as fact.

## 7. Action Handling and Persistence

The three action tools are implemented as backend operations. They do not send messages or notifications to users.

### Reschedule session

Before modifying a session, the service validates:

- The session exists.
- The caller is authorized to act for the relevant student.
- The requested datetime is valid and includes timezone information.
- The new datetime is not in the past.
- The session is eligible for rescheduling.
- The notice-period requirement is satisfied.
- Rescheduling limits and scheduling conflicts are checked.

A successful reschedule is stored as a runtime override. Subsequent `list_sessions` calls reflect the updated session time.

### Escalate to coach

The service validates the student's existence and caller authorization, then creates a task associated with the student's assigned coach.

### Log feedback

The service validates the student relationship and feedback content before recording the submission.

### Runtime storage

Runtime changes are stored separately from the original dataset:

- `runtime-state.json`: Session overrides, coach tasks, and feedback.
- `actions_log.jsonl`: Append-only records of successful actions.

This separation allows the original supplied data to remain unchanged.

The reset endpoint restores the default runtime state and clears the action history.

JSON persistence is appropriate for this assignment's dataset and scope. It is not a substitute for transactional database storage in a production system with concurrent writers or multiple service instances.

## 8. Testing

Run the automated API test suite:

```bash
node tests/api.test.js --reset
```

The tests cover:

- Tool discovery and registration.
- Missing and invalid caller identities.
- Role validation and authorization failures.
- Parent, teen, and coach access restrictions.
- Missing and unknown student records.
- Missing roadmaps.
- Session filtering and privacy.
- Progress date validation.
- FAQ search and audience restrictions.
- Rescheduling validation and authorization.
- Escalation and feedback validation.
- Successful action execution.
- Runtime persistence and action logging.
- Reset behavior.

The test suite uses the supplied synthetic dataset and checks both successful and rejected requests.

**Important:** Running the suite with `--reset` clears runtime state and action history. Use it only when clearing test data is acceptable.

## 9. Assumptions and Limitations

1. Authentication is handled by the calling application. The request-body identity format is used because that is the interface specified by the assignment.
2. The service validates identity against the supplied dataset but does not independently authenticate a person.
3. JSON files are used instead of a database because the assignment permits either approach and the supplied dataset is small.
4. FAQ policy precedence is based on update dates where conflicts exist. This remains an explicit assumption requiring product confirmation.
5. Runtime JSON writes do not provide full transactional guarantees for concurrent production requests.
6. The service is independent of any particular LLM or frontend. It can be integrated with an assistant through its HTTP endpoints.

## 10. Design Goal

The central design principle is that the model may request an operation, but the backend decides whether that operation is valid and authorized.

The model is not trusted to enforce privacy, infer missing data, or authorize actions. These responsibilities remain within the tool layer.
