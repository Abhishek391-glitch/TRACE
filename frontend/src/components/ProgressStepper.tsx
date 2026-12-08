import React from 'react';

export interface StepItem {
  number: number;
  label: string;
  icon?: string;
}

interface ProgressStepperProps {
  steps: StepItem[];
  currentStep: number;
  completedUpTo?: number;
}

export const ProgressStepper: React.FC<ProgressStepperProps> = ({
  steps,
  currentStep,
  completedUpTo = currentStep - 1,
}) => {
  return (
    <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md">
      <ol className="grid grid-cols-2 md:grid-cols-4 gap-gutter-sm">
        {steps.map((step) => {
          const isActive = step.number === currentStep;
          const isCompleted = step.number <= completedUpTo;
          if (isActive) {
            return (
              <li
                key={step.number}
                className="flex items-center gap-gutter-sm p-2 rounded bg-primary-container text-on-primary-container"
              >
                <span className="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center font-label text-label-md shrink-0">
                  {step.icon ? (
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      {step.icon}
                    </span>
                  ) : (
                    step.number
                  )}
                </span>
                <span className="font-label text-label-md">{step.label}</span>
              </li>
            );
          }
          if (isCompleted) {
            return (
              <li key={step.number} className="flex items-center gap-gutter-sm p-2 rounded text-primary">
                <span className="w-6 h-6 rounded-full bg-primary-container border border-primary flex items-center justify-center font-label text-label-md shrink-0">
                  {step.icon ? (
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      {step.icon}
                    </span>
                  ) : (
                    step.number
                  )}
                </span>
                <span className="font-label text-label-md">{step.label}</span>
              </li>
            );
          }
          return (
            <li
              key={step.number}
              className="flex items-center gap-gutter-sm p-2 rounded text-on-surface-variant"
            >
              <span className="w-6 h-6 rounded-full bg-surface-container border border-outline flex items-center justify-center font-label text-label-md shrink-0">
                {step.icon ? (
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    {step.icon}
                  </span>
                ) : (
                  step.number
                )}
              </span>
              <span className="font-label text-label-md">{step.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
};
