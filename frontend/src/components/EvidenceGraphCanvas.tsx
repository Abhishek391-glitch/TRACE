import React, { useMemo, useState } from 'react';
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
import type { GraphEdgeData, GraphNodeData } from '../types/trace';

interface EvidenceGraphCanvasProps {
  nodesData: GraphNodeData[];
  edgesData: GraphEdgeData[];
}

const TraceNode: React.FC<{ data: GraphNodeData & { selected?: boolean } }> = ({ data }) => {
  const borderClass =
    data.node_type === 'lost_item'
      ? 'bg-primary-container border-2 border-primary text-on-primary-container'
      : data.node_type === 'missing_clue'
        ? 'bg-surface-container-low border border-dashed border-on-surface-variant text-on-surface'
        : data.status === 'strong'
          ? 'bg-surface-container border-2 border-primary text-on-surface'
          : data.status === 'conflict'
            ? 'bg-surface-container border-2 border-error text-on-surface'
            : 'bg-surface-container border-2 border-warning text-on-surface';

  const subClass =
    data.node_type === 'lost_item'
      ? 'text-on-surface'
      : data.node_type === 'missing_clue'
        ? 'text-on-surface-variant'
        : data.status === 'strong'
          ? 'text-primary'
          : data.status === 'conflict'
            ? 'text-error'
            : 'text-warning';

  return (
    <div className={`px-3.5 py-2.5 rounded-md min-w-[175px] max-w-[210px] text-center ${borderClass}`}>
      <Handle type="target" position={Position.Top} className="!opacity-0" />
      <Handle type="target" position={Position.Left} className="!opacity-0" />
      <div className="font-title text-body-md font-semibold leading-tight">{data.label}</div>
      <div className={`font-body text-body-sm mt-0.5 ${subClass}`}>{data.sublabel}</div>
      <Handle type="source" position={Position.Bottom} className="!opacity-0" />
      <Handle type="source" position={Position.Right} className="!opacity-0" />
    </div>
  );
};

const nodeTypes = { traceNode: TraceNode };

const edgeColorMap: Record<GraphEdgeData['relation'], string> = {
  supporting: '#2DD4BF',
  contradictory: '#F87171',
  missing_info: '#F59E0B',
  unknown: '#94A3B8',
};

const InnerGraph: React.FC<EvidenceGraphCanvasProps> = ({ nodesData, edgesData }) => {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const [viewMode, setViewMode] = useState<'graph' | 'list'>('graph');
  const [selectedNode, setSelectedNode] = useState<GraphNodeData | null>(null);

  const rfNodes: Node[] = useMemo(() => {
    const center = nodesData.find((n) => n.node_type === 'lost_item');
    const others = nodesData.filter((n) => n.node_type !== 'lost_item');

    const positioned: Node[] = [];
    if (center) {
      positioned.push({
        id: center.id,
        type: 'traceNode',
        position: { x: 205, y: 155 },
        data: { ...center },
      });
    }

    const presets = [
      { x: 20, y: 20 },
      { x: 390, y: 20 },
      { x: 20, y: 285 },
      { x: 390, y: 285 },
      { x: 205, y: 0 },
      { x: 205, y: 315 },
    ];

    others.forEach((node, idx) => {
      const pos = presets[idx] || {
        x: 30 + (idx % 2) * 350,
        y: 20 + Math.floor(idx / 2) * 140,
      };
      positioned.push({
        id: node.id,
        type: 'traceNode',
        position: pos,
        data: { ...node },
      });
    });

    return positioned;
  }, [nodesData]);

  const rfEdges: Edge[] = useMemo(
    () =>
      edgesData.map((e) => {
        const stroke = edgeColorMap[e.relation] || '#94A3B8';
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          label: e.label,
          type: 'smoothstep',
          animated: e.relation === 'missing_info',
          style: {
            stroke,
            strokeWidth: e.relation === 'supporting' ? 2.5 : 2,
            strokeDasharray: e.relation === 'supporting' ? undefined : '5 4',
          },
          labelStyle: { fill: '#94A3B8', fontSize: 11, fontFamily: 'Inter, sans-serif' },
          labelBgStyle: { fill: '#0A1019', fillOpacity: 0.9 },
          markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 14, height: 14 },
        };
      }),
    [edgesData],
  );

  return (
    <section className="lg:col-span-6 bg-surface-container-low border border-outline rounded-lg p-gutter-md flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <h2 className="font-headline text-headline-sm text-on-surface">Evidence Graph</h2>
        <div className="flex items-center gap-gutter-xs">
          <button
            type="button"
            onClick={() => zoomIn()}
            className="px-gutter-sm py-1.5 rounded bg-surface-container border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-md"
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => zoomOut()}
            className="px-gutter-sm py-1.5 rounded bg-surface-container border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-md"
            aria-label="Zoom out"
          >
            -
          </button>
          <button
            type="button"
            onClick={() => fitView({ padding: 0.2 })}
            className="px-gutter-sm py-1.5 rounded bg-surface-container border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-md"
          >
            Fit View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('graph')}
            className={`px-gutter-sm py-1.5 rounded font-label text-label-md ${
              viewMode === 'graph'
                ? 'bg-primary-container text-on-primary-container'
                : 'bg-surface-container border border-outline text-on-surface-variant'
            }`}
          >
            Graph
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`px-gutter-sm py-1.5 rounded font-label text-label-md ${
              viewMode === 'list'
                ? 'bg-primary-container text-on-primary-container'
                : 'bg-surface-container border border-outline text-on-surface-variant'
            }`}
          >
            List
          </button>
        </div>
      </div>

      {viewMode === 'graph' ? (
        <div className="bg-surface border border-outline rounded-md h-[380px] overflow-hidden">
          <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.22 }}
            proOptions={{ hideAttribution: true }}
            onNodeClick={(_, node) => {
              const found = nodesData.find((n) => n.id === node.id) || null;
              setSelectedNode(found);
            }}
          />
        </div>
      ) : (
        <div className="bg-surface border border-outline rounded-md p-gutter-md flex flex-col gap-gutter-sm max-h-[380px] overflow-y-auto">
          {edgesData.map((edge) => {
            const source = nodesData.find((n) => n.id === edge.source);
            const target = nodesData.find((n) => n.id === edge.target);
            const dotColor =
              edge.relation === 'supporting'
                ? 'bg-primary'
                : edge.relation === 'contradictory'
                  ? 'bg-error'
                  : edge.relation === 'missing_info'
                    ? 'bg-warning'
                    : 'bg-on-surface-variant';
            return (
              <div
                key={edge.id}
                className="bg-surface-container border border-outline rounded p-gutter-sm flex items-center justify-between gap-gutter-sm"
              >
                <div className="flex items-center gap-gutter-sm">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotColor}`} />
                  <div className="flex flex-col">
                    <span className="font-title text-body-md text-on-surface">
                      {source?.label} → {target?.label}
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant">{edge.label}</span>
                  </div>
                </div>
                <span className="font-mono text-label-sm text-on-surface-variant capitalize">
                  {edge.relation.replace('_', ' ')}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {selectedNode && (
        <div className="bg-surface-container border border-outline rounded-md p-gutter-sm flex items-center justify-between gap-gutter-sm">
          <div className="flex flex-col">
            <span className="font-label text-label-md text-primary">{selectedNode.label}</span>
            <span className="font-body text-body-sm text-on-surface-variant">{selectedNode.sublabel}</span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedNode(null)}
            className="text-body-sm text-on-surface-variant hover:text-on-surface px-2 py-1"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs text-body-sm">
        <div className="flex items-center gap-gutter-xs">
          <span className="w-4 h-0.5 bg-primary inline-block" />
          <span className="text-on-surface">Supporting Evidence</span>
        </div>
        <div className="flex items-center gap-gutter-xs">
          <span className="w-4 h-0.5 bg-error inline-block" />
          <span className="text-on-surface">Contradictory Evidence</span>
        </div>
        <div className="flex items-center gap-gutter-xs">
          <span className="w-4 h-0.5 bg-warning inline-block" />
          <span className="text-on-surface">Missing Information</span>
        </div>
        <div className="flex items-center gap-gutter-xs">
          <span className="w-4 h-0.5 bg-on-surface-variant inline-block" />
          <span className="text-on-surface-variant">Unknown Evidence</span>
        </div>
      </div>
    </section>
  );
};

export const EvidenceGraphCanvas: React.FC<EvidenceGraphCanvasProps> = (props) => (
  <ReactFlowProvider>
    <InnerGraph {...props} />
  </ReactFlowProvider>
);
