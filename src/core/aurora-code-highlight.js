const KEYWORDS = new Set(("const let var function return if else for while do switch case break continue class extends new this super import from export default async await try catch finally throw typeof instanceof in of void delete yield def lambda pass raise with as global nonlocal True False None and or not is").split(/\s+/));
const SUPPORTED = new Set(["js", "jsx", "ts", "tsx", "javascript", "typescript", "json", "py", "python", "bash", "sh"]);
export function highlightAuroraCode(source, language = "") {
  if (!SUPPORTED.has(String(language || "").toLowerCase())) return null;
  const pattern = /(\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|class|extends|new|this|super|import|from|export|default|async|await|try|catch|finally|throw|typeof|instanceof|in|of|void|delete|yield|def|lambda|pass|raise|with|as|global|nonlocal|True|False|None|and|or|not|is)\b|\b\d+(?:\.\d+)?\b)/g;
  const tokens = [];
  let cursor = 0, match;
  while ((match = pattern.exec(String(source))) !== null) {
    if (match.index > cursor) tokens.push({ type: "plain", value: String(source).slice(cursor, match.index) });
    const value = match[0];
    const type = value.startsWith("//") || value.startsWith("#") ? "comment"
      : value.startsWith('"') || value.startsWith("'") ? "string"
      : /^\d/.test(value) ? "number" : KEYWORDS.has(value) ? "keyword" : "plain";
    tokens.push({ type, value });
    cursor = pattern.lastIndex;
  }
  if (cursor < String(source).length) tokens.push({ type: "plain", value: String(source).slice(cursor) });
  return tokens;
}
