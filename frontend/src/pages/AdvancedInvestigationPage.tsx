import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import type { InvestigationDetail } from '../types/trace';
import { StatusBadge } from '../components/StatusBadge';
import { EvidenceGraphCanvas } from '../components/EvidenceGraphCanvas';

export const AdvancedInvestigationPage: React.FC = () => {
  const { caseId = '' } = useParams();
  const [data, setData] = useState<InvestigationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getInvestigation(caseId)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [caseId]);

  if (loading) {
    return (
      <div className="bg-surface text-on-surface min-h-screen flex items-center justify-center">
        <span className="font-body text-body-md text-on-surface-variant">Loading investigation workspace...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-surface text-on-surface min-h-screen p-gutter-xl">
        <div className="max-w-3xl mx-auto bg-error-container border border-error rounded-lg p-gutter-lg text-on-error-container">
          {error || 'Investigation not found'}
        </div>
      </div>
    );
  }

  const confirmedAttrs = data.report.public_dna.filter((a) => a.value !== 'unknown');
  const unknownAttrs = data.report.public_dna.filter((a) => a.value === 'unknown');

  return (
    <div className="bg-surface text-on-surface font-body min-h-screen flex flex-col">
      {/* Contextual Header matching 8._advanced_investigation_workspace/code.html */}
      <header className="sticky top-0 z-30 bg-surface border-b border-outline">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl h-16 flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <Link
              to={`/cases/${data.id}`}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 rounded bg-surface-container border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-lg"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_back
              </span>
              <span>Back to My Investigation</span>
            </Link>
            <div className="hidden sm:flex flex-col">
              <h1 className="font-headline text-title-lg text-on-surface">
                Advanced Investigation Workspace
              </h1>
              <span className="font-mono text-mono-md text-on-surface-variant">
                Case {data.case_code} · {data.report.title}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <StatusBadge variant="secondary">Deduction Engine Active</StatusBadge>
          </div>
        </div>
      </header>

      {/* Three-Panel Desktop Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left Panel: Case File */}
        <aside className="lg:col-span-3 bg-surface-container-low border border-outline rounded-lg p-gutter-md flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-sm text-on-surface">Case File</h2>

          <div className="flex flex-col gap-gutter-xs pb-gutter-sm border-b border-outline-variant">
            <span className="font-label text-label-md text-on-surface-variant">
              Unique Item Details (Item DNA)
            </span>
            <p className="font-body text-body-sm text-on-surface">{data.report.description}</p>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-primary">Confirmed &amp; Observed Attributes</span>
            <ul className="flex flex-col gap-1 text-body-sm text-on-surface">
              {confirmedAttrs.map((a) => (
                <li key={a.attribute_name}>
                  • <span className="capitalize text-on-surface-variant">{a.attribute_name.replace(/_/g, ' ')}:</span>{' '}
                  {a.value}
                </li>
              ))}
              <li>• Zone: {data.report.campus_zone}</li>
            </ul>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-warning">Unknown Attributes</span>
            <ul className="flex flex-col gap-1 text-body-sm text-on-surface-variant">
              {unknownAttrs.length > 0 ? (
                unknownAttrs.slice(0, 6).map((a) => (
                  <li key={a.attribute_name} className="capitalize">
                    • {a.attribute_name.replace(/_/g, ' ')}
                  </li>
                ))
              ) : (
                <li>• No remaining unknown attributes</li>
              )}
            </ul>
          </div>

          <div className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-outline-variant">
            <span className="font-label text-label-md text-on-surface-variant">Evidence Sources</span>
            <span className="font-body text-body-sm text-on-surface">
              User report, {data.candidates.length} candidate reports, {data.question_history.length} clue responses
            </span>
            <span className="font-body text-body-sm text-on-surface-variant mt-1">
              Note: Item DNA summarizes observed attributes, not a unique physical fingerprint.
            </span>
          </div>
        </aside>

        {/* Centre Panel: Evidence Graph (React Flow) */}
        <EvidenceGraphCanvas nodesData={data.graph.nodes} edgesData={data.graph.edges} />

        {/* Right Panel: How AI Is Investigating */}
        <aside className="lg:col-span-3 bg-surface-container-low border border-outline rounded-lg p-gutter-md flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-sm text-on-surface">How AI Is Investigating</h2>

          <div className="flex flex-col gap-gutter-sm">
            <div className="bg-surface-container border border-outline rounded p-gutter-sm flex flex-col gap-1">
              <span className="font-label text-label-md text-primary">Identity Agent</span>
              <p className="font-body text-body-sm text-on-surface-variant">
                {data.agent_assessments.identity}
              </p>
            </div>
            <div className="bg-surface-container border border-outline rounded p-gutter-sm flex flex-col gap-1">
              <span className="font-label text-label-md text-primary">Detective Agent</span>
              <p className="font-body text-body-sm text-on-surface-variant">
                {data.agent_assessments.detective}
              </p>
            </div>
            <div className="bg-surface-container border border-outline rounded p-gutter-sm flex flex-col gap-1">
              <span className="font-label text-label-md text-error">Skeptic Agent</span>
              <p className="font-body text-body-sm text-on-surface-variant">
                {data.agent_assessments.skeptic}
              </p>
            </div>
            <div className="bg-surface-container border border-outline rounded p-gutter-sm flex flex-col gap-1">
              <span className="font-label text-label-md text-warning">Clue Discovery Agent</span>
              <p className="font-body text-body-sm text-on-surface-variant">
                {data.agent_assessments.clue_discovery}
              </p>
            </div>
            <div className="bg-surface-container border border-outline rounded p-gutter-sm flex flex-col gap-1">
              <span className="font-label text-label-md text-secondary">Verification Agent</span>
              <p className="font-body text-body-sm text-on-surface-variant">
                {data.agent_assessments.verification}
              </p>
            </div>
          </div>

          <details className="pt-gutter-sm border-t border-outline-variant" open>
            <summary className="font-label text-label-md text-secondary cursor-pointer">
              Technical Analysis: Information Gain
            </summary>
            <div className="pt-gutter-sm flex flex-col gap-gutter-xs text-body-sm text-on-surface-variant">
              <div className="flex items-center justify-between">
                <span>Current Entropy H(C)</span>
                <span className="font-mono text-on-surface">
                  {data.deduction_metrics.entropy_bits.toFixed(3)} bits
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>No-match hypothesis</span>
                <span className="font-mono text-on-surface">
                  {Math.round(data.deduction_metrics.unknown_hypothesis_weight * 100)}%
                </span>
              </div>
              {data.deduction_metrics.ranked_questions.slice(0, 3).map((q, idx) => (
                <div key={q.attribute_key} className="pt-1 flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="capitalize">
                      #{idx + 1} {q.attribute_key.replace(/_/g, ' ')}
                    </span>
                    <span className="font-mono text-primary">IG {q.information_gain.toFixed(3)}</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${Math.min(100, Math.round(q.information_gain * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
              <p className="text-[11px] text-on-surface-variant pt-1">
                Uncalibrated heuristic weights for question selection only; not calibrated probabilities.
              </p>
            </div>
          </details>
        </aside>
      </main>
    </div>
  );
};
