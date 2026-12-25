import { useEffect, useState } from "react";
import { fetchTeamMembers, type TeamMember } from "@/api/choreography";

const NONE: TeamMember[] = [];

/** 팀원 이름. 못 받아도 댄서는 직접 추가할 수 있으므로 알리지 않는다 */
export function useTeamMembers(teamId: string | null): TeamMember[] {
  const [members, setMembers] = useState(NONE);
  useEffect(() => {
    if (!teamId) return undefined;
    let alive = true;
    fetchTeamMembers(teamId)
      .then((list) => alive && setMembers(list))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [teamId]);
  return members;
}
