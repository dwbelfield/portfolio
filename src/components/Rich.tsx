/**
 * A paragraph of body text. Two marks are understood:
 * **words** are brightened, so the point of a paragraph can be read at a
 * glance, and [text](https://…) becomes a link that opens in a new tab.
 */
export default function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g);
  return (
    <>
      {parts.map((p, i) => {
        const bold = /^\*\*([^*]+)\*\*$/.exec(p);
        if (bold) {
          return (
            <strong key={i} className="font-medium text-fg">
              {bold[1]}
            </strong>
          );
        }
        const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(p);
        if (link) {
          return (
            <a key={i} href={link[2]} target="_blank" rel="noreferrer" className="text-fg underline decoration-white/30 underline-offset-4 transition-colors hover:decoration-white/70">
              {link[1]}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          );
        }
        return p;
      })}
    </>
  );
}
