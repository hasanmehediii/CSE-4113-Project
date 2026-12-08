export interface NotificationItem {
  id: string;
  event_kind: string;
  complaint_id: string;
  created_at: number;
  read_at: number | null;
}

export interface NotificationPage {
  items: NotificationItem[];
  unread_count: number;
  total: number;
  limit: number;
  offset: number;
}

const EVENT_MESSAGES: Record<string, string> = {
  assigned: "A complaint has been assigned to you.",
  complaint_assigned: "A complaint has been assigned to you.",
  reassigned_to: "A complaint has been reassigned to you.",
  reassigned_in: "A complaint has been reassigned to you.",
  complaint_reassigned_to: "A complaint has been reassigned to you.",
  reassigned_away: "A complaint assigned to you has been reassigned to another worker.",
  reassigned_out: "A complaint assigned to you has been reassigned to another worker.",
  complaint_reassigned_away: "A complaint assigned to you has been reassigned to another worker.",
  completion_submitted: "Work has been completed on your reported issue and is awaiting community review.",
  completion_awaiting_review: "Work has been completed on your reported issue and is awaiting community review.",
  awaiting_confirmation: "Work has been completed on your reported issue and is awaiting community review.",
};

export function notificationMessageKey(eventKind: string): string {
  return EVENT_MESSAGES[eventKind] ?? eventKind.replaceAll("_", " ");
}

