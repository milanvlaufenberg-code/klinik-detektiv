import type { ReactNode } from "react";

const inline = (s: string): ReactNode[] =>
  s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : p));

/** Minimal-Markdown (Absätze, Listen, **fett**) ohne dangerouslySetInnerHTML. */
export function Markdown({ text }: { text: string }) {
  const blocks = text.trim().split(/\n\s*\n/);
  return (
    <div className="md">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        const listStart = lines.findIndex((l) => /^\s*[-*] /.test(l));
        if (listStart === -1) return <p key={i}>{inline(lines.join(" "))}</p>;
        return (
          <div key={i}>
            {listStart > 0 && <p>{inline(lines.slice(0, listStart).join(" "))}</p>}
            <ul>{lines.slice(listStart).map((l, j) => <li key={j}>{inline(l.replace(/^\s*[-*] /, ""))}</li>)}</ul>
          </div>
        );
      })}
    </div>
  );
}
