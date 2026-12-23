import { createPersonProfileService } from './person-profile-service.js';

// Fachada conservada para HU-17 y sus colaboradores inyectados.
export const createInstructorService = dependencies => createPersonProfileService(dependencies, 'instructor');
