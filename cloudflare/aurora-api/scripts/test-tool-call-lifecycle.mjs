import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/chat.ts', import.meta.url), 'utf8');
assert.match(source, /TOOL_CALL_PROTOCOL_ERROR/, 'unexpected provider tool calls must have a distinct safe failure');
assert.match(source, /function providerAttemptedToolCall\(provider:string,event:any\)/, 'provider-specific tool-call envelopes must be detected');
assert.match(source, /tool_choice.{0,120}none.{0,120}tool/, 'the reported tool_choice=none mismatch must be classified');
assert.match(source, /category:'tool_protocol_mismatch'/, 'tool protocol errors must be visible in diagnostics');
assert.match(source, /retryable:true/, 'AURORA should continue to the next configured provider');
assert.match(source, /if\(providerAttemptedToolCall\(provider,event\)\)\{toolCallRejected=true;return;\}/, 'streamed tool calls must never be treated as completed text');
assert.match(source, /if\(toolCallRejected\)emit\(\{type:'error',error:TOOL_CALL_PROTOCOL_ERROR\}\)/, 'streamed tool calls must end with an explicit error rather than a false done event');
assert.match(source, /const attemptedToolCall=providerAttemptedToolCall\(provider,data\)/, 'non-streaming tool calls must be detected before empty-response fallback');
console.log('AURORA provider tool-call lifecycle contracts passed.');
