import { Fragment, type ReactNode } from 'react'

/** Renders **bold** inside a line. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="font-semibold text-ink">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  )
}

/**
 * The small markdown subset the advisor answers in: paragraphs, "- " lists and **bold**.
 * Builds React elements only, so the text can never inject HTML.
 */
export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let list: string[] = []
  let para: string[] = []
  const flush = () => {
    if (para.length) blocks.push(<p key={blocks.length}>{inline(para.join(' '))}</p>)
    if (list.length)
      blocks.push(
        <ul key={blocks.length} className="list-disc space-y-1 ps-5">
          {list.map((item, i) => (
            <li key={i}>{inline(item)}</li>
          ))}
        </ul>,
      )
    para = []
    list = []
  }
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) flush()
    else if (/^[-*•]\s+/.test(trimmed)) {
      if (para.length) flush()
      list.push(trimmed.replace(/^[-*•]\s+/, ''))
    } else {
      if (list.length) flush()
      para.push(trimmed)
    }
  }
  flush()
  return <div className="flex flex-col gap-2 leading-relaxed">{blocks}</div>
}
