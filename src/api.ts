import type {
  Dashboard, LoginInput, LostNoticeInput, Pet, PetInput, PlanInterestResponse, PlanName,
  PublicPet, RegistrationInput, Reminder, ReminderInput, SightingInput,
  SuccessResponse, User,
} from './types';

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// Mantiene la firma usada por las pantallas. El cuarto argumento es opcional.
export async function api<T>(path: string, method = 'GET', body?: unknown, options?: { signal?: AbortSignal }): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method, credentials: 'same-origin', signal: options?.signal,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new ApiError('No pudimos conectar. Revisa tu conexión y vuelve a intentar.');
  }
  let data: unknown;
  try { data = await response.json(); }
  catch { throw new ApiError('El servicio no está disponible en este momento. Vuelve a intentar.', response.status); }
  if (!response.ok) {
    const message = data !== null && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
      ? data.error : 'No pudimos completar la solicitud.';
    throw new ApiError(message, response.status);
  }
  return data as T;
}

const id = (value: string) => encodeURIComponent(value);

// Opcional para Claude: clientes tipados sin modificar rutas ni respuestas.
export const huellaApi = {
  session: () => api<User>('/session'),
  demo: () => api<User>('/demo', 'POST'),
  register: (input: RegistrationInput) => api<User>('/register', 'POST', input),
  login: (input: LoginInput) => api<User>('/login', 'POST', input),
  logout: () => api<SuccessResponse>('/logout', 'POST'),
  dashboard: () => api<Dashboard>('/dashboard'),
  createPet: (input: PetInput) => api<Pet>('/pets', 'POST', input),
  updatePet: (petId: string, input: PetInput) => api<Pet>(`/pets/${id(petId)}`, 'PUT', input),
  updateLostNotice: (petId: string, input: LostNoticeInput) => api<Pet>(`/pets/${id(petId)}/lost-notice`, 'PATCH', input),
  deletePet: (petId: string) => api<SuccessResponse>(`/pets/${id(petId)}`, 'DELETE'),
  rotatePetToken: (petId: string) => api<Pet>(`/pets/${id(petId)}/rotate-token`, 'POST'),
  publicPet: (token: string) => api<PublicPet>(`/public/pets/${id(token)}`),
  community: () => api<PublicPet[]>('/community'),
  reportSighting: (token: string, input: SightingInput) => api<SuccessResponse>(`/public/pets/${id(token)}/reports`, 'POST', input),
  markReportSeen: (reportId: string) => api<SuccessResponse>(`/reports/${id(reportId)}`, 'PATCH'),
  createReminder: (input: ReminderInput) => api<Reminder>('/reminders', 'POST', input),
  completeReminder: (reminderId: string, done = true) => api<Reminder>(`/reminders/${id(reminderId)}`, 'PATCH', { done }),
  deleteReminder: (reminderId: string) => api<SuccessResponse>(`/reminders/${id(reminderId)}`, 'DELETE'),
  registerPlanInterest: (plan: PlanName) => api<PlanInterestResponse>('/plan-interest', 'POST', { plan }),
};

export const publicUrl = (token: string) => `${window.location.origin}/p/${id(token)}`;
export const todayInEcuador = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const lostDateLabel = (date: string) => new Intl.DateTimeFormat('es-EC', { dateStyle: 'long', timeZone: 'America/Guayaquil' }).format(new Date(`${date}T12:00:00-05:00`));
export const dateLabel = (date: string) => new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', timeZone: 'America/Guayaquil' }).format(new Date(`${date}T12:00:00-05:00`));
export const fullDateLabel = (date: string) => new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil' }).format(new Date(date));
