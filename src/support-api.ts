import { api } from './api';
import type { OnlineUser } from './support-types';
import type { Reminder } from './types';
import type { BlockedUser, CareEntry, CareReminderInput, CaseTimeline, ChatMessage, Conversation, ConversationDetail, Directory, FamilyMember, FamilyPet, FamilyRole, FoundInput, FoundReport, PetCare, ReviewStatus } from './support-types';

const id = encodeURIComponent;
function query(filters: Record<string, string>) {
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  return params.size ? `?${params}` : '';
}
export const supportApi = {
  directory: (filters: Record<string, string>) => api<Directory>(`/directory${query(filters)}`),
  found: (filters: Record<string, string> = {}) => api<FoundReport[]>(`/found-reports${query(filters)}`),
  myFound: () => api<FoundReport[]>('/found-reports/mine'),
  createFound: (input: FoundInput) => api<FoundReport>('/found-reports', 'POST', input),
  updateFound: (reportId: string, input: {status: 'open' | 'resolved'; publishCommunity?: boolean}) => api<FoundReport>(`/found-reports/${id(reportId)}`, 'PATCH', input),
  familyPets: () => api<FamilyPet[]>('/family/pets'),
  members: (petId: string) => api<FamilyMember[]>(`/pets/${id(petId)}/members`),
  addMember: (petId: string, input: {email: string; role: FamilyRole; expiresAt?: string}) => api<FamilyMember>(`/pets/${id(petId)}/members`, 'POST', input),
  revokeMember: (petId: string, memberId: string) => api(`/pets/${id(petId)}/members/${id(memberId)}`, 'DELETE'),
  care: (petId: string) => api<PetCare>(`/pets/${id(petId)}/care`),
  addCare: (petId: string, input: {title: string; note: string; occurredAt?: string}) => api<CareEntry>(`/pets/${id(petId)}/care`, 'POST', input),
  addReminder: (petId: string, input: CareReminderInput) => api<Reminder>(`/pets/${id(petId)}/care/reminders`, 'POST', input),
  completeReminder: (petId: string, reminderId: string, done: boolean) => api<Reminder>(`/pets/${id(petId)}/care/reminders/${id(reminderId)}`, 'PATCH', {done}),
  conversations: () => api<Conversation[]>('/conversations'),
  onlineUsers: () => api<OnlineUser[]>('/chat-presence'),
  updatePresence: (visible: boolean) => api<{visible: boolean}>('/chat-presence', 'PUT', {visible}),
  directConversation: (userId: string) => api<Conversation>('/conversations/direct', 'POST', {userId}),
  createConversation: (petId: string, title: string) => api<Conversation>('/conversations', 'POST', {petId, title}),
  contactFinder: (foundReportId: string) => api<Conversation>('/conversations', 'POST', {foundReportId, title: 'Coordinar una mascota encontrada'}),
  conversation: (conversationId: string) => api<ConversationDetail>(`/conversations/${id(conversationId)}`),
  send: (conversationId: string, body: string) => api<ChatMessage>(`/conversations/${id(conversationId)}/messages`, 'POST', {body}),
  addParticipant: (conversationId: string, email: string) => api(`/conversations/${id(conversationId)}/participants`, 'POST', {email}),
  removeParticipant: (conversationId: string, userId: string) => api(`/conversations/${id(conversationId)}/participants/${id(userId)}`, 'DELETE'),
  blocks: () => api<BlockedUser[]>('/blocks'),
  block: (userId: string) => api('/blocks', 'POST', {userId}),
  unblock: (userId: string) => api(`/blocks/${id(userId)}`, 'DELETE'),
  reportConversation: (conversationId: string, reason: string) => api(`/conversations/${id(conversationId)}/report`, 'POST', {reason}),
  timeline: (petId: string) => api<CaseTimeline>(`/pets/${id(petId)}/timeline`),
  addCaseNote: (petId: string, note: string) => api(`/pets/${id(petId)}/timeline`, 'POST', {note}),
  review: (reportId: string, status: ReviewStatus) => api(`/reports/${id(reportId)}/review`, 'PATCH', {status}),
};
