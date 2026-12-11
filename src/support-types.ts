import type { Pet, Reminder, ReminderKind } from './types';

export type DirectoryEntry = {
  id: string; name: string; kind: 'vet' | 'support'; sector: string; address: string;
  phone: string; sourceName: string; sourceUrl: string; updatedAt: string; demo: boolean; description: string;
};
export type Directory = { items: DirectoryEntry[]; sectors: string[] };
export type FoundReport = {
  id: string; species: 'Perro' | 'Gato'; description: string; sector: string; reference: string;
  foundDate: string; photo: string; status: 'open' | 'resolved'; createdAt: string; updatedAt: string;
  demo: boolean; publishCommunity?: boolean;
};
export type FoundInput = Pick<FoundReport, 'species' | 'description' | 'sector' | 'reference' | 'foundDate'> & { photo?: string; publishCommunity: boolean };
export type FamilyRole = 'viewer' | 'editor' | 'caregiver';
export type FamilyPet = { pet: Pet; role: FamilyRole | 'owner'; expiresAt: string | null; owner: boolean };
export type FamilyMember = { id: string; userId: string; name: string; role: FamilyRole; expiresAt: string | null; revokedAt: string | null };
export type CareEntry = { id: string; petId: string; actorId: string; actorName: string; action: string; title: string; note: string; occurredAt: string; createdAt: string };
export type PetCare = { history: CareEntry[]; reminders: Reminder[] };
export type CareReminderInput = { title: string; kind: ReminderKind; date: string };
export type Conversation = { id: string; petId: string | null; foundReportId?: string | null; title: string; createdAt: string; ownerId: string; direct: boolean };
export type OnlineUser = { id: string; name: string };
export type ChatAvailability = { visible: boolean; busy: boolean; setVisible: (visible: boolean) => Promise<void> };
export type Participant = { id: string; name: string; role: string };
export type ChatMessage = { id: string; conversationId: string; senderId: string; senderName: string; body: string; createdAt: string };
export type ConversationDetail = { conversation: Conversation; participants: Participant[]; messages: ChatMessage[] };
export type BlockedUser = { userId: string; name: string; createdAt: string };
export type ReviewStatus = 'new' | 'reviewing' | 'confirmed' | 'dismissed';
export type CaseTimeline = {
  events: { id: string; kind: string; note: string; actorName: string; createdAt: string }[];
  reviews: { reportId: string; status: ReviewStatus; updatedAt: string }[];
};
