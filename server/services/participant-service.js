import { createPersonProfileService } from './person-profile-service.js';

export const createParticipantService = dependencies => createPersonProfileService(dependencies, 'participante');
