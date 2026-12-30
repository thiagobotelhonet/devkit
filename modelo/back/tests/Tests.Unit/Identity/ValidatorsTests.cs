using FluentValidation.TestHelper;
using Module.Identity.UseCases.RegisterUser;
using Shared.Http.Validation;
using Shouldly;
namespace Tests.Unit.Identity;
public sealed class ValidatorsTests
{
    private readonly RegisterUserValidator validator = new();
    [Fact] public void Subject_opaque_valid() =>
        validator.TestValidate(new RegisterUserRequest("provider|opaque", "Maria", "maria@example.test")).ShouldNotHaveAnyValidationErrors();
    [Theory]
    [InlineData("")]
    [InlineData(" padded ")]
    public void Subject_invalid(string subject) =>
        validator.TestValidate(new RegisterUserRequest(subject, "Maria", "maria@example.test")).ShouldHaveValidationErrorFor(x => x.Subject);
    [Fact] public void Email_invalid() =>
        validator.TestValidate(new RegisterUserRequest("subject", "Maria", "invalid")).ShouldHaveValidationErrorFor(x => x.UserEmail);
    // O NUL passa no NotEmpty e no EmailAddress e não sai no Trim; sem esta recusa, chega ao banco e vira 500.
    [Fact] public void Text_the_database_does_not_store_is_refused_in_each_field()
    {
        var result = validator.TestValidate(new RegisterUserRequest("subject\0", "Maria\0", "maria\0@example.test"));
        result.ShouldHaveValidationErrorFor(x => x.Subject).WithErrorMessage(ValidationMessages.InvalidCharacters);
        result.ShouldHaveValidationErrorFor(x => x.UserName).WithErrorMessage(ValidationMessages.InvalidCharacters);
        result.ShouldHaveValidationErrorFor(x => x.UserEmail);
    }
    // Nulo fica com a regra de obrigatório: a checagem de texto gravável não lança nem soma outro erro.
    [Fact] public void Missing_fields_are_refused_only_as_required()
    {
        var errors = validator.TestValidate(new RegisterUserRequest("subject", null!, null!)).Errors;
        errors.Select(e => (e.PropertyName, e.ErrorCode)).ShouldBe(new[] { ("UserName", "NotEmptyValidator"), ("UserEmail", "NotEmptyValidator") });
    }
}
