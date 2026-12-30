import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { LinkUserInput, UserAccessChange } from "../types/users.schemas"
import { usersKeys } from "./users.queries"
import { linkUser, updateUserAccess } from "./users.services"

/* Uma gravação que falhou pode ter acontecido mesmo assim (503, tempo esgotado), então a lista é buscada de novo nos dois casos. */
function useRefreshUsersOnSettle() {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: usersKeys.lists() })
  return {
    onSuccess: refresh,
    onError: () => void refresh(),
  }
}

export function useLinkUser() {
  return useMutation({
    mutationFn: (input: LinkUserInput) => linkUser(input),
    ...useRefreshUsersOnSettle(),
  })
}

export function useUpdateUserAccess() {
  return useMutation({
    mutationFn: ({
      userId,
      change,
    }: {
      userId: string
      change: UserAccessChange
    }) => updateUserAccess(userId, change),
    ...useRefreshUsersOnSettle(),
  })
}
