export const DONATION_SOURCE = 'theopendraft.com';

export function hasDonationSource(entity: { notes?: unknown }) {
  const notes = entity.notes;
  return typeof notes === 'object' && notes !== null && 'todSource' in notes
    && notes.todSource === DONATION_SOURCE;
}
