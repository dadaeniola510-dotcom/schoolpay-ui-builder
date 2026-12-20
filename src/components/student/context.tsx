/**
 * Student data context — provides the logged-in student's pupil record
 * and school info to all student dashboard pages, replacing the mock data.
 */
import { createContext, useContext, type ReactNode } from "react";

import { useAuth } from "@/lib/auth-context";
import {
  useStudentPupil,
  useSchool,
  useClasses,
  useSchoolHouses,
  type PupilRow,
  type HouseRow,
} from "@/lib/supabase-data";

type StudentContextValue = {
  pupil: PupilRow | null;
  schoolId: string | null;
  schoolName: string | null;
  className: string | null;
  house: HouseRow | null;
  /** Creche, nursery and primary pupils get a simpler, child-friendly portal. */
  isLittle: boolean;
  loading: boolean;
};

const StudentContext = createContext<StudentContextValue | null>(null);

export function StudentProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const { data: pupil, loading } = useStudentPupil(session?.userId);
  const { data: school } = useSchool(session?.schoolId);
  const { data: classes } = useClasses(session?.schoolId);
  const { data: houses } = useSchoolHouses(session?.schoolId);

  const className =
    classes?.find((c) => c.id === pupil?.class_id)?.name ?? null;
  const level = String((classes?.find((c) => c.id === pupil?.class_id) as any)?.level ?? "").toLowerCase();
  const isLittle = ["creche", "nursery", "primary"].includes(level);
  const house = houses?.find((h) => h.id === pupil?.house_id) ?? null;

  return (
    <StudentContext.Provider
      value={{
        pupil,
        schoolId: session?.schoolId ?? null,
        schoolName: school?.name ?? null,
        className,
        house,
        isLittle,
        loading,
      }}
    >
      {children}
    </StudentContext.Provider>
  );
}

export function useStudent() {
  const ctx = useContext(StudentContext);
  if (!ctx) throw new Error("useStudent must be used within StudentProvider");
  return ctx;
}
