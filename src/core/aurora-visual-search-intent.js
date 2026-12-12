const FILLER = /\\b(?:okay|ok|naw|naww|please|for me|abeg|oo|na|thanks|thank you|hey aurora|aurora)\\b/gi;

function cleanVisualSubject(input) {
  return String(input || "")
    .replace(/^\\s*(?:hey[, ]*)?(?:okay|ok|oya|naw|naww)?[,! ]*/i, "")
    .replace(/^\\s*(?:aurora[, ]*)?/i, "")
    .replace(/^\\s*(?:please[, ]*)?/i, "")
    .replace(/^\\s*(?:can you|could you|would you|i want|i need|i would like|let me see|show me|find me|get me|bring me|give me|pull up)\\s+/i, "")
    .replace(/^\\s*(?:show|find|get|pull|bring|display|give|fetch|search for)\\s+/i, "")
    .replace(/^\\s*(?:me\\s+)?(?:some\\s+)?(?:a\\s+)?(?:pics?|pictures?|photos?|images?|diagrams?|visual references?|illustrations?)\\s+(?:of|for)\\s+/i, "")
    .replace(/^\\s*(?:a|an|the)\\s+/i, "")
    .replace(/\\b(?:pics?|pictures?|photos?|images?|visuals?|visual references?|illustrations?|photo|photograph|image)\\b/gi, " ")
    .replace(FILLER, " ")
    .replace(/[?!.,;:]+$/g, "")
    .replace(/\\s+/g, " ")
    .trim();
}

function enrichVisualSubject(subject) {
  const value = subject.toLowerCase();
  if (/\\bblue sky\\b/.test(value)) return "clear blue sky landscape photograph, daytime, natural sunlight";
  if (/\\b(sky|clouds?)\\b/.test(value) && !/\\bblue\\b/.test(value)) return subject + " sky photograph, natural daylight";
  if (/\\b(sunset|sunrise)\\b/.test(value)) return subject + " landscape photograph, warm natural light";
  if (/\\b(diagram|flowchart|process|structure|anatomy)\\b/.test(value)) return "clear educational " + subject + " diagram, labelled illustration";
  return subject + " photograph, high-quality natural visual";
}

function buildAuroraVisualSearchPrompt(message) {
  const subject = cleanVisualSubject(message);
  if (!subject) return "high-quality educational and natural visual reference";
  return enrichVisualSubject(subject).slice(0, 220);
}

export { buildAuroraVisualSearchPrompt, cleanVisualSubject };
