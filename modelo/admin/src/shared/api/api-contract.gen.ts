// Gerado por scripts/generate-api-contract.mjs a partir de back/artifacts/openapi.json.
// Não edite: rode `pnpm api:types` (docs/padroes/admin.md, "Contrato da API").

export interface paths {
    "/api/v1/operations/outbox": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * @description Mostra, por módulo, o estado da fila de eventos de integração: mensagens pendentes, mensagens em dead letter e a idade da pendente mais antiga.
         *
         *     Use para confirmar que a entrega está andando antes de investigar uma mensagem específica.
         *
         *     **Perfil exigido:** `Administrator`.
         */
        get: operations["OutboxStatus"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/operations/outbox/{module}/dead-letters": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * @description Lista as mensagens do módulo que esgotaram as tentativas de entrega, com o erro classificado. A resposta não traz o conteúdo da mensagem.
         *
         *     `404` quando o módulo não tem fila de Outbox.
         *
         *     **Perfil exigido:** `Administrator`.
         */
        get: operations["OutboxDeadLetters"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/operations/outbox/{module}/{id}/replay": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description Reabre a mensagem em dead letter para nova entrega. Isso não garante que o efeito já aconteceu: a entrega acontece depois, pelo processador da Outbox.
         *
         *     - `reasonCode` é obrigatório, com 3 a 80 caracteres (letras, dígitos, `-`, `_` ou `.`), sem dado pessoal. Fica registrado junto com quem pediu o reprocessamento.
         *     - `204`: a mensagem foi reaberta.
         *     - `400 InvalidReasonCode`: o `reasonCode` está fora da regra acima.
         *     - `404`: o módulo não tem fila de Outbox.
         *     - `409`: a mensagem não está elegível para reprocessamento.
         *
         *     **Perfil exigido:** `Administrator`.
         */
        post: operations["OutboxReplay"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/audit/records": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista registros de auditoria (paginado)
         * @description Consulta a trilha de auditoria, do mais recente para o mais antigo (`occurredOn` desc). Filtros opcionais, combinados com AND:
         *
         *     | Parâmetro | Descrição |
         *     |-----------|-----------|
         *     | `module` | Módulo de origem (ex.: `Identity`) |
         *     | `entityName` | Nome da entidade (ex.: `User`) |
         *     | `entityId` | Chave primária da entidade no formato `Propriedade=valor` (ex.: `Id=<guid>`) |
         *     | `userId` | Guid do usuário que fez a alteração |
         *     | `operation` | `Insert`, `Update` ou `Delete` |
         *     | `actionCode` | Código de uma ação de negócio declarada (ex.: `identity.user-registered`); código desconhecido é recusado |
         *     | `actionCategory` | Categoria de ação (`Users`, `Security`); vale como o conjunto dos códigos dela |
         *     | `affectedScopeId` | Recorte afetado pela ação, como o módulo dono o declarou |
         *     | `occurredFrom`, `occurredUntil` | Intervalo (ISO-8601, inclusivo) do momento da alteração |
         *     | `page`, `pageSize` | Paginação (máx. 100 por página) |
         *     | `sortBy`, `direction` | Campo permitido e direção `Asc`/`Desc` |
         *
         *     Cada item traz a ação de negócio (`actionCode`), com `actionName`, `actionCategory` e `actionCategoryName` resolvidos na leitura, e o `actionDetail` gravado; todos nulos quando a escrita não declarou ação.
         *     A listagem não traz os dados antes/depois; use `GET /api/v1/audit/records/{id}` para o detalhe.
         *     **Perfil exigido:** `Administrator`.
         */
        get: operations["ListAuditRecords"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/audit/records/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Obtém o detalhe de um registro de auditoria
         * @description Retorna o registro completo, incluindo `previousData` e `newData` como **strings JSON**:
         *
         *     - `Insert`: `previousData` nulo; `newData` com todas as propriedades da entidade.
         *     - `Update`/`Delete`: apenas as propriedades modificadas, antes e depois.
         *
         *     `actionCode`, `actionName`, `actionCategory`, `actionCategoryName`, `actionDetail` e `affectedScopeId` descrevem a ação de negócio declarada pelo caso de uso, e são nulos quando não houve declaração.
         *
         *     `traceId` permite correlacionar com logs e traces da requisição original. **Erros:** `404 Audit.RecordNotFound`. **Perfil exigido:** `Administrator`.
         */
        get: operations["GetAuditRecord"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/identity/users/{userId}/access": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * @description Altera o acesso de uma conta local. `isActive` define se a conta pode entrar. Desativar encerra as sessões sempre: os tokens emitidos antes deste momento deixam de ser aceitos, mesmo com `revokeTokens` falso. Com `isActive` verdadeiro, `revokeTokens` falso reativa a conta e mantém o corte como estava; verdadeiro encerra as sessões de uma conta ativa, sem mudar a situação.
         *
         *     - Um administrador não desativa a própria conta: `409 Identity.SelfDeactivation`.
         *     - Encerrar as sessões de uma conta desativada: `409 Identity.NotActive`. Ela continua desativada.
         *     - Conta inexistente: `404 Identity.NotFound`.
         *     - Quem executa precisa do perfil `Administrator` e de conta local ativa, conferida sob a trava do comando. Dois administradores que se desativam ao mesmo tempo não ficam os dois inativos: o segundo recebe `403 Authorization.ResourceDenied`.
         *
         *     A resposta traz o estado da conta e o instante a partir do qual os tokens são aceitos (`tokensValidAfter`).
         */
        put: operations["UpdateUserAccess"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/identity/users": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["ListUsers"];
        put?: never;
        /** Provisiona vínculo local com subject existente no provedor */
        post: operations["RegisterUser"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/identity/users/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["GetCurrentUser"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** @enum {unknown} */
        AuditActionCategory: "Users" | "Security" | null;
        GetAuditRecordResponse: {
            /** Format: uuid */
            id: string;
            module: string;
            entityName: string;
            entityId: string;
            operation: string;
            previousData: null | string;
            newData: null | string;
            /** Format: uuid */
            userId: null | string;
            userName: null | string;
            traceId: null | string;
            /** Format: date-time */
            occurredOn: string;
            /** Format: date-time */
            recordedAt: string;
            actionCode: null | string;
            actionName: null | string;
            actionCategory: null | components["schemas"]["AuditActionCategory"];
            actionCategoryName: null | string;
            actionDetail: null | string;
            /** Format: uuid */
            affectedScopeId: null | string;
        };
        GetCurrentUserResponse: {
            /** Format: uuid */
            id: string;
            userName: string;
            userEmail: string;
            roles: string[];
        };
        HttpValidationProblemDetails: {
            type?: null | string;
            title?: null | string;
            /** Format: int32 */
            status?: null | number;
            detail?: null | string;
            instance?: null | string;
            errors?: {
                [key: string]: string[];
            };
        };
        ListAuditRecordsItemResponse: {
            /** Format: uuid */
            id: string;
            module: string;
            entityName: string;
            entityId: string;
            operation: string;
            userName: null | string;
            traceId: null | string;
            /** Format: date-time */
            occurredOn: string;
            actionCode: null | string;
            actionName: null | string;
            actionCategory: null | components["schemas"]["AuditActionCategory"];
            actionCategoryName: null | string;
            actionDetail: null | string;
        };
        ListUsersItemResponse: {
            /** Format: uuid */
            id: string;
            subject: string;
            userName: string;
            userEmail: string;
            isActive: boolean;
        };
        OutboxSnapshot: {
            module: string;
            /** Format: int32 */
            pending: number;
            /** Format: int32 */
            deadLetters: number;
            /** Format: double */
            oldestPendingSeconds: number;
            /** Format: date-time */
            observedAt: string;
        };
        /** @description Resultado paginado padrão de todas as listagens da API. */
        PagedResultOfListAuditRecordsItemResponse: {
            items: components["schemas"]["ListAuditRecordsItemResponse"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int64 */
            total: number;
            /** Format: int32 */
            totalPages?: number;
        };
        /** @description Resultado paginado padrão de todas as listagens da API. */
        PagedResultOfListUsersItemResponse: {
            items: components["schemas"]["ListUsersItemResponse"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int64 */
            total: number;
            /** Format: int32 */
            totalPages?: number;
        };
        ProblemDetails: {
            type?: null | string;
            title?: null | string;
            /** Format: int32 */
            status?: null | number;
            detail?: null | string;
            instance?: null | string;
        };
        RegisterUserRequest: {
            subject: string;
            userName: string;
            userEmail: string;
        };
        RegisterUserResponse: {
            /** Format: uuid */
            id: string;
            subject: string;
        };
        ReplayRequest: {
            reasonCode: string;
        };
        /** @enum {unknown} */
        SortDirection: "Asc" | "Desc";
        UpdateUserAccessRequest: {
            /** Format: uuid */
            userId: string;
            isActive: boolean;
            revokeTokens: boolean;
        };
        UpdateUserAccessResponse: {
            /** Format: uuid */
            id: string;
            isActive: boolean;
            /** Format: date-time */
            tokensValidAfter: string;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    OutboxStatus: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OutboxSnapshot"][];
                };
            };
        };
    };
    OutboxDeadLetters: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                module: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    OutboxReplay: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                module: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReplayRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    ListAuditRecords: {
        parameters: {
            query?: {
                Module?: string;
                EntityName?: string;
                EntityId?: string;
                UserId?: string;
                Operation?: string;
                OccurredFrom?: string;
                OccurredUntil?: string;
                Page?: number;
                PageSize?: number;
                SortBy?: string;
                Direction?: components["schemas"]["SortDirection"];
                ActionCode?: string;
                ActionCategory?: components["schemas"]["AuditActionCategory"];
                AffectedScopeId?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedResultOfListAuditRecordsItemResponse"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["HttpValidationProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
        };
    };
    GetAuditRecord: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GetAuditRecordResponse"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
        };
    };
    UpdateUserAccess: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                userId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateUserAccessRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UpdateUserAccessResponse"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
        };
    };
    ListUsers: {
        parameters: {
            query?: {
                Page?: number;
                PageSize?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedResultOfListUsersItemResponse"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
        };
    };
    RegisterUser: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RegisterUserRequest"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RegisterUserResponse"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["HttpValidationProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
        };
    };
    GetCurrentUser: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GetCurrentUserResponse"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
        };
    };
}
