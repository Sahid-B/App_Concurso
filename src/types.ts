export type User = { id: string; name: string; email: string | null; demo: boolean };
export type Pet = {
  id: string; publicToken: string; createdAt: string; name: string; species: 'Perro' | 'Gato';
  breed: string; age: string; sex: 'Hembra' | 'Macho'; color: string; photo: string;
  status: 'home' | 'lost'; neighborhood: string; lastSeen: string; publicNotes: string;
  privateNotes: string; microchip: string; contactPhone: string; contactName: string;
  showPhone: boolean; publishCommunity: boolean;
};
export type PublicPet = Pick<Pet, 'name' | 'species' | 'breed' | 'sex' | 'color' | 'photo' | 'status' | 'neighborhood' | 'lastSeen' | 'publicNotes' | 'publicToken' | 'contactPhone' | 'contactName'> & { demo: boolean };
export type PetInput = Omit<Pet, 'id' | 'publicToken' | 'createdAt'>;
export type Reminder = { id: string; petId: string; title: string; kind: string; date: string; done: boolean };
export type Report = { id: string; petId: string; petName: string; name: string; contact: string; location: string; note: string; coordinates?: { latitude: number; longitude: number }; seen: boolean; createdAt: string };
export type Dashboard = { user: User; pets: Pet[]; reminders: Reminder[]; reports: Report[]; interest: string | null };
