import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Node,
  type Edge,
  MarkerType,
  Handle,
  Position,
} from '@xyflow/react';
import { AlertTriangle, CheckCircle2, HelpCircle, Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { CandidateMatch, GraphEdgeData, GraphNodeData, ReportSummary } from '../types/trace';
import { FALLBACK_ITEM_SVG } from './ItemCard';

interface LivingCanvasProps {
  investigationId: string;
  primaryReport: ReportSummary;
  candidates: CandidateMatch[];
  nodesData: GraphNodeData[];
  edgesData: GraphEdgeData[];
  onVerifyCandidate?: (candidateReportId: string) => void;
}

interface RichNodeData extends GraphNodeData {
  imageUrl?: string | null;
  selected?: boolean;
}

const LivingNode: React.FC<{ data: RichNodeData }> = ({ data }) => {
  const isLost = data.node_type === 'lost_item';
  const isClue = data.node_type === 'missing_clue';

  const borderStyle = isLost
    ? 'border-2 border-signal bg-obsidian-elevated'
    : isClue
      ? 'border border-dashed border-stone-dark/60 bg-obsidian'
      : data.selected
        ? 'border-2 border-signal bg-obsidian-elevated ring-2 ring-signal/40'
        : data.status === 'strong'
          ? 'border-2 border-recovery bg-obsidian-elevated'
          : data.status === 'conflict'
            ? 'border border-danger/80 bg-obsidian-elevated opacity-75'
            : 'border border-amber bg-obsidian-elevated';

  return (
    <div className={`rounded-xl p-2.5 w-[188px] text-left transition-all duration-300 ${borderStyle}`}>
      <Handle type="target" position={Position.Top} className="!opacity-0" />
      <Handle type="target" position={Position.Left} className="!opacity-0" />

      {!isClue && (
        <div className="aspect-[16/9] w-full rounded-md overflow-hidden bg-obsidian mb-2 border border-obsidian-line">
          <img
            src={data.imageUrl || FALLBACK_ITEM_SVG}
            alt={data.label}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = FALLBACK_ITEM_SVG;
            }}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <div className="font-headline text-xs font-bold text-ivory leading-tight truncate">
        {data.label}
      </div>
      <div
        className={`font-body text-[11px] mt-0.5 truncate ${
          isLost
            ? 'text-signal'
            : data.status === 'strong'
              ? 'text-recovery'
              : data.status === 'conflict'
                ? 'text-danger'
                : 'text-stone-dark/70'
        }`}
      >
        {data.sublabel}
      </div>

      <Handle type="source" position={Position.Bottom} className="!opacity-0" />
      <Handle type="source" position={Position.Right} className="!opacity-0" />
    </div>
  );
};

const nodeTypes = { livingNode: LivingNode };

const edgeColorMap: Record<GraphEdgeData['relation'], string> = {
  supporting: '#25865A',
  contradictory: '#C92A2A',
  missing_info: '#FF5126',
  unknown: '#8A8F99',
};

const InnerLivingCanvas: React.FC<LivingCanvasProps> = ({
  investigationId,
  primaryReport,
  candidates,
  nodesData,
  edgesData,
  onVerifyCandidate,
}) => {
  const { zoomIn, zoomOut, fitView, setCenter } = useReactFlow();
  const [viewMode, setViewMode] = useState<'canvas' | 'list'>('canvas');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    candidates[0]?.candidate_report.id || null,
  );

  useEffect(() => {
    if (candidates.length > 0 && !candidates.some((c) => c.candidate_report.id === selectedCandidateId)) {
      setSelectedCandidateId(candidates[0].candidate_report.id);
    }
  }, [candidates, selectedCandidateId]);

  const rfNodes: Node[] = useMemo(() => {
    const out: Node[] = [];
    const centerNode = nodesData.find((n) => n.node_type === 'lost_item');
    if (centerNode) {
      out.push({
        id: centerNode.id,
        type: 'livingNode',
        position: { x: 260, y: 175 },
        data: { ...centerNode, imageUrl: primaryReport.image_url },
      });
    }

    // Dynamic radial positioning driven by real overall_score:
    // higher-scoring candidates sit closer to the central lost item; conflicting ones drift farther out.
    const angles = [-2.35, -0.78, 2.35, 0.78, -1.57];
    candidates.forEach((cand, idx) => {
      const n = nodesData.find((x) => x.id === cand.candidate_report.id);
      if (!n) return;
      const angle = angles[idx % angles.length];
      const radius = 210 + (1 - cand.overall_score) * 185;
      const x = 260 + Math.cos(angle) * radius;
      const y = 175 + Math.sin(angle) * (radius * 0.68);
      out.push({
        id: n.id,
        type: 'livingNode',
        position: { x, y },
        data: {
          ...n,
          imageUrl: cand.candidate_report.image_url,
          selected: selectedCandidateId === cand.candidate_report.id,
        },
      });
    });

    // Missing clue node(s)
    const clueNodes = nodesData.filter((n) => n.node_type === 'missing_clue');
    clueNodes.forEach((cn, idx) => {
      out.push({
        id: cn.id,
        type: 'livingNode',
        position: { x: 260, y: 375 + idx * 70 },
        data: { ...cn },
      });
    });

    return out;
  }, [nodesData, candidates, primaryReport.image_url, selectedCandidateId]);

  const rfEdges: Edge[] = useMemo(
    () =>
      edgesData.map((e) => {
        const stroke = edgeColorMap[e.relation] || '#8A8F99';
        const isFocused =
          !selectedCandidateId ||
          e.target === selectedCandidateId ||
          e.source === selectedCandidateId ||
          e.target.startsWith('clue:');
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          label: e.label,
          type: 'smoothstep',
          animated: e.relation === 'missing_info' || e.target === selectedCandidateId,
          style: {
            stroke,
            strokeWidth: e.target === selectedCandidateId ? 3 : 1.75,
            opacity: isFocused ? 1 : 0.28,
            strokeDasharray: e.relation === 'supporting' ? undefined : '5 4',
          },
          labelStyle: { fill: '#D5D0C5', fontSize: 10, fontFamily: 'Manrope, sans-serif' },
          labelBgStyle: { fill: '#0D0E11', fillOpacity: 0.9 },
          markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 13, height: 13 },
        };
      }),
    [edgesData, selectedCandidateId],
  );

  const selectedCandidate = candidates.find((c) => c.candidate_report.id === selectedCandidateId) || null;

  const focusNode = (nodeId: string) => {
    const target = rfNodes.find((n) => n.id === nodeId);
    if (target) {
      setCenter(target.position.x + 94, target.position.y + 60, { zoom: 1.05, duration: 450 });
    }
  };

  return (
    <section className="bg-obsidian text-ivory border border-obsidian-line rounded-xl overflow-hidden">
      {/* Canvas Header Controls */}
      <div className="px-5 py-4 border-b border-obsidian-line flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-signal">
            Living Evidence Canvas
          </span>
          <h2 className="font-headline text-lg font-bold text-ivory">
            Select any candidate to inspect its clues
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          {viewMode === 'canvas' && (
            <>
              <button
                type="button"
                onClick={() => zoomIn()}
                aria-label="Zoom in"
                className="p-2 rounded bg-obsidian-elevated border border-obsidian-line text-ivory hover:border-stone-dark"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => zoomOut()}
                aria-label="Zoom out"
                className="p-2 rounded bg-obsidian-elevated border border-obsidian-line text-ivory hover:border-stone-dark"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => fitView({ padding: 0.22, duration: 400 })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-obsidian-elevated border border-obsidian-line text-xs font-semibold text-ivory hover:border-stone-dark"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                Fit
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setViewMode('canvas')}
            className={`px-3 py-1.5 rounded text-xs font-semibold ${
              viewMode === 'canvas'
                ? 'bg-signal text-paper'
                : 'bg-obsidian-elevated border border-obsidian-line text-stone-dark'
            }`}
          >
            Canvas
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`px-3 py-1.5 rounded text-xs font-semibold ${
              viewMode === 'list'
                ? 'bg-signal text-paper'
                : 'bg-obsidian-elevated border border-obsidian-line text-stone-dark'
            }`}
          >
            List
          </button>
        </div>
      </div>

      {/* Main Split: Interactive Canvas + Side Detail Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className={selectedCandidate ? 'lg:col-span-8' : 'lg:col-span-12'}>
          {viewMode === 'canvas' ? (
            <div className="h-[430px] sm:h-[480px] bg-obsidian relative">
              <ReactFlow
                nodes={rfNodes}
                edges={rfEdges}
                nodeTypes={nodeTypes}
                fitView
                fitViewOptions={{ padding: 0.2 }}
                proOptions={{ hideAttribution: true }}
                onNodeClick={(_, node) => {
                  if (candidates.some((c) => c.candidate_report.id === node.id)) {
                    setSelectedCandidateId(node.id);
                    focusNode(node.id);
                  }
                }}
              />
            </div>
          ) : (
            <div className="p-5 flex flex-col gap-3 max-h-[480px] overflow-y-auto">
              {candidates.map((cand) => (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => setSelectedCandidateId(cand.candidate_report.id)}
                  className={`text-left p-4 rounded-lg border flex items-center justify-between gap-4 transition-colors ${
                    selectedCandidateId === cand.candidate_report.id
                      ? 'bg-obsidian-elevated border-signal'
                      : 'bg-obsidian-elevated/50 border-obsidian-line hover:border-stone-dark/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={cand.candidate_report.image_url || FALLBACK_ITEM_SVG}
                      alt={cand.candidate_report.title}
                      className="w-16 h-12 rounded object-cover shrink-0 bg-obsidian"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-signal">
                          {cand.candidate_report.case_code}
                        </span>
                        <span className="text-xs text-stone-dark/70">{cand.status_text}</span>
                      </div>
                      <p className="font-headline text-sm font-semibold text-ivory truncate">
                        {cand.candidate_report.title}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-bold text-ivory shrink-0">
                    {Math.round(cand.overall_score * 100)}%
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Legend */}
          <div className="px-5 py-3 border-t border-obsidian-line flex flex-wrap items-center gap-5 text-xs text-stone-dark/85">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-recovery inline-block" /> Supporting Evidence
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-danger inline-block" /> Conflicting Evidence
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-signal inline-block" /> Missing Clue / Active Trail
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-[#8A8F99] inline-block" /> Unexamined
            </span>
          </div>
        </div>

        {/* Interactive Side Detail Panel */}
        {selectedCandidate && (
          <aside className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-obsidian-line bg-obsidian-elevated p-5 flex flex-col justify-between gap-5">
            <div className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-signal">
                    {selectedCandidate.candidate_report.case_code} ·{' '}
                    {Math.round(selectedCandidate.overall_score * 100)}% match score
                  </span>
                  <h3 className="font-headline text-lg font-bold text-ivory mt-0.5">
                    {selectedCandidate.candidate_report.title}
                  </h3>
                  <p className="text-xs text-stone-dark/70 mt-0.5">
                    {selectedCandidate.candidate_report.location_name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCandidateId(null)}
                  aria-label="Close candidate details"
                  className="p-1 text-stone-dark/70 hover:text-ivory"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-stone-dark/80 leading-relaxed bg-obsidian border border-obsidian-line rounded p-3">
                <strong className="text-ivory">Why it&apos;s being considered: </strong>
                {selectedCandidate.evidence.assessment}
              </p>

              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-recovery uppercase tracking-wider">
                  Supporting Evidence
                </span>
                <ul className="flex flex-col gap-1.5 text-xs text-ivory">
                  {selectedCandidate.evidence.supporting_evidence.length > 0 ? (
                    selectedCandidate.evidence.supporting_evidence.map((s, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-recovery shrink-0 mt-0.5" />
                        <span>{s}</span>
                      </li>
                    ))
                  ) : (
                    <li className="text-stone-dark/60">General category and timeframe compatibility.</li>
                  )}
                </ul>
              </div>

              {selectedCandidate.evidence.conflicting_evidence.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-danger uppercase tracking-wider">
                    Conflicting Details
                  </span>
                  <ul className="flex flex-col gap-1.5 text-xs text-ivory">
                    {selectedCandidate.evidence.conflicting_evidence.map((c, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 text-danger shrink-0 mt-0.5" />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedCandidate.evidence.missing_information.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-signal uppercase tracking-wider">
                    Unexamined / Missing
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedCandidate.evidence.missing_information.map((m) => (
                      <span
                        key={m}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-obsidian border border-obsidian-line text-[11px] text-stone-dark capitalize"
                      >
                        <HelpCircle className="w-3 h-3 text-signal" />
                        {m.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 pt-3 border-t border-obsidian-line">
              {onVerifyCandidate && (
                <button
                  type="button"
                  onClick={() => onVerifyCandidate(selectedCandidate.candidate_report.id)}
                  className="w-full py-2.5 rounded-full bg-signal text-paper text-xs font-semibold hover:opacity-90"
                >
                  Claim &amp; Verify Ownership
                </button>
              )}
              <Link
                to={`/cases/${investigationId}/matches/${selectedCandidate.candidate_report.id}`}
                className="w-full py-2 rounded-full bg-obsidian border border-obsidian-line text-center text-xs font-semibold text-ivory hover:border-stone-dark"
              >
                Full Match Comparison
              </Link>
            </div>
          </aside>
        )}
      </div>
    </section>
  );
};

export const LivingInvestigationCanvas: React.FC<LivingCanvasProps> = (props) => (
  <ReactFlowProvider>
    <InnerLivingCanvas {...props} />
  </ReactFlowProvider>
);
