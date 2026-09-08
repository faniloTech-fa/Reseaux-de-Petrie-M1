import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

/*
|--------------------------------------------------------------------------
| CONFIGURATION DU RÉSEAU
|--------------------------------------------------------------------------
*/

const INITIAL_VEHICLES = 6;

// Coordonnées ajustées pour des transitions horizontales
const INITIAL_PLACES = [
  { id: "P1", name: "Véhicules en attente", shortName: "Attente", type: "vehicle", x: 680, y: 90 },
  { id: "P2", name: "Vidange en cours", shortName: "Vidange", type: "vehicle", x: 680, y: 240 },
  { id: "P3", name: "Changement des plaquettes", shortName: "Plaquettes", type: "vehicle", x: 680, y: 390 },
  { id: "P4", name: "Contrôle / changement des bougies", shortName: "Bougies", type: "vehicle", x: 680, y: 540 },
  { id: "P5", name: "Poste 1 disponible", shortName: "Poste 1", type: "resource", x: 380, y: 240 },
  { id: "P6", name: "Poste 2 disponible", shortName: "Poste 2", type: "resource", x: 380, y: 390 },
  { id: "P7", name: "Poste 3 disponible", shortName: "Poste 3", type: "resource", x: 380, y: 540 },
  { id: "P8", name: "Véhicules sortis", shortName: "Sortie", type: "vehicle", x: 680, y: 690 },
];

const INITIAL_TRANSITIONS = [
  { id: "T1", name: "Début de la vidange", shortName: "Début vidange", x: 680, y: 165 },
  { id: "T2", name: "Fin vidange → transfert poste 2", shortName: "Fin de vidange et transfert vers le poste 2", x: 680, y: 315 },
  { id: "T3", name: "Fin plaquettes → transfert poste 3", shortName: "Fin du changement des plaquettes et transfert vers le poste 3", x: 680, y: 465 },
  { id: "T4", name: "Fin contrôle / bougies → sortie", shortName: "Fin du changement des bougies et sortie du garage", x: 680, y: 615 },
];

const ARCS = [
  { from: "P1", to: "T1", fromType: "place", toType: "transition" },
  { from: "T1", to: "P2", fromType: "transition", toType: "place" },
  { from: "P2", to: "T2", fromType: "place", toType: "transition" },
  { from: "T2", to: "P3", fromType: "transition", toType: "place" },
  { from: "P3", to: "T3", fromType: "place", toType: "transition" },
  { from: "T3", to: "P4", fromType: "transition", toType: "place" },
  { from: "P4", to: "T4", fromType: "place", toType: "transition" },
  { from: "T4", to: "P8", fromType: "transition", toType: "place" },
  { from: "P5", to: "T1", fromType: "place", toType: "transition", resource: true },
  { from: "T2", to: "P5", fromType: "transition", toType: "place", resource: true },
  { from: "P6", to: "T2", fromType: "place", toType: "transition", resource: true },
  { from: "T3", to: "P6", fromType: "transition", toType: "place", resource: true },
  { from: "P7", to: "T3", fromType: "place", toType: "transition", resource: true },
  { from: "T4", to: "P7", fromType: "transition", toType: "place", resource: true },
];

const TRANSITION_RULES = {
  T1: { inputs: ["P1", "P5"], outputs: ["P2"] },
  T2: { inputs: ["P2", "P6"], outputs: ["P3", "P5"] },
  T3: { inputs: ["P3", "P7"], outputs: ["P4", "P6"] },
  T4: { inputs: ["P4"], outputs: ["P8", "P7"] },
};

function createInitialMarking(vehicleCount) {
  return {
    P1: vehicleCount,
    P2: 0,
    P3: 0,
    P4: 0,
    P5: 1,
    P6: 1,
    P7: 1,
    P8: 0,
  };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function Place({ place, marking, selected, onMouseDown, onClick }) {
  const count = marking[place.id] ?? 0;
  const isResource = place.type === "resource";

  return (
    <g
      className={`place-group ${selected ? "selected" : ""}`}
      onMouseDown={(event) => onMouseDown(event, "place", place.id)}
      onClick={(event) => onClick(event, place)}
    >
      <circle cx={place.x + 3} cy={place.y + 4} r="32" className="place-shadow" />
      <circle cx={place.x} cy={place.y} r="31" className={`place-circle ${isResource ? "resource-place" : "vehicle-place"}`} />
      <circle cx={place.x} cy={place.y} r="25" className="place-inner" />

      <text x={place.x} y={place.y - 48} textAnchor="middle" className="node-id" pointerEvents="none">
        {place.id}
      </text>

      {count > 0 && !isResource && <TokenStack x={place.x} y={place.y} count={count} />}
      {isResource && count > 0 && <circle cx={place.x} cy={place.y} r="8" className="resource-token" />}

      <text x={place.x} y={place.y + 4} textAnchor="middle" className="token-count" pointerEvents="none">
        {count}
      </text>

      <text x={place.x} y={place.y + 54} textAnchor="middle" className="node-name" pointerEvents="none">
        {place.shortName}
      </text>
    </g>
  );
}

function TokenStack({ x, y, count }) {
  const visible = Math.min(count, 6);
  const positions = [
    [-14, -10],
    [14, -10],
    [0, 0],
    [-14, 12],
    [14, 12],
    [0, 22],
  ];

  return (
    <g>
      {positions.slice(0, visible).map(([dx, dy], index) => (
        <g key={index} transform={`translate(${x + dx}, ${y + dy})`}>
          <circle r="7" className="vehicle-token" />
          <path d="M -3 -1 L 0 -3 L 3 -1 L 3 3 L -3 3 Z" className="token-car" />
        </g>
      ))}
      {count > 6 && (
        <text x={x} y={y + 28} textAnchor="middle" className="more-token">
          +{count - 6}
        </text>
      )}
    </g>
  );
}

// Transition modifiée : rectangle horizontal
function Transition({ transition, enabled, running, onMouseDown, onClick }) {
  return (
    <g
      className={`transition-group ${enabled ? "enabled" : "disabled"} ${running ? "running" : ""}`}
      onMouseDown={(event) => onMouseDown(event, "transition", transition.id)}
      onClick={(event) => onClick(event, transition)}
    >
      {/* Rectangle horizontal : largeur 68, hauteur 20 */}
      <rect x={transition.x - 34} y={transition.y - 10} width="68" height="20" rx="5" className="transition-rect" />
      
      <text x={transition.x} y={transition.y - 22} textAnchor="middle" className="node-id" pointerEvents="none">
        {transition.id}
      </text>
      
      {/* Label placé à droite */}
      <text x={transition.x + 42} y={transition.y + 4} className="transition-label" pointerEvents="none">
        {transition.shortName}
      </text>
      
      {/* Indicateur de statut à gauche */}
      <circle cx={transition.x - 22} cy={transition.y} r="4" className="transition-status" />
    </g>
  );
}

function getNodePosition(nodes, id) {
  return nodes.find((node) => node.id === id);
}

function getBoundaryPoint(from, to, type) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.sqrt(dx * dx + dy * dy) || 1;
  let radius = 31;
  if (type === "transition") radius = 34; // Ajusté pour le rectangle horizontal
  return {
    x: from.x + (dx / distance) * radius,
    y: from.y + (dy / distance) * radius,
  };
}

function DynamicArc({ arc, nodes }) {
  const from = getNodePosition(nodes, arc.from);
  const to = getNodePosition(nodes, arc.to);
  if (!from || !to) return null;

  const start = getBoundaryPoint(from, to, arc.fromType);
  const end = getBoundaryPoint(to, from, arc.toType);
  const dx = end.x - start.x;
  const dy = end.y - start.y;

  if (arc.resource) {
    const offset = 60;
    const length = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    const cx = (start.x + end.x) / 2 + nx * offset;
    const cy = (start.y + end.y) / 2 + ny * offset;

    return <path d={`M ${start.x} ${start.y} Q ${cx} ${cy} ${end.x} ${end.y}`} className="arc resource-arc" markerEnd="url(#arrow-resource)" />;
  }

  return <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} className="arc" markerEnd="url(#arrow-main)" />;
}

export default function App() {
  const [places, setPlaces] = useState(INITIAL_PLACES);
  const [transitions, setTransitions] = useState(INITIAL_TRANSITIONS);
  const [marking, setMarking] = useState(createInitialMarking(INITIAL_VEHICLES));
  const [vehicleCount, setVehicleCount] = useState(INITIAL_VEHICLES);
  const [selectedTransition, setSelectedTransition] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [simulationRunning, setSimulationRunning] = useState(false);
  const [animatingTransition, setAnimatingTransition] = useState(null);
  const [speed, setSpeed] = useState(1000);
  const [history, setHistory] = useState([]);
  const [dragging, setDragging] = useState(null);
  const svgRef = useRef(null);

  const nodes = useMemo(() => [...places, ...transitions], [places, transitions]);

  const canFire = useCallback(
    (transitionId) => {
      const rule = TRANSITION_RULES[transitionId];
      if (!rule) return false;
      return rule.inputs.every((placeId) => (marking[placeId] ?? 0) > 0);
    },
    [marking]
  );

  const enabledTransitions = useMemo(() => {
    return Object.keys(TRANSITION_RULES).filter((id) => canFire(id));
  }, [canFire]);

  const getSVGPoint = (event) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const viewBox = svg.viewBox.baseVal;
    return {
      x: ((event.clientX - rect.left) / rect.width) * viewBox.width,
      y: ((event.clientY - rect.top) / rect.height) * viewBox.height,
    };
  };

  const handleMouseDown = (event, type, id) => {
    event.stopPropagation();
    const point = getSVGPoint(event);
    const node = type === "place" ? places.find((item) => item.id === id) : transitions.find((item) => item.id === id);
    if (!node) return;
    setDragging({ type, id, offsetX: point.x - node.x, offsetY: point.y - node.y });
    setSelectedNode(id);
  };

  const handleMouseMove = (event) => {
    if (!dragging) return;
    const point = getSVGPoint(event);
    const newX = clamp(point.x - dragging.offsetX, 80, 1100);
    const newY = clamp(point.y - dragging.offsetY, 60, 750);

    if (dragging.type === "place") {
      setPlaces((current) => current.map((place) => (place.id === dragging.id ? { ...place, x: newX, y: newY } : place)));
    } else {
      setTransitions((current) => current.map((transition) => (transition.id === dragging.id ? { ...transition, x: newX, y: newY } : transition)));
    }
  };

  const handleMouseUp = () => setDragging(null);

  const fireTransition = useCallback(
    (transitionId) => {
      if (animatingTransition || !canFire(transitionId)) return false;
      const rule = TRANSITION_RULES[transitionId];
      setAnimatingTransition(transitionId);
      setSelectedTransition(transitionId);

      setTimeout(() => {
        setMarking((current) => {
          const next = { ...current };
          rule.inputs.forEach((placeId) => {
            next[placeId] = Math.max(0, next[placeId] - 1);
          });
          rule.outputs.forEach((placeId) => {
            next[placeId] = (next[placeId] ?? 0) + 1;
          });
          return next;
        });
        setHistory((current) => [
          { id: Date.now(), transition: transitionId, time: new Date().toLocaleTimeString("fr-FR") },
          ...current,
        ].slice(0, 15));
        setTimeout(() => setAnimatingTransition(null), 250);
      }, 350);
      return true;
    },
    [animatingTransition, canFire]
  );

  const handleTransitionClick = (event, transition) => {
    event.stopPropagation();
    if (canFire(transition.id)) fireTransition(transition.id);
  };

  const resetSimulation = () => {
    setSimulationRunning(false);
    setAnimatingTransition(null);
    setSelectedTransition(null);
    setHistory([]);
    setMarking(createInitialMarking(vehicleCount));
  };

  const changeVehicleCount = (value) => {
    const count = clamp(Number(value) || 1, 1, 50);
    setVehicleCount(count);
    setSimulationRunning(false);
    setHistory([]);
    setMarking(createInitialMarking(count));
  };

  const nextStep = useCallback(() => {
    const order = ["T1", "T2", "T3", "T4"];
    const next = order.find((id) => canFire(id));
    if (next) fireTransition(next);
  }, [canFire, fireTransition]);

  useEffect(() => {
    if (!simulationRunning) return;
    const timer = setInterval(() => {
      const order = ["T1", "T2", "T3", "T4"];
      const next = order.find((id) => canFire(id));
      if (next) fireTransition(next);
      else setSimulationRunning(false);
    }, speed);
    return () => clearInterval(timer);
  }, [simulationRunning, speed, canFire, fireTransition]);

  const markingArray = ["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8"].map((id) => marking[id] ?? 0);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">∿</div>
          <div>
            <h1>Réseau de Petri</h1>
            <p>Gestion de l'entretien des véhicules</p>
          </div>
        </div>
        <div className="topbar-right">
          <div className="system-status">
            <span className="status-dot" />
            Système opérationnel
          </div>
          <div className="model-badge">RDP</div>
        </div>
      </header>

      <main className="main-layout">
        <aside className="sidebar">
          <section className="panel">
            <div className="panel-title">
              <div>
                <h2>Simulation</h2>
                <span>Contrôle du système</span>
              </div>
              <span className="panel-icon">▶</span>
            </div>

            <label className="field-label">Nombre de véhicules</label>
            <div className="vehicle-input">
              <button onClick={() => changeVehicleCount(vehicleCount - 1)}>−</button>
              <input type="number" min="1" max="50" value={vehicleCount} onChange={(event) => changeVehicleCount(event.target.value)} />
              <button onClick={() => changeVehicleCount(vehicleCount + 1)}>+</button>
            </div>

            <div className="control-buttons">
              <button className={`primary-button ${simulationRunning ? "active" : ""}`} onClick={() => setSimulationRunning((value) => !value)}>
                {simulationRunning ? "⏸ Pause" : "▶ Démarrer"}
              </button>
              <button className="secondary-button" onClick={nextStep} disabled={!!animatingTransition}>
                ⏭ Étape suivante
              </button>
              <button className="reset-button" onClick={resetSimulation}>
                ↻ Réinitialiser
              </button>
            </div>

            <div className="speed-control">
              <div>
                <span>Vitesse</span>
                <strong>{speed <= 600 ? "Rapide" : speed <= 1000 ? "Normale" : "Lente"}</strong>
              </div>
              <input type="range" min="300" max="2000" step="100" value={2100 - speed} onChange={(event) => setSpeed(2100 - Number(event.target.value))} />
            </div>
          </section>

          <section className="panel">
            <div className="panel-title compact">
              <div>
                <h2>Marquage courant</h2>
                <span>État du réseau</span>
              </div>
              <span className="marking-symbol">M</span>
            </div>
            <div className="marking-box">M = [{markingArray.join(", ")}]</div>
          </section>

          <section className="panel">
            <div className="panel-title compact">
              <div>
                <h2>Places</h2>
                <span>État des ressources</span>
              </div>
              <span className="count-badge">8</span>
            </div>
            <div className="place-list">
              {places.map((place) => {
                const count = marking[place.id] ?? 0;
                return (
                  <div key={place.id} className="place-row">
                    <div className={`place-mini ${place.type === "resource" ? "resource" : ""}`}>{place.id}</div>
                    <div className="place-info">
                      <strong>{place.shortName}</strong>
                      <small>{place.name}</small>
                    </div>
                    <div className="place-value">{count}</div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel">
            <div className="panel-title compact">
              <div>
                <h2>Transitions</h2>
                <span>Franchissement</span>
              </div>
            </div>
            <div className="transition-list">
              {Object.keys(TRANSITION_RULES).map((id) => {
                const enabled = canFire(id);
                return (
                  <button key={id} className={`transition-row ${enabled ? "can-fire" : "cannot-fire"}`} onClick={() => fireTransition(id)} disabled={!enabled || !!animatingTransition}>
                    <span className="transition-mini">{id}</span>
                    <span>{transitions.find((t) => t.id === id)?.shortName}</span>
                    <span className="transition-state">{enabled ? "Prêt" : "Bloqué"}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="panel">
            <div className="panel-title compact">
              <div>
                <h2>Historique</h2>
                <span>Derniers franchissements</span>
              </div>
            </div>
            {history.length === 0 ? (
              <div className="empty-history">Aucune transition franchie.</div>
            ) : (
              <div className="history">
                {history.map((item) => (
                  <div key={item.id} className="history-row">
                    <span>{item.time}</span>
                    <strong>{item.transition}</strong>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>

        <section className="workspace">
          <div className="workspace-header">
            <div>
              <span className="eyebrow">MODÈLE DU SYSTÈME</span>
              <h2>Parcours d'un véhicule</h2>
              <p>Les jetons représentent les véhicules et les ressources disponibles.</p>
            </div>
            <div className="workspace-actions">
              <div className="live-badge">
                <span />
                {simulationRunning ? "Simulation active" : "Simulation en pause"}
              </div>
            </div>
          </div>

          <div className="canvas-wrapper">
            <div className="canvas-toolbar">
              <span>
                <strong>Cliquez sur une transition</strong> pour la franchir
              </span>
              <span>Glissez les éléments pour modifier le schéma</span>
            </div>

            <svg ref={svgRef} viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid meet" className="rdp-canvas" onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}>
              <defs>
                <marker id="arrow-main" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto" markerUnits="strokeWidth">
                  <path d="M0,0 L0,6 L7,3 z" className="arrow-marker" />
                </marker>
                <marker id="arrow-resource" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto" markerUnits="strokeWidth">
                  <path d="M0,0 L0,6 L7,3 z" className="resource-marker" />
                </marker>
                <filter id="shadow" x="-50%" y="-50%" width="200%" height="200%">
                  <feDropShadow dx="0" dy="3" stdDeviation="4" floodOpacity="0.12" />
                </filter>
              </defs>

              <text x="600" y="30" textAnchor="middle" className="diagram-title">
                SYSTÈME DE GESTION DES VÉHICULES
              </text>
              <text x="600" y="50" textAnchor="middle" className="diagram-subtitle">
                Réseau de Petri — Entretien en trois postes
              </text>

              {ARCS.map((arc, index) => (
                <DynamicArc key={index} arc={arc} nodes={nodes} />
              ))}

              {places.map((place) => (
                <Place key={place.id} place={place} marking={marking} selected={selectedNode === place.id} onMouseDown={handleMouseDown} onClick={(event) => {
                  event.stopPropagation();
                  setSelectedNode(place.id);
                }} />
              ))}

              {transitions.map((transition) => (
                <Transition key={transition.id} transition={transition} enabled={canFire(transition.id)} running={animatingTransition === transition.id} onMouseDown={handleMouseDown} onClick={handleTransitionClick} />
              ))}
            </svg>

            <div className="diagram-legend">
              <div>
                <span className="legend-place" />
                Place
              </div>
              <div>
                <span className="legend-transition" />
                Transition
              </div>
              <div>
                <span className="legend-token" />
                Jeton / véhicule
              </div>
              <div>
                <span className="legend-resource" />
                Ressource
              </div>
            </div>
          </div>

          <div className="workspace-footer">
            <div className="footer-stat">
              <span className="footer-icon">🚗</span>
              <div>
                <small>En circulation</small>
                <strong>{marking.P2 + marking.P3 + marking.P4}</strong>
              </div>
            </div>
            <div className="footer-stat">
              <span className="footer-icon">✓</span>
              <div>
                <small>Véhicules sortis</small>
                <strong>{marking.P8}</strong>
              </div>
            </div>
            <div className="footer-stat">
              <span className="footer-icon">⚙</span>
              <div>
                <small>Postes disponibles</small>
                <strong>{marking.P5 + marking.P6 + marking.P7} / 3</strong>
              </div>
            </div>
            <div className="footer-stat">
              <span className="footer-icon">▶</span>
              <div>
                <small>Transitions actives</small>
                <strong>{enabledTransitions.length} / 4</strong>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}