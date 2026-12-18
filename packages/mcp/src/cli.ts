#!/usr/bin/env node

import { startServer } from './server.js';

startServer().catch((error) => {
  console.error('Failed to start MCP server:', error);
  process.exitCode = 1;
});
