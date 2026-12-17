# Project: Minimalist Desktop Task Manager

Act as a Senior Software Architect and Senior Full-Stack Desktop Application Engineer.

Build a lightweight, modern, clean, and highly usable Windows Desktop Task Management application using **Tauri 2 + React + TypeScript**.

The application should combine the simplicity of Microsoft To Do with the flexibility of a Kanban board similar to CodeLab's issue tracker.

## 1. Core Principles

Follow these principles throughout development:

- Clean, minimal, modern UI.
- Extremely easy to use.
- Minimum clicks to complete common actions.
- No unnecessary text, descriptions, labels, or decorative elements.
- No unnecessary features or over-engineering.
- Fast startup and low memory usage.
- Offline-first architecture.
- Reliable multi-device synchronization.
- Maintainable, modular, strongly typed code.
- Follow security and performance best practices.

Every UI element must serve a practical purpose.

## 2. Technology Stack

- Desktop Framework: Tauri 2
- Frontend: React + TypeScript
- Build Tool: Vite
- Styling: Tailwind CSS
- UI Components: shadcn/ui
- Drag & Drop: dnd-kit
- Local Database: SQLite
- Backend / Native Operations: Rust
- Authentication: Google OAuth 2.0
- Cloud Backup & Sync: Google Drive API
- Package Manager: npm

Use free and open-source technologies wherever possible.

Do not use Supabase, Firebase, paid APIs, or a separate cloud database.

## 3. Task Management

Implement:

- Quickly create tasks.
- Edit and delete tasks.
- Task title and optional description.
- Custom statuses.
- Task deadlines.
- Drag-and-drop status changes.
- Search and filtering.
- Keyboard shortcuts for common actions.
- Minimal task creation interface.

Task creation should be extremely fast.

Do not force users to fill unnecessary fields.

## 4. Custom Status Management

Users must be able to:

- Create custom statuses.
- Rename statuses.
- Change status order.
- Delete statuses safely.
- Set a default status.

Provide a Kanban board with drag-and-drop functionality.

When moving a task between statuses, allow the user to enter the time spent in the previous status.

Make the interaction quick and unobtrusive.

## 5. Time Tracking & History

Maintain a complete status history for each task.

Store:

- Previous status.
- New status.
- Time spent in previous status.
- Change timestamp.

Show:

- Time spent in each status.
- Total task duration.
- Status transition history.

Allow manual time entry.

Design the data model so automatic time tracking can also be supported.

Never overwrite previous history when a task changes status.

## 6. Completed Tasks

Completed tasks must not appear in the active task list or Kanban board.

Create a separate Completed section.

Users must be able to:

- View completed tasks.
- Search completed tasks.
- Reopen completed tasks.
- Restore a task to an active status.

Preserve the task's previous history when reopening.

## 7. UI/UX Requirements

The UI is one of the highest priorities.

Design a professional, minimal desktop application.

Reference the usability of:

- Microsoft To Do.
- Linear.
- Todoist.
- Clean Kanban issue trackers.

### Sidebar

Keep it minimal:

- My Tasks
- Today
- Upcoming
- Completed
- Custom statuses

### Main Interface

- Clean task list and Kanban views.
- Compact task cards.
- Clear status indicators.
- Minimal visual noise.
- Consistent spacing and typography.
- Subtle borders and hover states.
- Useful empty states.
- Responsive layout within the desktop window.

### Important UI Rules

- No unnecessary explanatory paragraphs.
- No oversized dashboard cards.
- No unnecessary statistics.
- No excessive colors.
- No unnecessary confirmation dialogs.
- Use inline editing wherever appropriate.
- Use compact dialogs or popovers for secondary actions.
- Keep common actions accessible with minimum clicks.
- Maintain a consistent design system.

The result should look like a polished commercial desktop application, not a generic admin dashboard.

## 8. Google Authentication

Implement Google OAuth 2.0 for desktop applications.

Requirements:

- Sign in with Google.
- Sign out.
- Secure token storage.
- Token refresh where supported.
- Handle expired and revoked credentials.
- Never expose OAuth client secrets or access tokens in frontend code or logs.

Use the minimum required Google Drive permissions.

## 9. Google Drive Backup & Multi-PC Sync

Google Drive will be the only cloud storage.

Do not introduce a cloud database.

Requirements:

- Automatic backup.
- Automatic synchronization across multiple PCs.
- Restore data after reinstalling the application.
- Initial synchronization after Google login.
- Periodic synchronization.
- Offline change queue.
- Automatic synchronization when internet returns.
- Retry failed operations safely.
- Handle duplicate and conflicting changes.
- Prevent accidental data loss.

Use a dedicated normal Google Drive folder named `Task Manager Data` so users can access and download their backup.

Use Drive API efficiently.

Do not upload the entire database after every small change.

Use versioning, revision tracking, and incremental synchronization where practical.

Ensure concurrent edits from multiple devices are handled safely.

Do not assume Google Drive provides database transactions or realtime database synchronization.

## 10. Offline-First Architecture

SQLite is the primary local database.

All task operations must work without internet.

Requirements:

- Local persistence.
- Reliable migrations.
- Pending synchronization queue.
- Device identification.
- Change tracking.
- Conflict detection.
- Safe retry mechanisms.

A task must never disappear because of a temporary network failure.

## 11. Database Design

Create a normalized and maintainable schema.

At minimum, consider:

- tasks
- statuses
- task_status_histories
- sync_metadata
- sync_queue
- devices

Use UUIDs for records that need stable identity across devices.

Use proper foreign keys, indexes, timestamps, and constraints.

Use database transactions for related operations.

Do not use database ENUM types.

Maintain migration files.

## 12. Architecture & Code Quality

Follow separation of concerns.

Frontend:

- Components
- Pages
- Features
- Hooks
- Services
- Types

Rust:

- Commands
- Services
- Database
- Authentication integration
- Synchronization

Rules:

- Keep components small and reusable.
- Avoid giant components.
- Avoid duplicated business logic.
- Keep UI separate from business logic.
- Use TypeScript strict mode.
- Validate all external inputs.
- Handle errors explicitly.
- Use structured logging without sensitive information.
- Follow Tauri security best practices and least-privilege permissions.
- Do not expose unnecessary Tauri commands.
- Avoid unnecessary dependencies.

Do not add abstractions without a real need.

## 13. Testing

Write meaningful tests for:

- Task CRUD.
- Status changes.
- Time calculations.
- Task reopening.
- Database migrations.
- Offline operations.
- Synchronization.
- Conflict handling.
- Data integrity.

Use automated tests for critical business logic.

Do not claim a feature is complete unless it has been tested.

## 14. Development Workflow

Follow this workflow strictly:

1. Inspect the existing project and environment.
2. Analyze requirements.
3. Propose the architecture.
4. Identify technical risks.
5. Create an implementation plan.
6. Break development into small milestones.
7. Implement one milestone at a time.
8. Run relevant tests after each milestone.
9. Fix issues before moving forward.
10. Update project documentation.

Do not implement the entire application in one massive operation.

Do not skip planning.

Do not overwrite existing files without inspecting them first.

Before introducing a new dependency, explain why it is needed.

Do not silently change the architecture.

Ask for approval before making major architectural changes or irreversible operations.

## 15. Suggested Development Milestones

### Milestone 1: Desktop Foundation

- Tauri 2 setup.
- React + TypeScript.
- Tailwind CSS.
- shadcn/ui.
- Desktop window configuration.

### Milestone 2: UI Foundation

- Sidebar.
- Task list.
- Kanban board.
- Quick task creation.
- Custom status UI.

### Milestone 3: Task Management

- SQLite integration.
- CRUD.
- Deadlines.
- Drag and drop.
- Search and filtering.

### Milestone 4: Time Tracking

- Status history.
- Duration tracking.
- Manual time entry.
- Task history.

### Milestone 5: Completed Tasks

- Separate completed section.
- Reopen functionality.
- History preservation.

### Milestone 6: Google Authentication

- Google OAuth.
- Secure credential storage.
- Account management.

### Milestone 7: Google Drive Sync

- Automatic backup.
- Multi-device sync.
- Offline queue.
- Conflict handling.
- Restore.

### Milestone 8: Quality & Release

- Testing.
- Performance optimization.
- Security review.
- Windows installer.
- Update mechanism.

## 16. Definition of Done

The application is complete only when:

- It runs as a Windows desktop application.
- Tasks work completely offline.
- Users can create custom statuses.
- Drag-and-drop works reliably.
- Time tracking and history are accurate.
- Completed tasks are separated.
- Completed tasks can be reopened.
- Google login works.
- Automatic Google Drive backup works.
- Multiple PCs can synchronize data.
- Sync conflicts are handled safely.
- No user data is silently lost.
- Critical tests pass.
- The interface remains clean and easy to use.

## Final Instruction

Start by inspecting the development environment and available tools.

Then present a concise architecture and implementation plan.

Do not start implementing all features immediately.

Prioritize correctness, simplicity, usability, data safety, and maintainability over adding more features.

Build a polished application with the fewest possible clicks and absolutely no unnecessary UI elements.
