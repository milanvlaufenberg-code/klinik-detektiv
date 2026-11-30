import Fuse from "fuse.js";
import { useMemo, useState } from "react";

export interface SearchItem { id: string; name: string; synonyms?: string[] }

/** Fuzzy-Suche (Fuse.js) mit Mehrfach- oder Einfachauswahl. Keine Spiellogik. */
export function SearchPicker({
  items, selected, max, onChange, placeholder,
}: { items: SearchItem[]; selected: string[]; max: number; onChange: (ids: string[]) => void; placeholder: string }) {
  const [q, setQ] = useState("");
  const fuse = useMemo(
    () => new Fuse(items, { keys: ["name", "synonyms"], threshold: 0.35, ignoreDiacritics: true }),
    [items],
  );
  const hits = q.trim() ? fuse.search(q.trim(), { limit: 8 }).map((r) => r.item) : [];
  const name = (id: string) => items.find((i) => i.id === id)?.name ?? id;
  const toggle = (id: string) => {
    if (selected.includes(id)) onChange(selected.filter((s) => s !== id));
    else if (max === 1) onChange([id]);
    else if (selected.length < max) onChange([...selected, id]);
  };
  return (
    <div className="picker">
      <div className="chips">
        {selected.map((id) => (
          <button key={id} className="chip" onClick={() => toggle(id)} aria-label={`${name(id)} entfernen`}>{name(id)} ✕</button>
        ))}
        {selected.length === 0 && <span className="muted">Noch nichts gewählt</span>}
      </div>
      <input
        className="input" type="search" value={q} placeholder={placeholder}
        onChange={(e) => setQ(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false}
      />
      {q.trim() && hits.length === 0 && <p className="muted">Kein Treffer.</p>}
      <ul className="hits">
        {hits.map((h) => {
          const on = selected.includes(h.id);
          const full = !on && max > 1 && selected.length >= max;
          return (
            <li key={h.id}>
              <button className={`hit ${on ? "on" : ""}`} disabled={full} onClick={() => { toggle(h.id); setQ(""); }}>
                {on ? "✓ " : ""}{h.name}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
