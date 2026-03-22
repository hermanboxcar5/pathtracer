import React, { useState, useRef } from "react";
const Card = ({ children }) => <div style={{border: "1px solid #ccc", borderRadius: 8}}>{children}</div>;
const CardContent = ({ children }) => <div style={{padding: 16}}>{children}</div>;
const Button = ({ children, onClick }) => (
  <button onClick={onClick} style={{padding: "6px 10px", border: "1px solid #ccc", marginRight: 6}}>
    {children}
  </button>
);


const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (c, p) => Math.atan2(p.y - c.y, p.x - c.x);

function computeAllTangents(c1, c2) {
  const results = [];
  const dx = c2.x - c1.x;
  const dy = c2.y - c1.y;
  const d2 = dx * dx + dy * dy;
  if (d2 === 0) return [];

  for (let sign = -1; sign <= 1; sign += 2) {
    const r = c1.r - sign * c2.r;
    const h2 = d2 - r * r;
    if (h2 < 0) continue;

    const h = Math.sqrt(h2);

    for (let side = -1; side <= 1; side += 2) {
      const nx = (dx * r + -dy * h * side) / d2;
      const ny = (dy * r + dx * h * side) / d2;

      const p1 = {
        x: c1.x + c1.r * nx,
        y: c1.y + c1.r * ny,
      };

      const p2 = {
        x: c2.x + sign * c2.r * nx,
        y: c2.y + sign * c2.r * ny,
      };

      results.push({ p1, p2, c1, c2 });
    }
  }

  return results;
}

export default function App() {
  const [circles, setCircles] = useState([]);
  const [lines, setLines] = useState([]);
  const [mode, setMode] = useState("circle");

  const [dragStart, setDragStart] = useState(null);
  const [previewCircle, setPreviewCircle] = useState(null);

  const [lineStartCircle, setLineStartCircle] = useState(null);
  const [mouseStart, setMouseStart] = useState(null);

  const [selectedLines, setSelectedLines] = useState(new Set());
  const [selectedArcs, setSelectedArcs] = useState(new Set());

  const [svgText, setSvgText] = useState("");

  const svgRef = useRef(null);

  const getMousePos = (e) => {
    const rect = svgRef.current.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const findCircleAt = (pos) => {
    return circles.find((c) => dist(c, pos) <= c.r + 12);
  };

  const handleMouseDown = (e) => {
    const pos = getMousePos(e);

    if (mode === "circle") setDragStart(pos);

    if (mode === "line") {
      const c = findCircleAt(pos);
      if (c) {
        setLineStartCircle(c);
        setMouseStart(pos);
      }
    }
  };

  const handleMouseMove = (e) => {
    const pos = getMousePos(e);

    if (mode === "circle" && dragStart) {
      const r = dist(dragStart, pos);
      setPreviewCircle({ ...dragStart, r });
    }
  };

  const handleMouseUp = (e) => {
    const pos = getMousePos(e);

    if (mode === "circle" && dragStart) {
      const r = dist(dragStart, pos);
      if (r > 5) setCircles([...circles, { ...dragStart, r }]);
      setDragStart(null);
      setPreviewCircle(null);
    }

    if (mode === "line" && lineStartCircle && mouseStart) {
      const target = findCircleAt(pos);

      if (target && target !== lineStartCircle) {
        const tangents = computeAllTangents(lineStartCircle, target);

        let best = null;
        let bestScore = Infinity;

        tangents.forEach((t) => {
          const d1 = dist(t.p1, mouseStart);
          const d2 = dist(t.p2, pos);
          const score = d1 + d2;
          if (score < bestScore) {
            bestScore = score;
            best = t;
          }
        });

        if (best) setLines([...lines, best]);
      }

      setLineStartCircle(null);
      setMouseStart(null);
    }
  };

  const toggleLine = (i) => {
    const s = new Set(selectedLines);
    s.has(i) ? s.delete(i) : s.add(i);
    setSelectedLines(s);
  };

  const toggleArc = (i) => {
    const s = new Set(selectedArcs);
    s.has(i) ? s.delete(i) : s.add(i);
    setSelectedArcs(s);
  };

  // Arc generation (all arcs, fixed syntax)
  const arcs = [];
  circles.forEach((c) => {
    const pts = [];

    lines.forEach((l) => {
      if (l.c1 === c) pts.push(l.p1);
      if (l.c2 === c) pts.push(l.p2);
    });

    if (pts.length < 2) return;

    pts.sort((a, b) => angle(c, a) - angle(c, b));

    for (let i = 0; i < pts.length; i++) {
      let p1 = pts[i];
      let p2 = pts[(i + 1) % pts.length];

      const snap = (c, p) => {
        const a = angle(c, p);
        return {
          x: c.x + Math.cos(a) * c.r,
          y: c.y + Math.sin(a) * c.r,
        };
      };

      p1 = snap(c, p1);
      p2 = snap(c, p2);

      let a1 = angle(c, p1);
      let a2 = angle(c, p2);
      let diff = a2 - a1;

      // normalize to [0, 2π)
      if (diff < 0) diff += Math.PI * 2;

      const largeArc = diff > Math.PI ? 1 : 0;

      // forward direction
      arcs.push({ c, p1, p2, sweep: 1, large: largeArc });

      // reverse direction (complement arc)
      arcs.push({ c, p1, p2, sweep: 0, large: 1 - largeArc });
    }
  });

  const exportSVG = () => {
    const selectedL = lines.filter((_, i) => selectedLines.has(i));
    const selectedA = arcs.filter((_, i) => selectedArcs.has(i));

    const lineSVG = selectedL
      .map(
        (l) =>
          `<line x1="${l.p1.x}" y1="${l.p1.y}" x2="${l.p2.x}" y2="${l.p2.y}" stroke="black" />`
      )
      .join("\n");

    const arcSVG = selectedA
      .map((a) => {
        const r = a.c.r;
        return `<path d="M ${a.p1.x} ${a.p1.y} A ${r} ${r} 0 ${a.large} ${a.sweep} ${a.p2.x} ${a.p2.y}" stroke="black" fill="none"/>`;
      })
      .join("\n");

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500">\n${lineSVG}\n${arcSVG}\n</svg>`;

    setSvgText(svg);
  };

  return (
    <div className="p-4">
      <Card>
        <CardContent>
          <div className="flex gap-2 mb-3">
            <Button onClick={() => setMode("circle")}>Circle</Button>
            <Button onClick={() => setMode("line")}>Line</Button>
            <Button onClick={() => setMode("export")}>Select Contour</Button>
            <Button onClick={exportSVG}>Export Path</Button>
          </div>

          <svg
            ref={svgRef}
            width={800}
            height={500}
            className="border"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
          >
            {circles.map((c, i) => (
              <circle key={i} cx={c.x} cy={c.y} r={c.r} stroke="black" fill="none" />
            ))}

            {previewCircle && (
              <circle cx={previewCircle.x} cy={previewCircle.y} r={previewCircle.r} stroke="gray" fill="none" strokeDasharray="4" />
            )}

            {lines.map((l, i) => (
              <g key={i}>
                <line
                  x1={l.p1.x}
                  y1={l.p1.y}
                  x2={l.p2.x}
                  y2={l.p2.y}
                  stroke="transparent"
                  strokeWidth={14}
                  onClick={() => mode === "export" && toggleLine(i)}
                />
                <line
                  x1={l.p1.x}
                  y1={l.p1.y}
                  x2={l.p2.x}
                  y2={l.p2.y}
                  stroke={selectedLines.has(i) ? "blue" : "red"}
                  strokeWidth={2}
                />
              </g>
            ))}

            {arcs.map((a, i) => (
              <g key={i}>
                <path
                  d={`M ${a.p1.x} ${a.p1.y} A ${a.c.r} ${a.c.r} 0 ${a.large} ${a.sweep} ${a.p2.x} ${a.p2.y}`}
                  stroke="transparent"
                  strokeWidth={14}
                  fill="none"
                  onClick={() => mode === "export" && toggleArc(i)}
                />
                <path
                  d={`M ${a.p1.x} ${a.p1.y} A ${a.c.r} ${a.c.r} 0 ${a.large} ${a.sweep} ${a.p2.x} ${a.p2.y}`}
                  stroke={selectedArcs.has(i) ? "blue" : "red"}
                  strokeWidth={2}
                  fill="none"
                />
              </g>
            ))}
          </svg>

          {svgText && (
            <textarea
              className="w-full mt-4 p-2 border text-xs"
              rows={8}
              value={svgText}
              readOnly
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
