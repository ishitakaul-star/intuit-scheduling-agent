import express from 'express';
import path from 'path';
import { config } from './config';
import { schedulingRouter } from './routes/scheduling';

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// API routes
app.use('/api', schedulingRouter);

// SPA fallback
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = config.app.port || 8767;
app.listen(PORT, () => {
  console.log(`Scheduling agent server running on http://localhost:${PORT}`);
});
