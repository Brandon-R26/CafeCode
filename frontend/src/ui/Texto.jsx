// Pinta el poco Markdown que usan las lecciones: **negrita**, *cursiva* y `código`.
export default function Texto({ children }) {
  const partes = String(children ?? "").split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/);
  return partes.map((p, i) => {
    if (p.startsWith("**")) return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (p.startsWith("`")) return <code key={i}>{p.slice(1, -1)}</code>;
    if (p.startsWith("*") && p.length > 2) return <em key={i}>{p.slice(1, -1)}</em>;
    return p;
  });
}
