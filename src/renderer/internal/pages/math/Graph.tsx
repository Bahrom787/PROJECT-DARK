/**
 * Function graphs for the Math Tutor, drawn with JSXGraph (MIT licence option). The functions
 * are evaluated by the restricted math engine, never as JavaScript.
 */
import JXG from 'jsxgraph';
import 'jsxgraph-css';
import { useEffect, useId, useRef } from 'react';
import { realFunction } from '@shared/math/engine';

export interface Plot {
  expression: string;
  variable: string | null;
  color: string;
  label: string;
}

export default function Graph({ plots, points = [], range = 10 }: { plots: Plot[]; points?: number[]; range?: number }) {
  const id = `graph-${useId().replace(/[^a-z0-9]/gi, '')}`;
  const boardRef = useRef<JXG.Board | null>(null);
  useEffect(() => {
    const board = JXG.JSXGraph.initBoard(id, {
      boundingbox: [-range, range, range, -range],
      axis: true,
      showCopyright: false,
      showNavigation: true,
      keepAspectRatio: false,
      pan: { enabled: true, needShift: false },
      zoom: { wheel: true, needShift: false },
    });
    boardRef.current = board;
    for (const plot of plots) {
      try {
        const f = realFunction(plot.expression, plot.variable);
        board.create('functiongraph', [(x: number) => f(x)], { strokeColor: plot.color, strokeWidth: 2, name: plot.label, withLabel: false });
      } catch {
        /* an expression the engine cannot read is not drawn */
      }
    }
    for (const x of points) {
      const f = plots[0] ? realFunction(plots[0].expression, plots[0].variable) : null;
      const y = f ? f(x) : 0;
      if (Number.isFinite(y)) board.create('point', [x, y], { name: '', size: 3, fixed: true, strokeColor: '#e5484d', fillColor: '#e5484d' });
    }
    return () => {
      JXG.JSXGraph.freeBoard(board);
      boardRef.current = null;
    };
  }, [id, JSON.stringify(plots), JSON.stringify(points), range]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div id={id} className="jxgbox w-full aspect-[4/3] rounded-[var(--ae-radius-sm)] bg-white" data-testid="math-graph" />;
}
