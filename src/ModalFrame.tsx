// AB#PAM-14, U-01 G-PRD-22 (AC11, AC12): the shared modal frame for dialogs. It draws the dark overlay over the page, the white
// dialog, the navy bold title with a rule under it and a × close link at the top right. The body and the footer (the secondary
// action at the left, the navy primary action at the right, above a rule; see .modal-footer in layout.ts) are passed as children.

import type { ReactNode } from 'react';

export interface ModalFrameProps {
  // The id of the title, which the dialog names itself by.
  titleId: string;
  title: string;
  // Where the × close link goes (back to the page the dialog was opened from).
  closeHref: string;
  children: ReactNode;
}

export function ModalFrame({ titleId, title, closeHref, children }: ModalFrameProps) {
  return (
    <div className="modal-overlay">
      <section role="dialog" aria-modal="true" aria-labelledby={titleId} className="modal-dialog">
        <header className="modal-header">
          <h1 id={titleId} className="modal-title">
            {title}
          </h1>
          <a href={closeHref} className="modal-close" aria-label="Close" title="Close">
            <span aria-hidden="true">{'×'}</span>
          </a>
        </header>
        {children}
      </section>
    </div>
  );
}
