using Module.ModuleName.Domain;
using Module.ModuleName.Shared;
using Module.ModuleName.UseCases.CreateEntityName;
using Module.ModuleName.UseCases.ListEntityPlural;
using Module.ModuleName.UseCases.UpdateEntityName;
using Shared.Http.Validation;
using Shouldly;
using Tests.Unit.Support;

namespace Tests.Unit.ModuleName;

/// <summary>O que o cadastro de {{plural}} decide sem banco: limpeza do texto, campos e quem pode usar.</summary>
public sealed class EntityNameTests
{
    [Fact]
    public void O_nome_e_gravado_sem_espaco_sobrando_e_com_a_forma_da_busca()
    {
        var entity = EntityName.Create("  São   José  ", isActive: true);

        entity.Name.ShouldBe("São José");
        entity.SearchName.ShouldBe("sao jose");
    }

    [Theory]
    [InlineData("", "Informe o nome.")]
    [InlineData("   ", "Informe o nome.")]
    [InlineData("com\0nulo", ValidationMessages.InvalidCharacters)]
    public void Nome_que_nao_serve_e_recusado_ao_criar_e_ao_editar(string name, string message)
    {
        new CreateEntityNameValidator().Validate(new CreateEntityNameRequest(name)).Errors.ShouldContain(e => e.PropertyName == "Name" && e.ErrorMessage == message);
        new UpdateEntityNameValidator().Validate(new UpdateEntityNameRequest(Guid.NewGuid(), name, true, 1)).Errors.ShouldContain(e => e.PropertyName == "Name" && e.ErrorMessage == message);
    }

    [Fact]
    public void O_nome_vai_ate_o_limite_e_nao_passa_dele()
    {
        var validator = new CreateEntityNameValidator();

        validator.Validate(new CreateEntityNameRequest(new string('a', EntityName.NameMaxLength))).IsValid.ShouldBeTrue();
        validator.Validate(new CreateEntityNameRequest(new string('a', EntityName.NameMaxLength + 1))).IsValid.ShouldBeFalse();
    }

    [Theory]
    [InlineData(null, true)]
    [InlineData("name", true)]
    [InlineData("createdAt", true)]
    [InlineData("searchName", false)]
    public void A_lista_so_ordena_pelos_campos_combinados(string? field, bool accepted) =>
        new ListEntityPluralValidator().Validate(new ListEntityPluralRequest(SortBy: field)).IsValid.ShouldBe(accepted);

    [Theory]
    [InlineData("anonymous", false)]
    [InlineData("unbound", false)]
    [InlineData("user", false)]
    [InlineData("administrator", true)]
    public void So_o_administrador_usa_o_cadastro(string profile, bool allowed) =>
        TestUsers.For(profile).CanUseEntityPlural().ShouldBe(allowed);
}
