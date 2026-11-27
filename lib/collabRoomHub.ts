import { pickPresenceColor, pruneStaleParticipants } from './collabEngine';
import type {
  CollaboratorRole,
  CollabParticipantPresence,
  SiteProject,
} from './types';

export interface CollabRoomEventPayload {
  type: 'init' | 'presence' | 'site_updated';
  siteId: string;
  version: number;
  senderClientId?: string;
  participants: CollabParticipantPresence[];
  site?: SiteProject;
  timestamp: string;
}

interface CollabRoomState {
  siteId: string;
  version: number;
  participants: Map<string, CollabParticipantPresence>;
  subscribers: Map<string, (event: CollabRoomEventPayload) => void>;
}

declare global {
  var __vzCollabRoomsHub: Map<string, CollabRoomState> | undefined;
}

function getRoomsMap(): Map<string, CollabRoomState> {
  if (!globalThis.__vzCollabRoomsHub) {
    globalThis.__vzCollabRoomsHub = new Map<string, CollabRoomState>();
  }
  return globalThis.__vzCollabRoomsHub;
}

function getOrCreateRoom(siteId: string, initialVersion: number = 1): CollabRoomState {
  const map = getRoomsMap();
  let room = map.get(siteId);
  if (!room) {
    room = {
      siteId,
      version: Math.max(1, initialVersion),
      participants: new Map(),
      subscribers: new Map(),
    };
    map.set(siteId, room);
  }
  return room;
}

export function listActiveRoomParticipants(siteId: string): CollabParticipantPresence[] {
  const room = getOrCreateRoom(siteId);
  const pruned = pruneStaleParticipants(Array.from(room.participants.values()));
  room.participants.clear();
  for (const p of pruned) {
    room.participants.set(p.clientId, p);
  }
  return pruned;
}

export function upsertRoomParticipant(
  siteId: string,
  input: {
    clientId: string;
    displayName: string;
    email?: string;
    role: CollaboratorRole;
    color?: string;
    colorHex?: string;
    activeTab?: string;
    selectedBlockId?: string | null;
    lastSeenAt?: string;
  }
): CollabParticipantPresence[] {
  const room = getOrCreateRoom(siteId);
  const existing = room.participants.get(input.clientId);
  const nowIso = input.lastSeenAt || new Date().toISOString();
  const resolvedColor =
    input.colorHex || input.color || existing?.colorHex || existing?.color || pickPresenceColor(input.clientId);

  const participant: CollabParticipantPresence = {
    clientId: input.clientId,
    displayName: input.displayName.trim().slice(0, 48) || 'Kolaborator',
    email: input.email ? input.email.trim().toLowerCase().slice(0, 120) : existing?.email,
    color: resolvedColor,
    colorHex: resolvedColor,
    role: input.role,
    activeTab: input.activeTab || existing?.activeTab || 'canvas',
    selectedBlockId:
      input.selectedBlockId !== undefined
        ? input.selectedBlockId
        : existing?.selectedBlockId,
    lastSeenAt: nowIso,
  };

  room.participants.set(input.clientId, participant);
  const participants = listActiveRoomParticipants(siteId);

  broadcastRoomEvent(siteId, {
    type: 'presence',
    siteId,
    version: room.version,
    senderClientId: input.clientId,
    participants,
    timestamp: nowIso,
  });

  return participants;
}

export function removeRoomParticipant(
  siteId: string,
  clientId: string
): CollabParticipantPresence[] {
  const room = getOrCreateRoom(siteId);
  room.participants.delete(clientId);
  const participants = listActiveRoomParticipants(siteId);
  broadcastRoomEvent(siteId, {
    type: 'presence',
    siteId,
    version: room.version,
    senderClientId: clientId,
    participants,
    timestamp: new Date().toISOString(),
  });
  return participants;
}

export function broadcastSiteMutationToRoom(
  siteIdOrInput:
    | string
    | {
        siteId: string;
        site: SiteProject;
        actorClientId?: string;
        actorName?: string;
      },
  maybeSite?: SiteProject,
  maybeSenderClientId?: string
): { version: number; participants: CollabParticipantPresence[] } {
  const siteId =
    typeof siteIdOrInput === 'string' ? siteIdOrInput : siteIdOrInput.siteId;
  const site =
    typeof siteIdOrInput === 'string' ? maybeSite! : siteIdOrInput.site;
  const senderClientId =
    typeof siteIdOrInput === 'string'
      ? maybeSenderClientId || 'studio'
      : siteIdOrInput.actorClientId || 'studio';

  const room = getOrCreateRoom(
    siteId,
    site.collabShare?.collabVersion ?? 1
  );
  room.version = Math.max(room.version + 1, (site.collabShare?.collabVersion ?? 1) + 1);
  const participants = listActiveRoomParticipants(siteId);

  broadcastRoomEvent(siteId, {
    type: 'site_updated',
    siteId,
    version: room.version,
    senderClientId,
    participants,
    site,
    timestamp: new Date().toISOString(),
  });

  return { version: room.version, participants };
}

export function subscribeToCollabRoom(
  siteId: string,
  subscriberId: string,
  callback: (event: CollabRoomEventPayload) => void
): () => void {
  const room = getOrCreateRoom(siteId);
  room.subscribers.set(subscriberId, callback);
  return () => {
    room.subscribers.delete(subscriberId);
  };
}

function broadcastRoomEvent(siteId: string, payload: CollabRoomEventPayload): void {
  const room = getOrCreateRoom(siteId);
  for (const [subId, cb] of room.subscribers.entries()) {
    try {
      cb(payload);
    } catch {
      room.subscribers.delete(subId);
    }
  }
}
