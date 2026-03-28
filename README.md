# Intuit A4A Interview Scheduling Agent

An agentic recruiting workflow that replaces manual interview coordination with AI-driven orchestration for Intuit's Assess4Awesome (A4A) interview process.

## Problem

Intuit Talent Acquisition employs ~70 recruiting coordinators because the scheduling process has no nervous system. A single interview cycle involves 4 actors (HM, EABPs, recruiter, coordinator) with no clear ownership. The Avature ATS requires 110+ clicks for initial scheduling, 18 clicks per assessor swap, and 10-25 minutes of manual PDF generation per request. The assessor decline rate is 73.76%, meaning most interviews require at least one reschedule.

## Solution

This agent handles the full A4A scheduling lifecycle conversationally:

1. **Panel Confirmation** — Slacks the hiring manager to confirm a 4-person panel covering all craft dimensions
2. **Calendar Resolution** — Finds 4-hour contiguous blocks across all panelists; when none exist, drafts flex/swap/decline messages to resolve conflicts
3. **Booking** — Creates calendar events with full A4A day schedule, panelist assignments, and video links
4. **Rescheduling** — Cancels, notifies, handles panel swaps, and rebooks
5. **Candidate Scheduling** — White-glove (single confirmed time) or self-service (HTML form)

## A4A Interview Day Format

A single-day event (~3.5 hours):
- Portfolio Showcase & Craft Demo (1 hour)
- 15-minute break
- 4 x 30-minute interview sessions (5-min breaks between)

Each panelist assesses one craft skill pillar through an operating value lens.

## How to Use

### Claude Chat / Cowork (Primary)

Install as a Claude Code plugin, then invoke:

```
/schedule-interview
```

Or just say "schedule an A4A interview" in any Claude conversation where the plugin is active.

### Slack Bot (Future)

The `src/` directory contains a Node.js scaffold for a standalone Slack bot deployment. See `src/config.ts` for environment variables.

## Plugin Installation

Add this directory to your Claude Code plugins:

```json
{
  "plugins": [
    "/path/to/intuit-scheduling-agent"
  ]
}
```

## Required MCP Integrations

- **Slack** (Slack by Salesforce MCP) — Send messages, search users, read threads, create drafts
- **Google Calendar** (Google Calendar MCP) — Find meeting times, create/delete/update events
- **Google Drive** (optional) — Search for A4A process docs and rubrics

## File Structure

```
intuit-scheduling-agent/
├── .claude-plugin/
│   └── plugin.json                    # Plugin manifest
├── commands/
│   └── schedule-interview.md          # /schedule-interview command (full orchestration logic)
├── skills/
│   └── interview-scheduler/
│       ├── SKILL.md                   # Auto-triggered skill definition
│       ├── assets/
│       │   └── scheduling_form.html   # Self-service candidate scheduling form
│       └── references/
│           ├── capabilities.md        # Detailed capability instructions
│           ├── craft_skills_summary.md # FY26 Engineering Craft Skills Rubric
│           ├── operating_values.md    # Intuit's five operating values
│           └── slack-templates.md     # All Slack message templates
├── src/                               # Slack bot scaffold (future deployment)
│   ├── index.ts
│   ├── config.ts
│   └── utils/
├── package.json
└── README.md
```

## Scheduling Flow

```
Recruiter invokes /schedule-interview
        │
        ▼
Agent asks: candidate name, role, HM name
        │
        ▼
Agent looks up HM on Slack → DMs for panel
        │
        ▼
HM replies with panelist names
        │
        ▼
Agent validates panel (craft coverage, level, diversity)
        │
        ▼
Agent searches for 4-hour A4A blocks (gcal_find_meeting_times)
        │
        ├── FOUND → Present 2-3 options to recruiter
        │
        └── NOT FOUND → Calendar Availability Resolution
                │
                ▼
        Draft flex/swap/decline messages to conflicting panelists
                │
                ▼
        Panelist responds → resolve → confirm slot
        │
        ▼
Recruiter approves → Agent books via gcal_create_event
        │
        ▼
Agent drafts Slack confirmations to all panelists
```

## Rescheduling Flow

```
Recruiter says "reschedule [candidate]"
        │
        ▼
Agent finds + cancels existing event (gcal_delete_event)
        │
        ▼
Agent drafts reschedule notifications to panelists
        │
        ▼
If assessor declined → get replacement → validate dimensions
        │
        ▼
Re-run availability resolution → book → confirm
```

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| 4-hour contiguous blocks only | A4A is always a single day event |
| Draft-first Slack messages | Recruiter reviews before sending to panelists |
| Three-path conflict resolution | Flex/swap/decline mirrors real coordinator workflow |
| White-glove as default | Candidate is the customer; burden stays on Intuit |
| Director+ EABP routing | Current practice: EABPs hold executive availability |
| Equity-aware panel validation | Diversity across gender, ethnicity, team, tenure |

## Built With

- Claude Code (orchestration engine)
- Slack by Salesforce MCP (messaging)
- Google Calendar MCP (scheduling)
- Google Drive MCP (process docs)

## Authors

- **Ishita Kaul** — Group Manager, Product Management
- **Tammy Mao-McDonald** — Principal Product Manager, People Systems
