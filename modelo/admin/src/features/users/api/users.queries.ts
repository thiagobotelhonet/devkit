import { keepPreviousData, queryOptions } from "@tanstack/react-query"
import type { UsersSearch } from "../types/users.schemas"
import { fetchUsers } from "./users.services"

export const usersKeys = {
  all: ["users"] as const,
  lists: () => [...usersKeys.all, "list"] as const,
  list: (search: UsersSearch) => [...usersKeys.lists(), search] as const,
}

export const usersQueryOptions = (search: UsersSearch) =>
  queryOptions({
    queryKey: usersKeys.list(search),
    queryFn: ({ signal }) => fetchUsers(search, signal),
    placeholderData: keepPreviousData,
  })
