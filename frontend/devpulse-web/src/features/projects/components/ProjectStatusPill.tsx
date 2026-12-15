import type { JoinRequestStatus, ProjectStatus } from '../types';
import {
  joinStatusClass,
  joinStatusLabel,
  statusClass,
  statusLabel,
} from '../utils/format';

export function ProjectStatusPill({ status }: { status: ProjectStatus }) {
  return (
    <span
      className={`font-label-sm shrink-0 rounded-full px-2.5 py-0.5 ${statusClass(status)}`}
    >
      {statusLabel(status)}
    </span>
  );
}

export function JoinStatusPill({ status }: { status: JoinRequestStatus }) {
  return (
    <span
      className={`font-label-sm shrink-0 rounded-full px-2.5 py-0.5 ${joinStatusClass(status)}`}
    >
      {joinStatusLabel(status)}
    </span>
  );
}
