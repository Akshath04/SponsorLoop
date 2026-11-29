// Constants safe to import from both the browser and the server.
export const STAGE_ORDER = ['prospect', 'contacted', 'conversation', 'proposal_sent', 'verbal_agreement', 'mou_in_progress'] as const;
export const TASK_TYPES = ['Follow-up', 'Approval', 'MoU', 'Invoice', 'Collection', 'Deliverable', 'Prospecting', 'Review', 'On-site duty', 'Other'] as const;
