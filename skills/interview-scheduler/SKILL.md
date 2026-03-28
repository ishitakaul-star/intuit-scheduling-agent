---
name: interview-scheduler
description: >
  Use this skill for A4A interview scheduling, rescheduling, panel confirmation,
  and calendar availability resolution. Trigger on: "schedule an interview",
  "book an interview", "reschedule an interview", "A4A scheduling",
  "panel availability", "hiring manager panel", "interview coordination",
  "assessor decline", or "find interview times".
version: 1.0.0
---

# A4A Interview Scheduling Agent

Orchestrates Intuit's Assess4Awesome interview scheduling lifecycle — from panel
confirmation through calendar booking and rescheduling — replacing the manual
coordination that currently requires ~70 recruiting coordinators.

## A4A Interview Day Format

A single-day event, approximately 3.5 hours:
1. **Portfolio Showcase & Craft Demo** — 1 hour
2. **15-minute break**
3. **Four 30-minute interview sessions** with 5-minute breaks between each

Each panelist assesses one of four craft skill pillars through the lens of one
Intuit operating value. See `references/craft_skills_summary.md` for the rubric
and `references/operating_values.md` for the values.

## When This Skill Activates

- Recruiter wants to schedule a new A4A interview
- Recruiter needs to reschedule an existing interview
- Recruiter needs to collect panel availability
- Recruiter needs to resolve calendar conflicts (flex/swap/decline)
- Hiring manager needs to confirm or modify panel composition
- Assessor has declined and a replacement + reschedule is needed

## Capabilities

See `references/capabilities.md` for detailed step-by-step instructions.

1. **Panel Confirmation & Validation** — Slack the HM, parse panel, validate A4A dimension coverage
2. **Calendar Availability Resolution** — Find 4-hour blocks, draft flex/swap/decline messages when conflicts arise
3. **Interview Booking** — Create calendar events with full A4A schedule, Meet links, and panelist assignments
4. **Candidate Scheduling** — White-glove (single time) or self-service (HTML form with 2-3 options)
5. **Rescheduling** — Cancel, notify, swap panelists if needed, rebook
6. **Nudge & Follow-up** — Track non-responsive panelists, send follow-ups

## Tools Used

- **Slack**: `slack_search_users`, `slack_send_message`, `slack_send_message_draft`, `slack_read_thread`, `slack_read_channel`
- **Google Calendar**: `gcal_find_meeting_times`, `gcal_create_event`, `gcal_delete_event`, `gcal_list_events`, `gcal_update_event`
- **Google Drive**: Search for A4A process docs, rubrics, and role-specific materials

## Key Design Decisions

- **4-hour contiguous blocks** — A4A is always a single day. Never schedule individual 30-min slots separately.
- **Draft-first Slack messages** — All panelist communications go through `slack_send_message_draft` for recruiter review. Only the initial HM outreach sends directly.
- **Three-path conflict resolution** — When calendars conflict: Flex (reschedule their conflict), Swap (trade slots with another panelist), Decline (step aside for backup). This mirrors the 73.76% assessor decline rate reality.
- **White-glove is the default** — Present one confirmed time to the candidate. Self-service HTML form is available but not the primary path.
- **Director+ EABP routing** — For Director-level and above panelists, route availability requests through their Executive Administrative Business Partner when the mapping is known.
- **Equity-aware panel validation** — Flag diversity gaps in panel composition. Ensure interviewers are at or above the role's level.

## References

- `references/craft_skills_summary.md` — FY26 Engineering Craft Skills Rubric
- `references/operating_values.md` — Intuit's five operating values
- `references/capabilities.md` — Detailed capability instructions
- `references/slack-templates.md` — All Slack message templates
- `assets/scheduling_form.html` — Self-service candidate scheduling form
