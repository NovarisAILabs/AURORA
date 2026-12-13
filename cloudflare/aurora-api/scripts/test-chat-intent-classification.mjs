import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/chat.ts', import.meta.url), 'utf8');
const start = source.indexOf('function classifyIntent');
const end = source.indexOf('\nfunction buildCoreInstructions', start);
assert.ok(start >= 0 && end > start, 'the core intent classifier must exist');
const classifier = source.slice(start, end);
assert.match(classifier, /\\b\(search the web\|look up\|find current\|latest news\|search online\|weather\|forecast\)\\b/, 'tool requests must use real word-boundary matching');
assert.match(classifier, /\\b\(code\|coding\|debug\|javascript\|typescript\|python\|api endpoint\|stack trace\|compile\|build error\)\\b/, 'coding requests must be classified');
assert.match(classifier, /\\b\(teach me\|explain step by step\|homework\|study\|practice questions\|lesson\|learn\)\\b/, 'learning requests must be classified');
assert.match(classifier, /\\b\(write\|rewrite\|draft\|email\|essay\|summari\[sz\]e\|translate\|proofread\)\\b/, 'writing requests must be classified');
assert.match(classifier, /\\b\(compare\|analyse\|analyze\|evaluate\|why does\|trade-off\|pros and cons\)\\b/, 'analysis requests must be classified');
assert.doesNotMatch(classifier, /\\\\b/, 'double-escaped boundaries must not silently disable classification');
console.log('AURORA chat intent classification contracts passed.');
