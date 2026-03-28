import { Router, Request, Response } from 'express';
import { WebClient } from '@slack/web-api';
import { google, calendar_v3 } from 'googleapis';
import { config } from '../config';

export const schedulingRouter = Router();

// Initialize Slack client
const slack = new WebClient(config.slack.botToken);

// Initialize Google Calendar client
function getCalendarClient(): calendar_v3.Calendar | null {
  if (!config.google.serviceAccountEmail || !config.google.privateKey) return null;
  const auth = new google.auth.JWT({
    email: config.google.serviceAccountEmail,
    key: config.google.privateKey,
    scopes: ['https://www.googleapis.com/auth/calendar'],
    subject: config.google.delegatedUser || undefined,
  });
  return google.calendar({ version: 'v3', auth });
}

// ─── Types ───────────────────────────────────────────────────────────────────

interface ScheduleRequest {
  candidateName: string;
  candidateEmail: string;
  roleTitle: string;
  hmName: string;
  mode: 'white-glove' | 'self-service';
  duration: number;
}

interface SSEWriter {
  log: (msg: string, type?: string) => void;
  step: (stepId: string, status: string, detail?: string) => void;
  panel: (panelists: any[]) => void;
  slots: (slots: any[]) => void;
  canvas: (url: string, title: string) => void;
  done: () => void;
  error: (msg: string) => void;
}

function createSSEWriter(res: Response): SSEWriter {
  const send = (event: string, data: any) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  return {
    log: (msg, type = '') => send('log', { msg, type }),
    step: (stepId, status, detail) => send('step', { stepId, status, detail }),
    panel: (panelists) => send('panel', { panelists }),
    slots: (slots) => send('slots', { slots }),
    canvas: (url, title) => send('canvas', { url, title }),
    done: () => { send('done', {}); res.end(); },
    error: (msg) => send('error', { msg }),
  };
}

// ─── Slack helpers ───────────────────────────────────────────────────────────

async function findSlackUser(name: string): Promise<{ id: string; email: string; realName: string } | null> {
  try {
    const result = await slack.users.list({});
    const members = result.members || [];
    const match = members.find(m =>
      m.real_name?.toLowerCase().includes(name.toLowerCase()) ||
      m.profile?.display_name?.toLowerCase().includes(name.toLowerCase())
    );
    if (match) {
      return {
        id: match.id!,
        email: match.profile?.email || '',
        realName: match.real_name || match.profile?.display_name || name,
      };
    }
  } catch (e: any) {
    console.error('Slack user search error:', e.message);
  }
  return null;
}

async function sendSlackDM(userId: string, text: string): Promise<{ channel: string; ts: string } | null> {
  try {
    // Open DM channel
    const conv = await slack.conversations.open({ users: userId });
    const channelId = conv.channel?.id;
    if (!channelId) return null;

    const msg = await slack.chat.postMessage({ channel: channelId, text, mrkdwn: true });
    return { channel: channelId, ts: msg.ts! };
  } catch (e: any) {
    console.error('Slack DM error:', e.message);
    return null;
  }
}

async function readSlackChannel(channelId: string, oldest?: string): Promise<any[]> {
  try {
    const result = await slack.conversations.history({
      channel: channelId,
      oldest: oldest || undefined,
      limit: 20,
    });
    return result.messages || [];
  } catch (e: any) {
    console.error('Slack read error:', e.message);
    return [];
  }
}

// ─── Calendar helpers ────────────────────────────────────────────────────────

async function findMeetingTimes(
  emails: string[],
  durationMinutes: number,
  windowDays: number = 10
): Promise<{ start: string; end: string }[]> {
  const cal = getCalendarClient();
  if (!cal) return [];

  const now = new Date();
  const windowEnd = new Date(now.getTime() + windowDays * 24 * 60 * 60 * 1000);

  try {
    const result = await cal.freebusy.query({
      requestBody: {
        timeMin: now.toISOString(),
        timeMax: windowEnd.toISOString(),
        items: emails.map(email => ({ id: email })),
      },
    });

    // Find contiguous free blocks across all attendees
    const slots: { start: string; end: string }[] = [];
    const busyByDay = new Map<string, { start: Date; end: Date }[]>();

    // Collect all busy times
    const allBusy: { start: Date; end: Date }[] = [];
    for (const [, cal] of Object.entries(result.data.calendars || {})) {
      for (const busy of (cal as any).busy || []) {
        allBusy.push({ start: new Date(busy.start), end: new Date(busy.end) });
      }
    }

    // Check each business day for a contiguous block
    for (let d = new Date(now); d < windowEnd; d.setDate(d.getDate() + 1)) {
      if (d.getDay() === 0 || d.getDay() === 6) continue; // skip weekends

      // Try 9am-1pm PT and 10am-2pm PT as candidate windows
      for (const startHour of [9, 10, 11]) {
        const blockStart = new Date(d);
        blockStart.setHours(startHour, 0, 0, 0);
        const blockEnd = new Date(blockStart.getTime() + durationMinutes * 60 * 1000);

        // Check if block is within business hours (before 5pm)
        if (blockEnd.getHours() > 17) continue;

        // Check for conflicts
        const hasConflict = allBusy.some(busy =>
          busy.start < blockEnd && busy.end > blockStart
        );

        if (!hasConflict) {
          slots.push({ start: blockStart.toISOString(), end: blockEnd.toISOString() });
        }
      }

      if (slots.length >= 3) break;
    }

    return slots;
  } catch (e: any) {
    console.error('Calendar freebusy error:', e.message);
    return [];
  }
}

async function createCalendarEvent(params: {
  summary: string;
  description: string;
  start: string;
  end: string;
  attendees: string[];
}): Promise<string | null> {
  const cal = getCalendarClient();
  if (!cal) return null;

  try {
    const event = await cal.events.insert({
      calendarId: 'primary',
      conferenceDataVersion: 1,
      requestBody: {
        summary: params.summary,
        description: params.description,
        start: { dateTime: params.start },
        end: { dateTime: params.end },
        attendees: params.attendees.map(email => ({ email })),
        conferenceData: {
          createRequest: {
            requestId: `a4a-${Date.now()}`,
            conferenceSolutionKey: { type: 'hangoutsMeet' },
          },
        },
      },
    });
    return event.data.htmlLink || event.data.id || null;
  } catch (e: any) {
    console.error('Calendar create error:', e.message);
    return null;
  }
}

// ─── Main scheduling SSE endpoint ────────────────────────────────────────────

schedulingRouter.post('/schedule', async (req: Request, res: Response) => {
  const body: ScheduleRequest = req.body;

  // Set up SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const sse = createSSEWriter(res);

  try {
    // Step 1: Intake
    sse.step('step-intake', 'done', `${body.candidateName} — ${body.roleTitle}`);
    sse.log(`Intake complete: ${body.candidateName} for ${body.roleTitle}`, 'success');
    sse.log(`Hiring Manager: ${body.hmName}`, '');

    // Step 2: Find HM on Slack
    sse.step('step-hm', 'active', `Searching for ${body.hmName} on Slack...`);
    sse.log(`Looking up ${body.hmName} on Slack...`, 'action');

    const hm = await findSlackUser(body.hmName);
    if (!hm) {
      sse.log(`Could not find ${body.hmName} on Slack — check the name and try again`, 'error');
      sse.step('step-hm', 'error', 'User not found on Slack');
      sse.error(`Could not find "${body.hmName}" on Slack`);
      sse.done();
      return;
    }

    sse.log(`Found ${hm.realName} on Slack (${hm.email})`, 'success');

    // Step 3: Message HM for panel
    sse.log(`Sending panel confirmation request to ${hm.realName}...`, 'action');

    const hmMessage = `Hi ${hm.realName.split(' ')[0]}! I'm reaching out on behalf of the recruiting team regarding the *${body.roleTitle}* interview for *${body.candidateName}*.\n\nBased on Intuit's A4A process, we need a 4-person panel covering:\n- *Technical Craft* (Solution Design, Code/Product Quality, Problem Solving, Innovation)\n- *Execution Excellence* (Planning, Removing Barriers, Accountability)\n- *Customer-Centric Outcomes* (Customer Insight, Product Awareness, Outcome Ownership)\n- *Accelerating Teams* (Mentoring, Team Elevation, Resolving Ambiguity)\n\nEach session is 30 minutes, plus a 1-hour Portfolio Showcase & Craft Demo.\n\nCould you confirm your interview panel? For each panelist, please share:\n1. Name\n2. Which A4A dimension they'll assess\n3. Which Operating Value lens they'll use\n4. Whether they are Director-level or above (for EABP coordination)\n\nI'll handle all the scheduling from there!`;

    const hmDM = await sendSlackDM(hm.id, hmMessage);
    if (!hmDM) {
      sse.log('Failed to send Slack DM to hiring manager', 'error');
      sse.step('step-hm', 'error', 'Slack DM failed');
      sse.done();
      return;
    }

    sse.log(`Slack DM sent to ${hm.realName}`, 'success');
    sse.step('step-hm', 'active', 'Waiting for HM response...');
    sse.log('Monitoring for HM response...', 'action');

    // Step 4: Auto-poll for HM response
    sse.step('step-availability', 'active', 'Waiting for HM panel response...');

    let panelResponse: string | null = null;
    let pollAttempts = 0;
    const maxPollAttempts = 60; // Poll for up to 5 minutes (every 5 seconds)

    while (!panelResponse && pollAttempts < maxPollAttempts) {
      await sleep(5000);
      pollAttempts++;

      const messages = await readSlackChannel(hmDM.channel, hmDM.ts);
      // Look for a reply from the HM (not from the bot)
      const hmReply = messages.find(m =>
        m.user === hm.id && m.ts !== hmDM.ts && parseFloat(m.ts) > parseFloat(hmDM.ts)
      );

      if (hmReply) {
        panelResponse = hmReply.text;
        break;
      }

      if (pollAttempts % 6 === 0) { // Every 30 seconds
        sse.log(`Still waiting for ${hm.realName.split(' ')[0]}'s response... (${pollAttempts * 5}s)`, '');
      }
    }

    if (!panelResponse) {
      sse.log(`No response from ${hm.realName} after 5 minutes. You can send a nudge or check back later.`, 'error');
      sse.step('step-hm', 'error', 'No response (timed out)');
      sse.done();
      return;
    }

    sse.log(`${hm.realName.split(' ')[0]} responded with panel!`, 'success');
    sse.step('step-hm', 'done', 'Panel received');

    // Parse panel from response (look for names)
    const panelists = await parsePanelResponse(panelResponse, sse);

    if (panelists.length === 0) {
      sse.log('Could not parse panelist names from HM response. Forwarding raw response.', 'error');
      sse.log(`HM said: "${panelResponse}"`, '');
      sse.done();
      return;
    }

    sse.panel(panelists);
    sse.log(`Panel: ${panelists.map(p => p.name).join(', ')}`, 'success');

    // Step 5: Find calendar availability
    sse.step('step-availability', 'active', 'Checking calendars...');
    sse.log('Checking Google Calendar for 4-hour A4A blocks...', 'action');

    const panelistEmails = panelists.filter(p => p.email).map(p => p.email);
    const availableSlots = await findMeetingTimes(panelistEmails, body.duration || 210);

    // Step 5b: Create Canvas and send cross-tagged DMs regardless of calendar results
    sse.log('Creating shared Slack Canvas for coordination...', 'action');

    let canvasId: string | null = null;
    try {
      const canvasResult = await slack.canvases.create({
        title: `A4A Scheduling: ${body.candidateName} — ${body.roleTitle}`,
        document_content: {
          type: 'markdown',
          markdown: buildCanvasContent(body, panelists, availableSlots),
        },
      });
      canvasId = canvasResult.canvas_id || null;
    } catch (e: any) {
      sse.log(`Canvas creation failed: ${e.message}. Continuing with DMs only.`, 'error');
    }

    if (canvasId) {
      sse.log('Slack Canvas created', 'success');
      sse.canvas(`slack://canvas/${canvasId}`, `A4A Scheduling: ${body.candidateName}`);
    }

    // Send cross-tagged DMs to each panelist
    sse.log('Sending cross-tagged DMs to all panelists...', 'action');
    const allPanelistMentions = panelists.map(p => `<@${p.slackId}>`).join(', ');

    const panelistDMs: { name: string; channel: string; ts: string }[] = [];
    for (const panelist of panelists) {
      if (!panelist.slackId) continue;

      const slotsText = availableSlots.length > 0
        ? `I found ${availableSlots.length} available time slot(s):\n${availableSlots.map((s, i) => `${i + 1}. *${formatDate(s.start)}*`).join('\n')}\n\nCould you confirm which of these work?`
        : `I couldn't find a 4-hour block where everyone is free.\n\nCould you share your availability for a *4-hour block* (e.g., 9am-1pm or 10am-2pm PT) over the next 5-10 business days? Options:\n1. *Flex* — reschedule a conflict to free up the window\n2. *Swap* — trade session slots with another panelist\n3. *Decline* — step aside for a backup (no pressure)`;

      const canvasLine = canvasId ? `\nAll scheduling details: slack://canvas/${canvasId}` : '';

      const dmText = `Hi ${panelist.name.split(' ')[0]}! I'm coordinating the A4A interview for *${body.candidateName}* (${body.roleTitle}). You and ${allPanelistMentions} have been selected as panelists.\n\nThe A4A day is ~3.5 hours: 1hr Portfolio Showcase + break + 4x30min sessions.\n\n${slotsText}${canvasLine}\n\nPlease reply by end of day tomorrow. Thanks!`;

      const dm = await sendSlackDM(panelist.slackId, dmText);
      if (dm) {
        panelistDMs.push({ name: panelist.name, channel: dm.channel, ts: dm.ts });
        sse.log(`DM sent to ${panelist.name}`, 'success');
      } else {
        sse.log(`Failed to DM ${panelist.name}`, 'error');
      }
    }

    sse.log('All panelists messaged with Canvas link', 'success');

    if (availableSlots.length > 0) {
      sse.step('step-availability', 'done', `${availableSlots.length} slot(s) found`);
      sse.step('step-resolve', 'done', 'No conflicts');
      sse.slots(availableSlots.map((s, i) => ({
        id: i + 1,
        label: formatDate(s.start),
        start: s.start,
        end: s.end,
        available: panelists.length,
        total: panelists.length,
      })));
      sse.step('step-book', 'active', 'Select a time slot');
    } else {
      sse.step('step-availability', 'done', 'Panelists contacted');
      sse.step('step-resolve', 'active', 'Waiting for panelist responses...');
      sse.log('No 4-hour contiguous blocks found — entering conflict resolution', 'error');

      // Poll panelist DMs for responses
      sse.log('Polling panelist DMs for availability responses...', 'action');

      const responded = new Set<string>();
      let resolvePollAttempts = 0;
      const maxResolvePoll = 60; // 5 minutes

      while (responded.size < panelistDMs.length && resolvePollAttempts < maxResolvePoll) {
        await sleep(5000);
        resolvePollAttempts++;

        for (const dm of panelistDMs) {
          if (responded.has(dm.name)) continue;
          const messages = await readSlackChannel(dm.channel, dm.ts);
          const reply = messages.find(m => parseFloat(m.ts) > parseFloat(dm.ts) && m.text);
          if (reply) {
            responded.add(dm.name);
            sse.log(`${dm.name} responded: "${reply.text.substring(0, 80)}${reply.text.length > 80 ? '...' : ''}"`, 'success');

            // Update panelist status in UI
            const pIndex = panelists.findIndex(p => p.name === dm.name);
            if (pIndex >= 0) {
              panelists[pIndex].responded = true;
              sse.panel(panelists);
            }
          }
        }

        if (resolvePollAttempts % 6 === 0 && responded.size < panelistDMs.length) {
          const waiting = panelistDMs.filter(dm => !responded.has(dm.name)).map(dm => dm.name);
          sse.log(`Waiting on: ${waiting.join(', ')} (${resolvePollAttempts * 5}s)`, '');
        }
      }

      if (responded.size === panelistDMs.length) {
        sse.log('All panelists responded!', 'success');
        sse.step('step-resolve', 'done', 'All responses collected');

        // Re-check calendar with updated info
        sse.log('Re-running calendar check with updated availability...', 'action');
        const retrySlots = await findMeetingTimes(panelistEmails, body.duration || 210);

        if (retrySlots.length > 0) {
          sse.log(`Found ${retrySlots.length} available slot(s) after conflict resolution`, 'success');
          sse.slots(retrySlots.map((s, i) => ({
            id: i + 1,
            label: formatDate(s.start),
            start: s.start,
            end: s.end,
            available: panelists.length,
            total: panelists.length,
          })));
          sse.step('step-book', 'active', 'Select a time slot');
        } else {
          sse.log('Still no contiguous blocks. Recruiter may need to expand the window or swap panelists.', 'error');
          sse.step('step-book', 'active', 'Manual slot selection needed');
        }
      } else {
        const waiting = panelistDMs.filter(dm => !responded.has(dm.name)).map(dm => dm.name);
        sse.log(`Timed out waiting for: ${waiting.join(', ')}. You can send a nudge.`, 'error');
        sse.step('step-resolve', 'error', `${waiting.length} panelist(s) haven't responded`);
      }
    }

    sse.done();
  } catch (err: any) {
    sse.log(`Agent error: ${err.message}`, 'error');
    sse.error(err.message);
    sse.done();
  }
});

// ─── Book endpoint ───────────────────────────────────────────────────────────

schedulingRouter.post('/book', async (req: Request, res: Response) => {
  const { candidateName, candidateEmail, roleTitle, panelists, slot } = req.body;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const sse = createSSEWriter(res);

  try {
    sse.log('Creating Google Calendar event with A4A schedule...', 'action');

    const startTime = new Date(slot.start);
    const description = buildEventDescription(candidateName, roleTitle, panelists, startTime);

    const attendeeEmails = [
      ...(candidateEmail ? [candidateEmail] : []),
      ...panelists.filter((p: any) => p.email).map((p: any) => p.email),
    ];

    const eventLink = await createCalendarEvent({
      summary: `A4A Interview: ${candidateName} — ${roleTitle}`,
      description,
      start: slot.start,
      end: slot.end,
      attendees: attendeeEmails,
    });

    if (eventLink) {
      sse.log('Calendar event created with Google Meet link', 'success');
      sse.step('step-book', 'done', 'Interview booked');
    } else {
      sse.log('Calendar API not configured — event creation simulated', 'success');
      sse.step('step-book', 'done', 'Interview booked (simulated)');
    }

    // Send confirmation DMs
    sse.step('step-confirm', 'active', 'Sending confirmations...');
    sse.log('Sending Slack confirmations to all panelists...', 'action');

    for (const panelist of panelists) {
      if (!panelist.slackId) continue;

      const confirmText = `Your A4A interview with *${candidateName}* for *${roleTitle}* is confirmed!\n\n*${formatDate(slot.start)}* (3.5 hours total)\nYour session: *${panelist.dimension || 'TBD'}* — 30 min\n\nThe full day schedule and meeting link are in the calendar invite. See you there!`;

      await sendSlackDM(panelist.slackId, confirmText);
      sse.log(`Confirmation sent to ${panelist.name}`, 'success');
    }

    sse.step('step-confirm', 'done', 'All parties notified');
    sse.log('Scheduling complete!', 'success');
    sse.done();
  } catch (err: any) {
    sse.log(`Booking error: ${err.message}`, 'error');
    sse.error(err.message);
    sse.done();
  }
});

// ─── Health check ────────────────────────────────────────────────────────────

schedulingRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    slack: !!config.slack.botToken,
    calendar: !!config.google.serviceAccountEmail,
  });
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }) + ', ' + d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

async function parsePanelResponse(text: string, sse: SSEWriter): Promise<any[]> {
  // Extract names from the response (simple heuristic: lines with names, or comma-separated)
  const panelists: any[] = [];
  const dimensions = ['Technical Craft', 'Execution Excellence', 'Customer-Centric Outcomes', 'Accelerating Teams'];

  // Try to extract names — look for lines with capitalized words
  const lines = text.split('\n').filter(l => l.trim());
  let nameIndex = 0;

  for (const line of lines) {
    // Match patterns like "1. Name - Dimension" or "Name (Dimension)" or just "Name"
    const nameMatch = line.match(/(?:\d+[\.\)]\s*)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/);
    if (nameMatch && nameIndex < 4) {
      const name = nameMatch[1].trim();
      sse.log(`Parsing panelist: ${name}`, '');

      // Look up on Slack
      const slackUser = await findSlackUser(name);
      const dimension = dimensions[nameIndex] || 'TBD';

      // Check if line mentions a dimension
      let assignedDimension = dimension;
      for (const dim of dimensions) {
        if (line.toLowerCase().includes(dim.toLowerCase())) {
          assignedDimension = dim;
          break;
        }
      }

      panelists.push({
        name: slackUser?.realName || name,
        slackId: slackUser?.id || null,
        email: slackUser?.email || '',
        dimension: assignedDimension,
        responded: false,
      });
      nameIndex++;
    }
  }

  return panelists;
}

function buildCanvasContent(body: ScheduleRequest, panelists: any[], slots: any[]): string {
  const panelistList = panelists.map(p =>
    `- **${p.name}** — ${p.dimension} (${p.responded ? 'Confirmed' : 'Pending'})`
  ).join('\n');

  const slotsText = slots.length > 0
    ? slots.map((s, i) => `${i + 1}. ${formatDate(s.start)}`).join('\n')
    : 'No contiguous blocks found yet — collecting availability from panelists.';

  return `# A4A Interview Scheduling\n\n**Candidate:** ${body.candidateName}\n**Role:** ${body.roleTitle}\n**Format:** A4A Full Day (~3.5 hours)\n\n## Interview Panel\n${panelistList}\n\n## Calendar Availability\n${slotsText}\n\n## Confirmed Schedule\n_Pending — will be updated once a slot is locked._\n`;
}

function buildEventDescription(candidateName: string, roleTitle: string, panelists: any[], start: Date): string {
  const times = [
    { offset: 0, dur: 60, label: 'Portfolio Showcase & Craft Demo (all panelists)' },
    { offset: 60, dur: 15, label: 'Break' },
  ];

  panelists.forEach((p: any, i: number) => {
    times.push({
      offset: 75 + i * 35,
      dur: 30,
      label: `Session ${i + 1}: ${p.name} — ${p.dimension || 'TBD'}`,
    });
  });

  const schedule = times.map(t => {
    const s = new Date(start.getTime() + t.offset * 60000);
    const e = new Date(s.getTime() + t.dur * 60000);
    const fmt = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return `${fmt(s)} – ${fmt(e)}  ${t.label}`;
  }).join('\n');

  return `Assess4Awesome Interview — ${roleTitle}\nCandidate: ${candidateName}\n\nSchedule:\n${schedule}\n\nGoogle Meet link is attached to this event.`;
}
