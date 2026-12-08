import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, History } from 'lucide-react';
import { api } from '../api/client';
import type { InvestigationDetail } from '../types/trace';
import { LivingInvestigationCanvas } from '../components/LivingInvestigationCanvas';
import { InvestigationReplay } from '../components/InvestigationReplay';
import { StatusBadge } from '../components/StatusBadge';

export const AdvancedInvestigationPage: React.FC = () => {
  const { caseId = '' } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<InvestigationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showReplay, setShowReplay] = useState(false);

  useEffect(() => {
    api
      .getInvestigation(caseId)
      .then(setData)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [caseId]);

  if (loading) {
    return (
      <div className="bg-obsidian text-ivory min-h-screen flex items-center justify-center text-sm">
        Loading forensic workspace...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-obsidian text-ivory min-h-screen p-8">
        <div className="max-w-3xl mx-auto bg-danger-soft text-danger p-6 rounded-lg">
          {error || 'Investigation not found'}
        </div>
      </div>
    );
  }

  const knownAttrs = data.report.public_dna.filter((a) => a.value !== 'unknown');
  const unknownAttrs = data.report.public_dna.filter((a) => a.value === 'unknown');

  return (
    <div className="bg-obsidian text-ivory font-body min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-obsidian/95 backdrop-blur-sm border-b border-obsidian-line">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              to={`/cases/${data.id}`}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-obsidian-elevated border border-obsidian-line text-ivory hover:border-signal text-xs font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Investigation</span>
            </Link>
            <div className="hidden sm:block">
              <h1 className="font-headline text-base font-bold text-ivory">
                Forensic Investigation Workspace
              </h1>
              <span className="font-mono text-xs text-stone-dark/70">
                {data.case_code} · {data.report.title}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            {data.activity.length > 0 && (
              <button
                type="button"
                onClick={() => setShowReplay(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-obsidian-elevated border border-obsidian-line text-ivory hover:border-signal text-xs font-semibold"
              >
                <History className="w-3.5 h-3.5 text-signal" />
                <span>Replay Investigation</span>
              </button>
            )}
            <StatusBadge variant="signal">Deduction Engine Active</StatusBadge>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Digital Item DNA */}
        <aside className="lg:col-span-3 bg-obsidian-elevated border border-obsidian-line rounded-xl p-5 flex flex-col gap-5">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-signal">
              Digital Item DNA
            </span>
            <h2 className="font-headline text-lg font-bold text-ivory mt-0.5">Case File</h2>
            <p className="text-xs text-stone-dark/80 mt-2 leading-relaxed">{data.report.description}</p>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-recovery">Observed Attributes</span>
            <ul className="flex flex-col gap-1 text-xs text-ivory">
              {knownAttrs.map((a) => (
                <li key={a.attribute_name}>
                  • <span className="capitalize text-stone-dark/70">{a.attribute_name.replace(/_/g, ' ')}:</span>{' '}
                  {a.value}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-amber">Unknown Attributes</span>
            <ul className="flex flex-col gap-1 text-xs text-stone-dark/65">
              {unknownAttrs.slice(0, 6).map((a) => (
                <li key={a.attribute_name} className="capitalize">
                  • {a.attribute_name.replace(/_/g, ' ')}
                </li>
              ))}
            </ul>
          </div>

          <p className="text-[11px] text-stone-dark/60 pt-3 border-t border-obsidian-line">
            Item DNA structures observed traits rather than claiming a unique physical fingerprint.
          </p>
        </aside>

        {/* Center: Living Investigation Canvas */}
        <div className="lg:col-span-9 flex flex-col gap-6">
          <LivingInvestigationCanvas
            investigationId={data.id}
            primaryReport={data.report}
            candidates={data.candidates}
            nodesData={data.graph.nodes}
            edgesData={data.graph.edges}
            onVerifyCandidate={async (cid) => {
              const claim = await api.initiateVerification(data.id, cid);
              navigate(`/cases/${data.id}/verify/${claim.id}`);
            }}
          />

          {/* Bottom Technical Agents + Entropy Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-obsidian-elevated border border-obsidian-line rounded-xl p-4">
              <span className="font-mono text-[11px] text-signal">Detective Agent</span>
              <p className="text-xs text-stone-dark/85 mt-1">{data.agent_assessments.detective}</p>
            </div>
            <div className="bg-obsidian-elevated border border-obsidian-line rounded-xl p-4">
              <span className="font-mono text-[11px] text-danger">Skeptic Agent</span>
              <p className="text-xs text-stone-dark/85 mt-1">{data.agent_assessments.skeptic}</p>
            </div>
            <div className="bg-obsidian-elevated border border-obsidian-line rounded-xl p-4">
              <span className="font-mono text-[11px] text-recovery">Entropy &amp; Deduction</span>
              <p className="text-xs text-stone-dark/85 mt-1">
                H(C) = {data.deduction_metrics.entropy_bits.toFixed(3)} bits ·{' '}
                {data.agent_assessments.clue_discovery}
              </p>
            </div>
          </div>
        </div>
      </main>

      {showReplay && (
        <InvestigationReplay
          caseCode={data.case_code}
          events={data.activity}
          onClose={() => setShowReplay(false)}
        />
      )}
    </div>
  );
};
