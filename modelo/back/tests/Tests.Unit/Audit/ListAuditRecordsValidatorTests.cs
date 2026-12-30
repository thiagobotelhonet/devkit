using FluentValidation.TestHelper;
using Module.Audit.Domain;
using Module.Audit.UseCases.ListAuditRecords;
using Shared.Http.Validation;

namespace Tests.Unit.Audit;

public sealed class ListAuditRecordsValidatorTests
{
    private readonly ListAuditRecordsValidator _validator = new(new AuditActionCatalog(AccessDenialAuditActions.All));

    private static ListAuditRecordsRequest Empty() => new(null, null, null, null, null, null, null);

    [Fact]
    public void Should_accept_request_without_filters() => _validator.TestValidate(Empty()).ShouldNotHaveAnyValidationErrors();

    [Theory]
    [InlineData("Insert")]
    [InlineData("update")]
    [InlineData("DELETE")]
    public void Should_accept_operations_known_without_distinguish_case(string operation) =>
        _validator.TestValidate(Empty() with { Operation = operation }).ShouldNotHaveValidationErrorFor(r => r.Operation);

    [Fact]
    public void Should_reject_operation_unknown() =>
        _validator.TestValidate(Empty() with { Operation = "Read" }).ShouldHaveValidationErrorFor(r => r.Operation);

    [Fact]
    public void Should_reject_interval_reversed()
    {
        var from = new DateTimeOffset(2026, 9, 18, 0, 0, 0, TimeSpan.Zero);
        _validator.TestValidate(Empty() with { OccurredFrom = from, OccurredUntil = from.AddDays(-1) }).ShouldHaveValidationErrorFor(r => r.OccurredUntil);
    }

    [Fact]
    public void Should_accept_interval_with_bounds_equal()
    {
        var from = new DateTimeOffset(2026, 9, 18, 0, 0, 0, TimeSpan.Zero);
        _validator.TestValidate(Empty() with { OccurredFrom = from, OccurredUntil = from }).ShouldNotHaveValidationErrorFor(r => r.OccurredUntil);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(101)]
    public void Should_limit_size_of_page(int size) =>
        _validator.TestValidate(Empty() with { PageSize = size }).ShouldHaveValidationErrorFor(r => r.PageSize);

    [Fact]
    public void Should_limit_size_of_module() =>
        _validator.TestValidate(Empty() with { Module = new string('m', 51) }).ShouldHaveValidationErrorFor(r => r.Module);

    /// <summary>O NUL não é espaço: o Trim do caso de uso não o remove, e o PostgreSQL recusa o parâmetro (22021).</summary>
    [Theory]
    [InlineData("\0")]
    [InlineData("Identity\0")]
    [InlineData("Iden\u0001tity")]
    public void Should_reject_text_filters_with_characters_the_database_does_not_accept(string text)
    {
        var result = _validator.TestValidate(Empty() with { Module = text, EntityName = text, EntityId = text });

        result.ShouldHaveValidationErrorFor(r => r.Module).WithErrorMessage(ValidationMessages.InvalidCharacters);
        result.ShouldHaveValidationErrorFor(r => r.EntityName);
        result.ShouldHaveValidationErrorFor(r => r.EntityId);
    }

    /// <summary>O caso de uso apara os filtros e ignora o que é só espaço; a regra confere o mesmo texto aparado.</summary>
    [Theory]
    [InlineData("Identity\t")]
    [InlineData("\nIdentity")]
    [InlineData("\t")]
    [InlineData("")]
    public void Should_accept_text_filters_that_only_differ_by_surrounding_whitespace(string text) =>
        _validator.TestValidate(Empty() with { Module = text, EntityName = text, EntityId = text }).ShouldNotHaveAnyValidationErrors();

    [Fact]
    public void Should_accept_a_declared_action_code() =>
        _validator.TestValidate(Empty() with { ActionCode = AccessDenialAuditActions.AccessDenied })
            .ShouldNotHaveValidationErrorFor(r => r.ActionCode);

    /// <summary>Código desconhecido é recusado em vez de devolver página vazia, lida como "não aconteceu nada".</summary>
    [Fact]
    public void Should_reject_an_action_code_no_module_declared() =>
        _validator.TestValidate(Empty() with { ActionCode = "probe.unknown" }).ShouldHaveValidationErrorFor(r => r.ActionCode);

    [Fact]
    public void Should_reject_a_category_outside_the_enum() =>
        _validator.TestValidate(Empty() with { ActionCategory = (global::Shared.Contracts.Audit.AuditActionCategory)99 })
            .ShouldHaveValidationErrorFor(r => r.ActionCategory);
}
