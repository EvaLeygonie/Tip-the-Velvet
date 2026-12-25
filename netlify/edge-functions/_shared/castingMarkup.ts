// The little formatting the casting info field and the casting call emails understand:
// "## " a section title, "### " a smaller one, "- " (or "• ") a bullet point.
export interface MarkupLine {
  kind: 'heading' | 'subheading' | 'bullet' | 'text'
  text: string
}

export const parseLine = (line: string): MarkupLine => {
  const match = /^\s*(###|##|-|•)\s+(.*?)\s*$/.exec(line)
  if (!match || !match[2]) return { kind: 'text', text: line }
  const kind = match[1] === '##' ? 'heading' : match[1] === '###' ? 'subheading' : 'bullet'
  return { kind, text: match[2] }
}
