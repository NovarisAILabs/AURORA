const FILLER = /\b(?:okay|ok|naw|naww|please|for me|abeg|oo|na|thanks|thank you|hey|hi|hello|aurora)\b/gi;

function cleanVisualSubject(input) {
  let value = String(input || "").trim();
  value = value.replace(/^\s*(?:hey[, ]*)?(?:okay|ok|oya|naw|naww)?[,! ]*/i, "");
  value = value.replace(FILLER, " ").replace(/^[\s,!?;:.]+/, "").replace(/\s+/g, " ").trim();
  for (let pass = 0; pass < 3; pass += 1) value = value.replace(/^(?:can you|could you|would you|i want|i need|i would like|let me see|show me|find me|get me|bring me|give me|pull up|show|find|get|pull|bring|display|give|fetch|search for)\s+/i, "");
  value = value.replace(/^(?:some\s+)?(?:a|an|the)?\s*(?:pics?|pictures?|photos?|images?|diagrams?|visual references?|illustrations?)\s+(?:of|for)\s+/i, "");
  value = value.replace(/^(?:a|an|the)\s+(?:pics?|pictures?|photos?|images?)\s+(?:of|for)\s+/i, "");
  value = value.replace(/^(?:a|an|the)\s+/i, "");
  return value.replace(/[?!.,;:]+$/g, "").replace(/\s+/g, " ").trim();
}

function enrichVisualSubject(subject) {
  const value = subject.toLowerCase();
  if (/\bblue sky\b/.test(value)) return "clear blue sky landscape photograph, daytime, natural sunlight";
  if (/\b(sky|clouds?)\b/.test(value) && !/\bblue\b/.test(value)) return subject + " sky photograph, natural daylight";
  if (/\b(sunset|sunrise)\b/.test(value)) return subject + " landscape photograph, warm natural light";
  if (/\b(diagram|flowchart|process|structure|anatomy)\b/.test(value)) return "clear educational " + subject + ", labelled illustration";
  return subject + " photograph, high-quality natural visual";
}

function buildAuroraVisualSearchPrompt(message) {
  const subject = cleanVisualSubject(message);
  if (!subject) return "high-quality educational and natural visual reference";
  return enrichVisualSubject(subject).slice(0, 220);
}

export { buildAuroraVisualSearchPrompt, cleanVisualSubject };
