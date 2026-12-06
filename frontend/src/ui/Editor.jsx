import { useEffect, useImperativeHandle, useRef } from "react";
import { EditorView, basicSetup } from "codemirror";
import { python } from "@codemirror/lang-python";
import { Decoration } from "@codemirror/view";
import { StateEffect, StateField } from "@codemirror/state";

// Resaltado de una línea: { linea, clase } o null para quitarlo.
const marcar = StateEffect.define();
const campoMarca = StateField.define({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(marcar)) continue;
      const v = e.value;
      if (!v || !v.linea || v.linea > tr.state.doc.lines) deco = Decoration.none;
      else deco = Decoration.set([Decoration.line({ class: v.clase }).range(tr.state.doc.line(v.linea).from)]);
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

// Editor de Python. Por ref expone: codigo(), poner(texto), insertar(orden), resaltar(linea, clase).
export default function Editor({ codigoInicial, ref }) {
  const div = useRef(null);
  const vista = useRef(null);

  useEffect(() => {
    vista.current = new EditorView({
      doc: codigoInicial,
      selection: { anchor: codigoInicial.length }, // los botones escriben debajo de los comentarios
      extensions: [basicSetup, python(), campoMarca, EditorView.lineWrapping],
      parent: div.current,
    });
    return () => vista.current.destroy();
    // Se crea una vez; para cambiar el texto se usa poner().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(ref, () => ({
    codigo: () => vista.current.state.doc.toString(),
    poner(texto) {
      const v = vista.current;
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: texto }, selection: { anchor: texto.length }, effects: marcar.of(null) });
    },
    // Escribe la orden en la línea del cursor si está vacía; si no, en una línea nueva.
    insertar(orden) {
      const v = vista.current;
      const linea = v.state.doc.lineAt(v.state.selection.main.head);
      const sangria = linea.text.match(/^\s*/)[0];
      const vacia = linea.text.trim() === "";
      const insert = vacia ? `${sangria}${orden}\n${sangria}` : `\n${sangria}${orden}`;
      const from = vacia ? linea.from : linea.to;
      v.dispatch({ changes: { from, to: linea.to, insert }, selection: { anchor: from + insert.length } });
      v.focus();
    },
    resaltar(linea, clase = "linea-actual") {
      vista.current.dispatch({ effects: marcar.of(linea ? { linea, clase } : null) });
    },
  }));

  return <div ref={div} className="editor" />;
}
