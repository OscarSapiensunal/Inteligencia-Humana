/** Perfiles públicos, tutores y datos de cuenta en el adaptador en memoria. */
import type { ProfileRepository } from '@/domain/ports';
import type { TutorCard } from '@/domain/types';
import { pageOf } from '@/domain/pagination';
import {
  DomainError, validateAccountDetails, type AccountDetailsDraft,
} from '@/domain/rules';
import { matchesSearch } from '@/domain/search';
import type { StoredAccount } from './seed';
import type { MockContext } from './mockContext';

export function createProfilesMock(ctx: MockContext): ProfileRepository {
  const { db, save, delay, nextId, stored, withReputation, toReputed } = ctx;

  const toTutorCard = (a: StoredAccount): TutorCard => ({
    ...toReputed(a), program: a.program, semester: a.semester ?? null, tutorProfile: a.tutorProfile!,
  });

  const repo: ProfileRepository = {
    async publicAccount(id) {
      const a = stored(id);
      // Igual que GET /accounts/<id>/: la cuenta de administración no es un perfil de la comunidad.
      if (a.isAdmin) throw new DomainError('NOT_FOUND', 'No encontramos esa cuenta.');
      return delay({
        ...toReputed(a), program: a.program, semester: a.semester ?? null, tutorProfile: a.tutorProfile,
      });
    },
    async searchTutors(filters = {}) {
      const day = filters.weekday;
      const tutors = db.accounts
        .filter((a) => a.tutorProfile?.active)
        .filter((a) => !filters.subjectId || a.tutorProfile!.subjectIds.includes(filters.subjectId))
        .filter((a) => !day || a.tutorProfile!.availability.some((s) => s.weekday === null || String(s.weekday) === day))
        .filter((a) => matchesSearch(filters.text, a.fullName, a.tutorProfile!.bio,
          ...a.tutorProfile!.subjectIds.map((id) => db.subjects.find((x) => x.id === id)?.name)))
        .sort((a, b) => a.fullName.localeCompare(b.fullName))
        .map(toTutorCard);
      return delay(tutors);
    },
    async searchTutorsPage(filters, page, pageSize) {
      return pageOf(await repo.searchTutors(filters), page, pageSize);
    },
    async saveTutorProfile(accountId, profile) {
      const a = stored(accountId);
      if (profile.active && profile.subjectIds.length === 0) {
        throw new DomainError('INVALID', 'Elige al menos una materia que puedas enseñar.');
      }
      a.tutorProfile = { id: a.tutorProfile?.id ?? nextId('tp'), accountId, ...profile };
      save();
      return delay(withReputation(a));
    },
    async saveAccountDetails(accountId, details: AccountDetailsDraft) {
      const a = stored(accountId);
      const problem = Object.values(validateAccountDetails(details))[0];
      if (problem) throw new DomainError('INVALID', problem);
      a.program = details.program.trim();
      a.semester = details.semester;
      a.phone = details.phone.trim();
      save();
      return delay(withReputation(a));
    },
    async setActiveRole(accountId, role) {
      const a = stored(accountId);
      if (role === 'TUTOR' && !a.tutorProfile?.active) {
        throw new DomainError('NOT_TUTOR', 'Primero activa tu perfil de tutor.');
      }
      a.activeRole = role; save();
      return delay(withReputation(a));
    },
  };
  return repo;
}
