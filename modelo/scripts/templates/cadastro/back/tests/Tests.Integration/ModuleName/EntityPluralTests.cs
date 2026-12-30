using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Module.ModuleName.Shared;
using Shared.Contracts.Common;
using Shared.Contracts.Identity;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.ModuleName;

/// <summary>O cadastro de {{plural}} pela API, com o PostgreSQL de verdade.</summary>
[Collection(ApiCollection.Name)]
public sealed class EntityPluralTests(ApiFactory factory)
{
    private const string Route = "/api/v1/{{caminhoDaApi}}";
    private readonly HttpClient client = factory.AuthenticatedClient();
    // O banco é o mesmo para a coleção inteira: cada teste usa nomes só dele.
    private readonly string mark = Guid.NewGuid().ToString("N")[..8];

    [Fact]
    public async Task Cria_mostra_altera_e_exclui()
    {
        using var created = await client.PostAsJsonAsync(Route, new { name = $"  Ana   {mark} ", isActive = true });
        created.StatusCode.ShouldBe(HttpStatusCode.Created);
        var entity = await ReadAsync(created);
        entity.Name.ShouldBe($"Ana {mark}");
        created.Headers.Location!.ToString().ShouldBe($"{Route}/{entity.Id}");
        (await client.GetFromJsonAsync<EntityNameResponse>($"{Route}/{entity.Id}"))!.Name.ShouldBe($"Ana {mark}");

        using var updated = await client.PutAsJsonAsync($"{Route}/{entity.Id}", new { name = $"Bia {mark}", isActive = false, version = entity.Version });
        updated.StatusCode.ShouldBe(HttpStatusCode.OK);
        var after = await ReadAsync(updated);
        after.Name.ShouldBe($"Bia {mark}");
        after.IsActive.ShouldBeFalse();
        after.UpdatedAt.ShouldNotBeNull();
        after.Version.ShouldNotBe(entity.Version);

        (await client.DeleteAsync($"{Route}/{entity.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await CodeAsync(await client.GetAsync($"{Route}/{entity.Id}"), HttpStatusCode.NotFound)).ShouldBe("ModuleName.EntityNameNotFound");
        (await CodeAsync(await client.DeleteAsync($"{Route}/{entity.Id}"), HttpStatusCode.NotFound)).ShouldBe("ModuleName.EntityNameNotFound");
        (await ListAsync($"search={mark}")).Total.ShouldBe(0);
    }

    [Fact]
    public async Task Nome_repetido_e_recusado_sem_olhar_acento_nem_maiuscula()
    {
        var first = await CreateAsync($"José {mark}");
        var second = await CreateAsync($"Maria {mark}");

        using var repeated = await client.PostAsJsonAsync(Route, new { name = $"JOSE {mark}", isActive = true });
        (await CodeAsync(repeated, HttpStatusCode.Conflict)).ShouldBe("ModuleName.EntityNameNameTaken");
        using var renamed = await client.PutAsJsonAsync($"{Route}/{second.Id}", new { name = $"jose {mark}", isActive = true, version = second.Version });
        (await CodeAsync(renamed, HttpStatusCode.Conflict)).ShouldBe("ModuleName.EntityNameNameTaken");

        // O próprio registro pode trocar só a maiúscula, e o nome de um excluído volta a ficar livre.
        using var sameOne = await client.PutAsJsonAsync($"{Route}/{first.Id}", new { name = $"JOSÉ {mark}", isActive = true, version = first.Version });
        sameOne.StatusCode.ShouldBe(HttpStatusCode.OK);
        await client.DeleteAsync($"{Route}/{first.Id}");
        await CreateAsync($"José {mark}");
    }

    [Fact]
    public async Task Quem_edita_uma_versao_antiga_nao_grava_por_cima()
    {
        var read = await CreateAsync($"Ana {mark}");
        using var other = await client.PutAsJsonAsync($"{Route}/{read.Id}", new { name = $"Bia {mark}", isActive = true, version = read.Version });
        other.StatusCode.ShouldBe(HttpStatusCode.OK);

        using var late = await client.PutAsJsonAsync($"{Route}/{read.Id}", new { name = $"Cris {mark}", isActive = true, version = read.Version });

        (await CodeAsync(late, HttpStatusCode.Conflict)).ShouldBe("ModuleName.EntityNameChanged");
        (await client.GetFromJsonAsync<EntityNameResponse>($"{Route}/{read.Id}"))!.Name.ShouldBe($"Bia {mark}");
    }

    [Fact]
    public async Task A_lista_busca_filtra_ordena_e_divide_em_paginas()
    {
        await CreateAsync($"Érica {mark}");
        await CreateAsync($"ana {mark}");
        await CreateAsync($"Bruno {mark}", isActive: false);

        (await NamesAsync($"search={mark}")).ShouldBe([$"ana {mark}", $"Bruno {mark}", $"Érica {mark}"]);
        (await NamesAsync($"search=ERICA {mark}")).ShouldBe([$"Érica {mark}"]);
        (await NamesAsync($"search={mark}&isActive=false")).ShouldBe([$"Bruno {mark}"]);
        (await NamesAsync($"search={mark}&sortBy=createdAt&direction=Desc")).ShouldBe([$"Bruno {mark}", $"ana {mark}", $"Érica {mark}"]);

        var second = await ListAsync($"search={mark}&page=2&pageSize=2");
        second.Items.Select(x => x.Name).ShouldBe([$"Érica {mark}"]);
        (second.Total, second.TotalPages).ShouldBe((3, 2));
    }

    [Fact]
    public async Task Quem_nao_e_administrador_nao_usa_o_cadastro()
    {
        var subject = "sem-perfil|" + mark;
        await factory.CreateIdentityAsync(subject);
        using var other = factory.CreateClient();
        other.DefaultRequestHeaders.Authorization = new("Bearer", TestToken.Generate(DefaultRoles.User, subject: subject));

        (await other.GetAsync(Route)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await other.PostAsJsonAsync(Route, new { name = $"Ana {mark}", isActive = true })).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    private async Task<EntityNameResponse> CreateAsync(string name, bool isActive = true)
    {
        using var response = await client.PostAsJsonAsync(Route, new { name, isActive });
        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        return await ReadAsync(response);
    }

    private static async Task<EntityNameResponse> ReadAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<EntityNameResponse>())!;

    private async Task<PagedResult<EntityNameResponse>> ListAsync(string query) =>
        (await client.GetFromJsonAsync<PagedResult<EntityNameResponse>>($"{Route}?{query}"))!;

    private async Task<string[]> NamesAsync(string query) => [.. (await ListAsync(query)).Items.Select(x => x.Name)];

    private static async Task<string?> CodeAsync(HttpResponseMessage response, HttpStatusCode status)
    {
        using (response)
        {
            response.StatusCode.ShouldBe(status);
            return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString();
        }
    }
}
