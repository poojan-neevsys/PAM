import { isContactEditEnabled } from './featureFlags';

export interface ContactActionsProps {
  onAddRecipientContact?: () => void;
  onEditContact?: () => void;
}

// ST-001 AC1/AC2: visibility derives only from the pam.feature.contactEdit switch.
// Inside a GET form the buttons choose the page mode without client scripts.
export function ContactActions({
  onAddRecipientContact,
  onEditContact,
}: ContactActionsProps = {}) {
  if (!isContactEditEnabled()) return null;
  return (
    <div role="group" aria-label="Contact actions">
      <button type="submit" name="mode" value="add" onClick={onAddRecipientContact}>
        Add Recipient Contact
      </button>
      <button type="submit" className="btn-secondary" name="mode" value="edit" onClick={onEditContact}>
        Edit Contact
      </button>
    </div>
  );
}
