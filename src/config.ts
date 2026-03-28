import dotenv from 'dotenv';
dotenv.config();

export const config = {
  slack: {
    botToken: process.env.SLACK_BOT_TOKEN!,
    signingSecret: process.env.SLACK_SIGNING_SECRET!,
  },
  google: {
    serviceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '',
    privateKey: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    delegatedUser: process.env.GOOGLE_DELEGATED_USER || '',
  },
  app: {
    port: parseInt(process.env.PORT || '3000', 10),
    logLevel: process.env.LOG_LEVEL || 'info',
    interviewDurationMinutes: parseInt(process.env.DEFAULT_INTERVIEW_DURATION_MINUTES || '60', 10),
    schedulingWindowDays: parseInt(process.env.SCHEDULING_WINDOW_DAYS || '5', 10),
    nudgeIntervalHours: parseInt(process.env.NUDGE_INTERVAL_HOURS || '4', 10),
    zoomFallbackLink: process.env.ZOOM_FALLBACK_LINK || 'https://intuit.zoom.us/j/placeholder',
  },
  // EABP mappings: leader Slack ID -> EABP Slack ID
  // In production, this comes from Workday/HR data
  eabpMappings: new Map<string, string>(
    Object.entries(JSON.parse(process.env.EABP_MAPPINGS || '{}'))
  ),
} as const;
