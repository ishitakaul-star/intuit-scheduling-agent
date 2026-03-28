# Scheduling Agent Capabilities

## Capability 1: Panel Confirmation & Validation

**Inputs:** Hiring manager name, role title, candidate name
**Steps:**
1. Look up HM on Slack, DM them requesting a 4-person panel
2. Parse response: panelist names, craft dimensions, operating value lenses, seniority
3. Validate: all 4 dimensions covered, level-appropriate, diversity considerations
4. Flag gaps to recruiter, suggest swaps if needed

## Capability 2: Calendar Availability Resolution

**Inputs:** Confirmed panel (emails), target date range
**Steps:**
1. Search Google Calendar for **4-hour contiguous blocks** (9am-5pm business hours)
2. If blocks found: present 2-3 options to recruiter
3. If NO blocks found:
   a. Find closest-fit slots (3 of 4 panelists free)
   b. Draft Slack messages to conflicting panelists with flex/swap/decline paths
   c. Include full A4A day schedule in each message
   d. Handle swap negotiations between panelists
   e. Handle decline -> suggest replacement -> re-run availability

## Capability 3: Interview Booking

**Inputs:** Confirmed time slot, panel roster, candidate info
**Steps:**
1. Create Google Calendar event (3.5 hours) with full A4A schedule in description
2. Add all panelists + candidate as attendees
3. Generate Google Meet link
4. Draft Slack confirmations to each panelist with their specific session time and dimension

## Capability 4: Candidate Scheduling (Two Paths)

**White-glove (default):** Present single confirmed time to candidate. Coordination burden on Intuit side.

**Self-service:** Generate HTML scheduling form from `assets/scheduling_form.html` with available dates pre-populated. Candidate selects preferred date. Recruiter shares link.

## Capability 5: Rescheduling

**Inputs:** Candidate name, reason for reschedule
**Steps:**
1. Find existing event via `gcal_list_events`
2. Cancel event via `gcal_delete_event` (auto-sends cancellation notices)
3. Notify panelists via Slack drafts
4. If panelist swap needed: get replacement from HM, validate dimension coverage
5. Re-run Capability 2 (availability resolution) and Capability 3 (booking)

## Capability 6: Nudge & Follow-up

**Trigger:** Panelist hasn't responded to availability request
**Steps:**
1. Alert recruiter which panelists are non-responsive
2. Offer to send follow-up nudge with urgency context
3. After 24 hours with no response, escalate to recruiter for manual intervention
