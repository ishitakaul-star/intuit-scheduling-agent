# Intuit A4A Interview Scheduling Agent

A Claude Code plugin that replaces manual interview coordination with AI-driven orchestration for Intuit's Assess4Awesome (A4A) interview process.

## Problem

Intuit Talent Acquisition employs ~70 recruiting coordinators because the scheduling process has no nervous system. A single interview cycle involves 4 actors (HM, EABPs, recruiter, coordinator) with no clear ownership. The Avature ATS requires 110+ clicks for initial scheduling, 18 clicks per assessor swap, and 10-25 minutes of manual PDF generation per request. The assessor decline rate is 73.76%, meaning most interviews require at least one reschedule.

## What This Plugin Does

Handles the full A4A scheduling lifecycle from within Claude Code:

1. **Panel Confirmation** — Slacks the hiring manager to confirm a 4-person panel covering all craft dimensions
2. **Calendar Resolution** — Finds 4-hour contiguous blocks across all panelists; drafts flex/swap/decline messages when conflicts arise
3. **Booking** — Creates calendar events with full A4A day schedule, panelist assignments, and video links
4. **Rescheduling** — Cancels, notifies, handles panel swaps, and rebooks
5. **Candidate Scheduling** — White-glove (single confirmed time) or self-service (HTML form with 2-3 options)

## Installation

### 1. Clone the repo

```bash
git clone https://github.intuit.com/ikaul/intuit-scheduling-agent.git
```

### 2. Add the plugin to Claude Code

In your Claude Code settings (`.claude/settings.json` or via the IDE extension), add the plugin path:

```json
{
  "plugins": [
    "/path/to/intuit-scheduling-agent"
  ]
}
```

### 3. Required MCP Integrations

You need these MCP servers connected in your Claude Code environment:

| MCP Server | Used For | Required Scopes |
|------------|----------|-----------------|
| **Slack** (Slack by Salesforce) | User lookup, DMs, drafts, threads, canvases | `search_users`, `send_message`, `send_message_draft`, `read_thread`, `read_channel`, `create_canvas`, `update_canvas` |
| **Google Calendar** | Availability, booking, rescheduling | `find_meeting_times`, `create_event`, `delete_event`, `list_events`, `update_event` |
| **Google Drive** (optional) | A4A process docs and rubrics | `search`, `read_document` |

## Usage

### Schedule an interview

Invoke the command in Claude Code:

```
/schedule-interview
```

Or just say: *"Schedule an A4A interview for [candidate] with [hiring manager]"*

### Reschedule an interview

```
/schedule-interview reschedule
```

Or say: *"Reschedule the interview for [candidate]"*

The agent will walk you through gathering details, contacting the HM via Slack, assembling the panel, resolving calendar conflicts, and booking — all within your Claude Code session.

## A4A Interview Day Format

A single-day event (~3.5 hours):
- Portfolio Showcase & Craft Demo (1 hour)
- 15-minute break
- 4 x 30-minute interview sessions (5-min breaks between)

Each panelist assesses one of four craft skill pillars through an Intuit operating value lens.

## Plugin Structure

```
intuit-scheduling-agent/
├── .claude-plugin/
│   └── plugin.json                      # Plugin manifest
├── commands/
│   └── schedule-interview.md            # /schedule-interview command
├── skills/
│   └── interview-scheduler/
│       ├── SKILL.md                     # Auto-triggered skill definition
│       ├── assets/
│       │   └── scheduling_form.html     # Self-service candidate form
│       └── references/
│           ├── capabilities.md          # Detailed capability instructions
│           ├── craft_skills_summary.md  # FY26 Craft Skills Rubric
│           ├── operating_values.md      # Intuit's five operating values
│           └── slack-templates.md       # Slack message templates
├── .gitignore
└── README.md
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
| Cross-tagged DMs + Canvas | Group coordination without needing group DM creation |

## Sharing with Your Team

To share this plugin with other recruiters or TA team members:

1. They clone the repo: `git clone https://github.intuit.com/ikaul/intuit-scheduling-agent.git`
2. They add the plugin path to their Claude Code settings
3. They need Slack and Google Calendar MCP servers connected
4. They run `/schedule-interview` — that's it

No servers to run, no tokens to configure, no dependencies to install. The plugin is just markdown files that teach Claude Code how to orchestrate A4A scheduling.

## Authors

- **Ishita Kaul** — Group Manager, Product Management
- **Tammy Mao-McDonald** — Principal Product Manager, People Systems
