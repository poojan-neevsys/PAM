import { isContactEditEnabled } from './featureFlags';

export interface ContactActionsProps {
  onAddRecipientContact?: () => void;
  onEditContact?: () => void;
  // AB#PAM-12, criterion 4: id of the grid form the buttons submit, so they can sit outside that form (top right of the page).
  formId?: string;
}

// ST-001 AC1/AC2: visibility derives only from the pam.feature.contactEdit switch.
// Inside a GET form the buttons choose the page mode without client scripts.
export function ContactActions({
  onAddRecipientContact,
  onEditContact,
  formId,
}: ContactActionsProps = {}) {
  if (!isContactEditEnabled()) return null;
  return (
    <div role="group" aria-label="Contact actions">
      <button type="submit" form={formId} name="mode" value="add" onClick={onAddRecipientContact}>
        Add Recipient Contact
      </button>
      <button type="submit" form={formId} className="btn-secondary" name="mode" value="edit" onClick={onEditContact}>
        Edit Contact
      </button>
    </div>
  );
}
