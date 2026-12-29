// Runs the AI model in a background thread, so the game stays responsive.
import { WebWorkerMLCEngineHandler } from '../vendor/web-llm-0.2.89/index.js';

const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (message) => handler.onmessage(message);
