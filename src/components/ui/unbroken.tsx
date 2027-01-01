/** Un titre où « K-pop » reste entier : sur téléphone, il s'arrêtait à « Comebacks K- ». */
export function Unbroken({ text }: { text: string }) {
  return text.split(/(k-pop)/i).map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  )
}
