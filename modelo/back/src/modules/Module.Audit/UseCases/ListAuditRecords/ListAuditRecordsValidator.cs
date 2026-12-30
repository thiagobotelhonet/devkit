using FluentValidation;
using Module.Audit.Domain;
using Shared.Contracts.Audit;
using Shared.Contracts.Common;
using Shared.Http.Validation;
using Shared.Kernel.Text;

namespace Module.Audit.UseCases.ListAuditRecords;

internal sealed class ListAuditRecordsValidator : AbstractValidator<ListAuditRecordsRequest>
{
    private static readonly string[] Operations = [AuditOperations.Insert, AuditOperations.Update, AuditOperations.Delete];

    public ListAuditRecordsValidator(AuditActionCatalog actions)
    {
        RuleFor(r => r.Page).GreaterThanOrEqualTo(1).WithMessage("A página deve ser 1 ou maior.");
        RuleFor(r => r.PageSize).InclusiveBetween(1, PagedRequest.MaximumPageSize)
            .WithMessage("Use de {From} a {To} itens por página.");
        RuleFor(r => r.Module).MaximumLength(50).WithMessage(ValidationMessages.MaximumLength)
            .Must(Storable).WithMessage(ValidationMessages.InvalidCharacters);
        RuleFor(r => r.EntityName).MaximumLength(100).WithMessage(ValidationMessages.MaximumLength)
            .Must(Storable).WithMessage(ValidationMessages.InvalidCharacters);
        RuleFor(r => r.EntityId).MaximumLength(100).WithMessage(ValidationMessages.MaximumLength)
            .Must(Storable).WithMessage(ValidationMessages.InvalidCharacters);
        RuleFor(r => r.SortBy).Must(c => new[] { "module", "entityName", "operation", "userName", "occurredOn" }.Contains(c!, StringComparer.OrdinalIgnoreCase)).When(r => !string.IsNullOrWhiteSpace(r.SortBy))
            .WithMessage("Escolha uma ordenação da lista.");
        RuleFor(r => r.Operation)
            .Must(o => Operations.Contains(o!.Trim(), StringComparer.OrdinalIgnoreCase))
            .When(r => !string.IsNullOrWhiteSpace(r.Operation))
            .WithMessage("Escolha uma operação da lista.");
        // A ação é comparada por código declarado, nunca por texto livre. Código desconhecido é recusado em vez de
        // devolver página vazia, que quem consulta leria como "não aconteceu nada" (ADR-020).
        RuleFor(r => r.ActionCode)
            .Must(code => actions.IsKnown(code!.Trim()))
            .When(r => !string.IsNullOrWhiteSpace(r.ActionCode))
            .WithMessage("Escolha uma ação da lista.");
        RuleFor(r => r.ActionCategory)
            .IsInEnum()
            .When(r => r.ActionCategory.HasValue)
            .WithMessage("Escolha uma categoria da lista.");
        RuleFor(r => r.OccurredUntil)
            .GreaterThanOrEqualTo(r => r.OccurredFrom)
            .When(r => r.OccurredFrom.HasValue && r.OccurredUntil.HasValue)
            .WithMessage("A data final deve ser igual ou posterior à data inicial.");
    }

    /// <summary>
    /// O filtro vai como parâmetro para o PostgreSQL, que recusa o NUL (22021): sem esta regra, a consulta viraria 500.
    /// Confere o texto aparado, como o caso de uso o usa; filtro ausente ou só com espaço é ignorado lá e aceito aqui.
    /// </summary>
    private static bool Storable(string? filter) => filter is null || TextCleaning.IsStorable(filter.Trim());
}
