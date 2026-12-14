export function questionWithPassage(text: string, question: string) {
  const quote = text
    .split(/\r?\n/)
    .map((line) => "> " + line)
    .join("\n")
  return quote + "\n\n" + question
}
