import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, RefreshCw, Search, UserX } from "lucide-react";
import { adminApi } from "@/api/endpoints";
import { cn } from "@/lib/utils";
import { ROLE_LABEL, ROLE_TONE, providerLabel, userDisplayName } from "@/lib/adminUser";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import type { AdminUser, Role } from "@/types";

interface Props {
  onSelect: (user: AdminUser) => void;
  selectedUserId?: string | null;
  excludeUserIds?: string[];
  role?: Role;
  limit?: number;
  autoFocus?: boolean;
  label?: string;
}

export function UserPicker({
  onSelect,
  selectedUserId,
  excludeUserIds,
  role,
  limit = 20,
  autoFocus = false,
  label = "АККАУНТ ПОЛЬЗОВАТЕЛЯ",
}: Props) {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["admin-user-search", debounced, role ?? "all", limit],
    queryFn: () => adminApi.searchUsers({ search: debounced || undefined, role, limit }),
    placeholderData: (prev) => prev,
    retry: false,
  });

  const excluded = useMemo(() => new Set(excludeUserIds ?? []), [excludeUserIds]);
  const users = useMemo(
    () => (data ?? []).filter((u) => !excluded.has(u.id)),
    [data, excluded],
  );

  const listId = "user-picker-results";

  return (
    <div>
      <label htmlFor="user-picker-search" className="section-label mb-1.5 block">
        {label}
      </label>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted pointer-events-none" />
        <input
          id="user-picker-search"
          type="search"
          value={search}
          autoFocus={autoFocus}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Имя, e-mail или телефон"
          aria-controls={listId}
          className="input-base pl-11"
        />
      </div>

      <div
        id={listId}
        aria-busy={isFetching}
        className="mt-2 max-h-[280px] overflow-y-auto rounded-xl border border-surface-border bg-surface-raised/40"
      >
        {isLoading ? (
          <div className="space-y-2 p-3">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : isError ? (
          <div className="p-5 text-center">
            <p className="text-sm text-danger font-semibold mb-1">Не удалось загрузить пользователей</p>
            <p className="text-xs text-ink-muted mb-3">
              Проверьте соединение — список аккаунтов не подгружается.
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-surface-hover border border-surface-border text-sm font-semibold text-ink hover:bg-primary/15 hover:border-primary/40 hover:text-primary transition active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <RefreshCw className="h-4 w-4" />
              Повторить
            </button>
          </div>
        ) : users.length === 0 ? (
          <div className="p-6 flex flex-col items-center text-center">
            <UserX className="h-7 w-7 text-ink-muted mb-2" strokeWidth={1.5} />
            <p className="text-sm text-ink-dim">Ничего не найдено</p>
            <p className="text-xs text-ink-muted mt-1">Попробуйте другой запрос.</p>
          </div>
        ) : (
          <ul className="divide-y divide-surface-border">
            {users.map((user) => {
              const selected = selectedUserId === user.id;
              const provider = providerLabel(user.oauthProvider);
              return (
                <li key={user.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(user)}
                    aria-pressed={selected}
                    className={cn(
                      "w-full min-h-[56px] px-3 py-2.5 flex items-center gap-3 text-left transition",
                      "focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset",
                      selected ? "bg-primary/15" : "hover:bg-surface-hover/50 active:bg-surface-hover",
                    )}
                  >
                    <Avatar
                      firstName={user.firstName}
                      lastName={user.lastName}
                      src={user.avatarUrl}
                      size={40}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm text-ink truncate">
                        {userDisplayName(user)}
                      </div>
                      <div className="text-[11px] text-ink-muted truncate">
                        {user.email || "Без e-mail"}
                      </div>
                      <div className="flex flex-wrap items-center gap-1 mt-1">
                        <Badge tone={ROLE_TONE[user.role]}>{ROLE_LABEL[user.role]}</Badge>
                        {provider && <Badge tone="warning">{provider}</Badge>}
                      </div>
                    </div>
                    {selected && <Check className="h-5 w-5 text-primary shrink-0" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
