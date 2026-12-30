// Lifecycle only: never read a transcript, prompt, model response, or tool input.
import { sendGeminiEvent } from './gemini-bridge.mjs';
process.stdin.resume();
await sendGeminiEvent(process.env.AGENT_DESK_GEMINI_PIPE, process.argv[2]);
process.stdout.write('{}\n');
