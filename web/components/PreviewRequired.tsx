import type { ReactNode } from 'react';
import { Empty, Panel } from './ui';

/** Shown on design-preview pages when the example workspace is off. */
export function PreviewRequired({
  title,
  children,
  onPreview,
}: {
  title: string;
  children: ReactNode;
  onPreview: () => void;
}) {
  return (
    <Panel>
      <Empty title={title} onPreview={onPreview}>
        {children}
      </Empty>
    </Panel>
  );
}

export type PreviewProps = {
  preview: boolean;
  onPreview: () => void;
  range: string;
  environment: string;
};
